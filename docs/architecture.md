# Accord architecture

## System

The Solidity contract owns agreement state and escrow. Truffle compiles, tests and deploys it to Ganache. The React and TypeScript application uses Vite, local CSS and an in-memory development adapter. It runs independently of Ganache. The planned browser workflow will use Web3.js for contract calls, MetaMask for account permission and transaction signing, and Web Crypto to hash local files. The design requires no central application backend or database. [Technology decisions](decisions.md) · [UI design](ui-design.md)

The development RPC is `http://127.0.0.1:8545`, chain ID and Truffle network ID are both `1337`, and its currency is test ETH. Ganache runs the Shanghai hardfork. Truffle resolves the exact installed Solidity compiler and explicitly targets Shanghai for opcode compatibility.

## Agreement management

[Accord.sol](../contracts/Accord.sol) stores agreements in a private mapping keyed by sequential IDs starting at 1. The public counter tracks successful creations, including agreements later cancelled. There is no on-chain discovery loop. Every ID-based call checks the stored ID before using the record.

- The `Agreement` tuple returns `id`, `title`, `client`, `provider`, `arbiter`, `amount` in wei, `termsHash`, `deliverableHash`, `deliveryDeadline`, `reviewDeadline`, `disputeDeadline` and `status`, in that order. Deadlines use Unix seconds. The deliverable hash, review deadline and dispute deadline start at zero.
- The `AgreementStatus` enum encodes `Created` (0), `Accepted` (1), `Funded` (2), `Submitted` (3), `Disputed` (4), `Completed` (5), `Refunded` (6), `Cancelled` (7) and `Split` (8). The final four outcomes are terminal, including after a recipient withdraws.

| Implemented ABI | Responsibility |
| --- | --- |
| `createAgreement(string title, address provider, address arbiter, uint256 amount, bytes32 termsHash, uint256 deliveryDeadline) → uint256 id` | Creates and validates the agreement with the caller as client. Emits `AgreementCreated(uint256 indexed id, address indexed client, address indexed provider, address arbiter)`. |
| `acceptAgreement(uint256 id, bytes32 expectedTermsHash)` | The assigned provider accepts Created terms before expiry by supplying the matching digest. Emits `AgreementAccepted(uint256 indexed id, address indexed provider)`. |
| `cancelAgreement(uint256 id)` | The original client can cancel a Created or Accepted agreement, including after expiry. Emits `AgreementCancelled(uint256 indexed id, address indexed client)`. |
| `getAgreement(uint256 id) → Agreement` | Returns the complete tuple for an existing ID. |
| `agreementCount() → uint256` | Returns the number of successful creations. |

The three agreement-management writes are nonpayable. Acceptance and cancellation write only the status field. Agreement terms and participant addresses remain immutable. Truffle deploys Accord with one migration. [Migration](../migrations/1_deploy_accord.js) · [Agreement management deployment](evidence/agreement-management-deployment.json)

## Funding and deliverable registration

| Implemented ABI | Responsibility |
| --- | --- |
| `fundAgreement(uint256 agreementId) payable` | The original client sends the exact agreed amount before the delivery deadline. Accepted becomes Funded. Emits `AgreementFunded(uint256 indexed id, address indexed client, uint256 amount)`. This is Accord's sole payable entry point. |
| `submitDeliverable(uint256 agreementId, bytes32 deliverableHash)` | The assigned provider registers a non-zero digest before the delivery deadline. Funded becomes Submitted, and the review deadline is set to the submission block timestamp plus 48 hours. Emits `DeliverableSubmitted(uint256 indexed id, bytes32 deliverableHash, uint256 reviewDeadline)`. This call is nonpayable and leaves custody and accounting unchanged. |
| `getEscrow(uint256 agreementId) → (uint256 deposited, uint256 locked)` | Reads wei deposited and still locked in the agreement. A valid unfunded agreement returns zero balances. |
| `getRecipientBalance(uint256 agreementId, address recipient) → (uint256 claimable, uint256 withdrawn)` | Reads one recipient's current claim and cumulative withdrawals in wei. |
| `totalOutstandingLiabilities() → uint256` | Returns the aggregate wei obligation across all agreements. |

`getEscrow` and `getRecipientBalance` use the same explicit ID check as `getAgreement`. Deliverable registration updates `deliverableHash`, `reviewDeadline` and `status`. The dispute deadline stays zero until the client raises a dispute. [Escrow deployment](evidence/escrow-deployment.json)

## Approval and withdrawals

| Implemented ABI | Responsibility |
| --- | --- |
| `approveDeliverable(uint256 agreementId)` | The original client approves a Submitted agreement strictly before its review deadline. Approval consumes its entire lock, credits the provider and sets Completed. Emits `AgreementSettled(uint256 indexed id, uint8 status, uint256 clientAmount, uint256 providerAmount)`. |
| `withdraw(uint256 agreementId)` | A recipient with a positive claim for this agreement withdraws the full amount to their own address. Emits `FundsWithdrawn(uint256 indexed id, address indexed recipient, uint256 amount)` after the transfer succeeds. |

Both calls are nonpayable. Each settlement entry point validates its source state, deadline and caller where applicable before invoking the private settlement helper. The helper rejects an empty lock or a client allocation above it, credits only the stored participants, gives the provider the remainder, clears the lock and records the terminal status. It performs no external call. Approval supplies Completed and a client allocation of zero.

Withdrawal uses Checks-Effects-Interactions and OpenZeppelin Contracts 5.5.0's storage-based `ReentrancyGuard`. It clears the claim, increases withdrawn wei and reduces total liabilities before calling `msg.sender`. A failed transfer reverts all changes and preserves the claim. The guard covers withdrawals across all agreement IDs. Withdrawal leaves the agreement status unchanged. [Settlement deployment](evidence/settlement-deployment.json) · [Security review](evidence/settlement-security-review.md)

### Wei accounting

Each agreement has a private `Escrow` record with the original deposit, current lock and per-recipient balances. Funding records the deposit and lock from `msg.value` and increases a single aggregate liability counter. Settlement replaces locked wei with claimable wei, preserving liabilities and the contract balance. A successful withdrawal replaces claimable wei with withdrawn wei, reducing liabilities and the contract balance by the same amount. The getters read individual records in constant time.

```text
Per agreement: deposited = locked + sum of claimable + sum of withdrawn
Across agreements: outstanding liabilities = sum of locked + sum of claimable
Contract ETH balance >= outstanding liabilities
```

The contract balance can exceed liabilities. Forced ETH changes only the balance and creates no deposit or claim. The surplus has no withdrawal route and may remain inaccessible. [Testing plan](testing-plan.md)

## Disputes, refunds and timeouts

| Implemented ABI | Caller, deadline and result |
| --- | --- |
| `raiseDispute(uint256 agreementId)` | The client changes Submitted to Disputed strictly before review expiry. It sets the dispute deadline to the current block timestamp plus 72 hours and leaves custody unchanged. |
| `resolveDispute(uint256 agreementId, uint8 outcome)` | The assigned arbiter acts strictly before dispute expiry. The Solidity enum `DisputeOutcome` admits `AwardClient` (0, Refunded) or `AwardProvider` (1, Completed). Any other ABI value reverts. |
| `claimDeliveryRefund(uint256 agreementId)` | Anyone can settle a Funded agreement at or after delivery expiry. It becomes Refunded with the entire lock claimable by the client. |
| `claimReviewTimeout(uint256 agreementId)` | Anyone can settle a Submitted agreement at or after review expiry. It becomes Completed with the entire lock claimable by the provider. |
| `settleExpiredDispute(uint256 agreementId)` | Anyone can settle a Disputed agreement at or after dispute expiry. It becomes Split, with the rounded-down half claimable by the client and the remainder by the provider. |

All five functions are nonpayable. A timeout needs a transaction after its deadline. Its caller earns no fee and cannot choose a beneficiary. A one-wei split creates a provider claim of one wei and no client claim.

| Event | Use |
| --- | --- |
| `DisputeRaised(uint256 indexed id, uint256 disputeDeadline)` | Records dispute opening and the start of its resolution window. |
| `DisputeResolved(uint256 indexed id, uint8 outcome)` | Identifies the arbiter's decision. The same receipt contains `AgreementSettled` with both allocations. |
| `TimeoutSettled(uint256 indexed id, uint8 indexed reason, uint256 clientAmount, uint256 providerAmount)` | Identifies delivery (0), review (1) or dispute (2) timeout and exact allocations. The same receipt contains `AgreementSettled`. |

Approval emits only the existing `AgreementSettled` event. An indexer can associate the additional reason event for disputes or timeouts by agreement ID and transaction hash and avoid counting the same settlement twice. Existing event signatures, enum values and read interfaces are unchanged. [Complete lifecycle deployment](evidence/complete-lifecycle-deployment.json)

## Document integrity

Use `crypto.subtle.digest("SHA-256", bytes)` on the browser’s secure context with locally selected files. The contract stores the resulting 32-byte hashes. Verification compares the computed digest with the registered hash and reports whether the bytes match. A match establishes correspondence with the registered content. It gives no proof of authorship, delivery quality, legal compliance or file availability. File exchange happens between participants outside Accord. The MVP excludes file uploads and IPFS.

The current browser compares fictional or user-supplied digest values. ABI integration, local hashing and wallet access remain planned. [Business rules](business-rules.md) · [Decisions](decisions.md)

## Frontend integration contract

The tables above cover the 17 functions and ten events of the reviewed ABI. The [business rules](business-rules.md) list every permitted source state. All unlisted transitions fail. Use the exact ABI from `build/contracts/Accord.json` after compilation. Pair it with the current migration's `networks["1337"].address`, transaction receipt and deployment block. Verify the selected chain, network, receipt address and deployed code against `deployedBytecode`. A restarted local node can reuse both IDs. Discard cached addresses, event cursors and account state on a reset. The [verification address](evidence/contract-verification.json) belongs to a disposable chain.

- Public reads via `.call()` are `agreementCount`, `totalOutstandingLiabilities`, `getAgreement`, `getEscrow` and `getRecipientBalance`. They accept no ETH, change no state and emit nothing. The two counters are generated getters. Recipient lookup accepts any address including zero, with (0, 0) for untouched entries on an existing ID. Invalid IDs revert even for reads.
- The tuple uses `string` for title, `address` for the three parties, `bytes32` for both hashes, `uint8` for status and `uint256` for every other field. Use BigInt for all uint256 arithmetic and decimal strings for JSON. Never convert wei through Number. Validate Unix seconds before converting to display dates. Values may exceed the browser's date range.
- Validate 20-byte hex addresses, compare normalized bytes and display checksummed addresses. Preserve leading zeros on 0x-prefixed 64-hex-digit hashes. Compare local file digests and all immutable fields before signing. Render titles as untrusted text. A contract caller can submit arbitrary nonempty bytes, even invalid UTF-8. Isolate decoding failures per record.
- The other twelve functions require a signed transaction for persistent changes. Only funding takes value, exactly the recorded amount in wei. The other eleven take zero. Only creation returns a value. Obtain the new ID from the confirmed event, since concurrent creations invalidate predictions. Recheck the latest block timestamp, role, state and claim before sending and refresh after inclusion.
- Page through bounded ranges of IDs up to a snapshot of the counter or query bounded block ranges for AgreementCreated at the configured contract. Filter indexed client and provider separately, decode the unindexed arbiter locally and deduplicate IDs. Read details for the displayed page. A third party can name a wallet without its consent.
- Decode complete successful receipts filtered by contract address, transaction hash and ID. Count AgreementSettled once. DisputeResolved supplies the award and TimeoutSettled supplies the timeout reason. Only a Completed settlement without either companion in a complete receipt implies client approval. If logs are incomplete, show an unknown reason. One transaction can affect several IDs during a callback.

### Revert handling

All 21 custom errors have empty argument lists. Decode the first four bytes using the ABI. Missing revert data can also mean a nonpayable call with value, bad enum encoding, malformed calldata or an RPC failure. Distinguish these from wallet rejection and failed receipts.

| Error | Condition |
| --- | --- |
| `EmptyTitle()`, `ZeroParticipant()`, `DuplicateParticipant()` | Empty title bytes, zero provider or arbiter, or any repeated participant at creation. |
| `ZeroAmount()`, `ZeroTermsHash()` | Creation amount or terms digest is zero. |
| `AgreementNotFound()`, `InvalidStatus()` | ID zero or never created, or an existing record outside the action's source states. |
| `OnlyClient()`, `OnlyProvider()`, `OnlyArbiter()` | Sender differs from the required stored role. |
| `TermsHashMismatch()`, `InvalidFundingAmount()`, `ZeroDeliverableHash()` | Wrong acceptance digest, wrong deposit value or missing submission digest. |
| `DeliveryDeadlineReached()`, `ReviewDeadlineReached()`, `DisputeDeadlineReached()` | Inclusion at or after the respective active cutoff, including a nonfuture delivery deadline at creation. |
| `DeadlineNotReached()` | Timeout attempted before its cutoff. |
| `InvalidSettlement()` | Internal protection against a zero lock or allocation above it. No normal route should reach this error. |
| `NothingToWithdraw()`, `WithdrawalFailed()`, `ReentrancyGuardReentrantCall()` | No positive caller claim, failed value call or nested withdrawal on any ID. |

## Front-End

### Application and data access

[Startup](../frontend/src/main.tsx) selects simulation in Vite development. A built application requires explicit opt-in through **Open simulation**. A request for live mode displays an unavailable state without initializing the simulation. No injected provider, deployment artifact or RPC endpoint is read. The [prototype](../design/README.md) remains a separate historical entry point.

| Responsibility | Implementation |
| --- | --- |
| Layout and navigation | [App](../frontend/src/App.tsx) owns the header, wallet state, page selection and shared transaction dialog. [Navigation](../frontend/src/hooks/navigation.ts) uses ordinary links, query parameters and browser history. The page and filter selection survive reload. Simulated writes do not. |
| Read model | [AccordAdapter](../frontend/src/types/accord.ts) exposes a snapshot, change subscription, account connection and typed write request. React subscribes through `useSyncExternalStore`. A connected snapshot carries chain ID, selected address, Unix seconds and records joining the agreement tuple, escrow, both recipient balances and receipts. A nonconnected snapshot contains no records. |
| Display and eligibility | [Agreement rules](../frontend/src/utils/agreements.ts) derive role, cutoff, personal claims and actions from each record. The [register](../frontend/src/pages/Agreements.tsx) and [detail page](../frontend/src/pages/Details.tsx) use the same checks. Amounts are parsed from decimal strings to integer wei, bounded by uint256 and formatted directly from BigInt. |
| Inputs and outcomes | [Creation](../frontend/src/pages/Create.tsx) checks distinct nonzero addresses, title, UTC time, payment and digest. [Verification](../frontend/src/pages/Verify.tsx) compares sample values or a manually supplied digest. [Shared components](../frontend/src/components/) handle file metadata, confirmation, pending and final feedback, disclosures, copy controls and receipt history. [Styles](../frontend/src/styles/) define shared typography, colors, form states and responsive layouts. |
| Development data | The [adapter](../frontend/src/blockchain/simulation.ts) loads a bounded set of 15 [examples](../frontend/src/blockchain/fixtures.ts) and holds changes in this tab. The [ledger](../frontend/src/blockchain/ledger.ts) applies the same transitions during initialization and interaction. It rechecks the caller, state, deadline, amount or digest before publishing a new record. A failed request leaves the previous record and history intact. |

The simulation clock starts on 15 December 2026 at 11:00 UTC. Advancing it changes eligibility only. A successful write creates a fictional receipt. The application reads a new ID from `AgreementCreated`, updates the list and balances, and records a settlement and its companion reason in one activity row. A separate withdrawal consumes only the sender’s claim. The simulation excludes gas, wallet solvency, mining order, callback execution and chain finality.

To connect the verified ABI, supply a provider-backed adapter at startup. Use `agreementCount` or bounded creation logs to discover IDs. Join `getAgreement`, `getEscrow` and two `getRecipientBalance` reads at one block. Reserve `totalOutstandingLiabilities` for contract-wide reconciliation. A public ID outside a loaded range will need an explicit read. Keep address checksums, decoding failures, request bounds and deployment validation at that boundary. [Dependency review](evidence/browser-dependencies.md#application-bundle)

### Proposed connection and refresh

Detect the injected provider on load and inspect existing permissions without requesting access. Use a user-initiated MetaMask account request for **Connect wallet**. Before enabling the workspace, verify Ganache and the deployed runtime as specified in the [integration contract](#frontend-integration-contract). Get the balance for the selected address from the provider. Read a bounded snapshot of agreements and successful logs from the deployment block. There is no server-side account list, party directory, document store or notification feed.

Clear old account data and invalidate in-flight reads on account or network changes. On new blocks, refresh visible deadlines and affected records using bounded reads. Recheck immediately before sending, after confirmed writes and when resuming a stale page. Use a consistent block for financial totals. A partial read must show incomplete coverage or withhold the total. Recheck uncertain submissions by hash without repeating a payment.

### Contract interactions

The controls below currently invoke the simulation. The middle column specifies the planned ABI calls. Only a live provider can request a signature or return a blockchain receipt.

| Control | Planned operation | Display after a successful receipt |
| --- | --- | --- |
| Review agreement, then confirm creation (R1) | Compare the public fields and locally computed terms digest. Request `createAgreement`. | Open the ID from `AgreementCreated`. Show Created and zero deposited. |
| Accept terms / Cancel agreement (R1) | `acceptAgreement` with the matching local digest or `cancelAgreement` for the original client. | Show Accepted and available client funding, or Cancelled and no further writes. |
| Fund escrow (R2) | `fundAgreement` with exactly the agreed wei. | Show Funded, the deposit and the lock. |
| Verify document / Submit deliverable (R3) | Verification compares bytes locally with the stored digest without a write. Submission requests `submitDeliverable` with a nonzero digest. | Show Submitted, the registered digest and the new review cutoff. |
| Approve delivery / Raise dispute (R4, R5) | `approveDeliverable` or `raiseDispute`. | Show the provider's claim or a continuing lock with the arbitration deadline. |
| Award client / Award provider (R5) | `resolveDispute` with 0 or 1 respectively. | Show Refunded or Completed, the reason and the full recipient claim. |
| Claim delivery refund / Claim review timeout / Settle expired dispute (R4, R5) | `claimDeliveryRefund`, `claimReviewTimeout` or `settleExpiredDispute` once eligible. | Show the fixed client, provider or split allocation. Nobody receives an automatic transfer. |
| Withdraw funds (R4, R5) | `withdraw` for a positive caller claim. | Verify `FundsWithdrawn`, zero remaining claim and cumulative paid amount. Preserve the terminal status. |

In the proposed connection, every write requires confirmation in MetaMask. Only funding attaches ETH. Gas applies to each submitted transaction. Disable duplicate requests while the outcome is pending. The [UI matrix](ui-design.md#state-and-action-matrix) describes the advisory role checks. The contract remains authoritative.

### Reading the financial displays

Use deduplicated IDs assigned to the selected address, including arbiter assignments. Five sample agreements are nonterminal. Only three have locks. The overview’s 8.75 test ETH sums 4.30 in delivery (#125), 3.20 in review (#126) and 1.25 in dispute (#124) from the equivalent of `getEscrow(id).locked`. This expresses custody across assignments. The connected wallet cannot spend those locks directly. The overview links to the contributing agreements through a balance filter. The agreed amount in a row can belong to an unfunded agreement. Only its current lock contributes to the total.

**Available to withdraw** sums only the selected wallet's `getRecipientBalance(id, account).claimable` across its agreements, including closed records. In this example #123 contributes 0.84 test ETH. Each withdrawal is per ID. The 0.56 withdrawn by each party on #120 contributes zero. The prototype illustrated a separate wallet balance. The application displays only the agreement-derived totals. Never use the global liability counter or contract balance for personal funds.

The overview orders nonterminal records with available actions by their applicable cutoff. Outstanding withdrawals remain accessible independently of that queue. The Activity view and each agreement’s history share one event list, filtered by agreement ID on the detail screen.

Use `getAgreement` for the participants, status and next applicable deadline. Read both recipient ledgers for details. Join the ten possible event types using the receipt rules above. Use block timestamps and label a transaction sender from its transaction, which can differ from the immediate contract caller. An event without a sender field does not identify one. Local pending, rejected or failed actions do not belong in the confirmed event history. Preserve uncertainty if a reason or timestamp is unavailable. [Browser dependency assessment](evidence/browser-dependencies.md)
