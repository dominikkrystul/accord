# Accord architecture

## System

The Solidity contract owns agreement state and escrow. Truffle compiles, tests and deploys it to Ganache. The React and TypeScript application uses Vite and local CSS. The live adapter uses Web3.js to encode and decode contract data, MetaMask for account permission and signing, and Web Crypto for local SHA-256 hashing. The design requires no central application backend or database. [Technology decisions](decisions.md) · [UI design](ui-design.md)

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

File selection supports replacement, busy feedback and errors. Accord bounds reads at 16 MiB because Web Crypto requires the full buffer. The provider must select a matching file in the acceptance form. The Solidity call checks digest equality. This check provides no evidence that the provider read the terms. [Business rules](business-rules.md) · [Decisions](decisions.md)

## Frontend integration contract

The tables above cover the 17 functions and ten events of the reviewed ABI. The [business rules](business-rules.md) list every permitted source state. All unlisted transitions fail. Use the exact ABI from `build/contracts/Accord.json` after compilation. Pair it with the current migration's `networks["1337"].address`, transaction receipt and deployment block. Verify the selected chain, network, receipt address and deployed code against `deployedBytecode`. A forced Truffle rebuild can omit the legacy `constant` and `payable` annotations. Fingerprint validation checks that any such aliases agree with `stateMutability`. The canonical ABI and recompiled runtime match the baseline. A restarted local node can reuse both IDs. Discard cached addresses, event cursors and account state on a reset. The [verification address](evidence/contract-verification.json) belongs to a disposable chain.

- Public reads via `.call()` are `agreementCount`, `totalOutstandingLiabilities`, `getAgreement`, `getEscrow` and `getRecipientBalance`. They accept no ETH, change no state and emit nothing. The two counters are generated getters. Recipient lookup accepts any address including zero, with (0, 0) for untouched entries on an existing ID. Invalid IDs revert even for reads.
- The tuple uses `string` for title, `address` for the three parties, `bytes32` for both hashes, `uint8` for status and `uint256` for every other field. Use BigInt for all uint256 arithmetic and decimal strings for JSON. Never convert wei through Number. Validate Unix seconds before converting to display dates. Values may exceed the browser's date range.
- Validate 20-byte hex addresses, compare normalized bytes and show full wallet addresses in detail and review controls. Preserve leading zeros on 0x-prefixed 64-hex-digit hashes. Compare local file digests and all immutable fields before signing. Render titles as untrusted text. A contract caller can submit arbitrary nonempty bytes. Live reads reject malformed fields or values above the configured resource limits.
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

[Startup](../frontend/src/main.tsx) selects the live adapter in Vite and built applications. The development server also supports explicit `?mode=simulation` fixture use. The [prototype](../design/README.md) remains a separate historical entry point.

| Layer | Responsibility |
| --- | --- |
| Layout and navigation | [App](../frontend/src/App.tsx) owns the connection view, routes and transaction review. Query parameters preserve filters and public agreement URLs through reload. |
| Network and deployment | The [export command](../scripts/export-deployment.js) verifies migration receipt and bytecode and exports the compiled ABI, address, runtime hash and deployment block identity. The [browser](../frontend/src/blockchain/deployment.ts) validates the ABI fingerprint, network 1337, Ganache version, deployment receipt, block hash and exact runtime hash. The wallet must report the same deployment block, and before signing it must match a freshly read block on the loopback node. |
| Chain data | The [contract adapter](../frontend/src/blockchain/contract.ts) pins agreement count, records, escrow, recipient balances, liabilities and wallet balance to a single block. The latest 32 IDs are scanned four at a time. Public IDs are fetched independently when opened. If the recent window is incomplete, account-wide totals are unavailable. |
| Activity | The details and activity views query indexed IDs in 256-block pages across at most 2,048 blocks. Each view retains up to 64 transactions and sorts by block and transaction position. Chronology uses Ganache block timestamps. |
| Browser files | The [file picker](../frontend/src/components/DocumentPicker.tsx) reads selected bytes in place, tracks selection replacement and passes the SHA-256 value into the UI. Only digests reach contract writes. |
| Development fixtures | The [simulator](../frontend/src/blockchain/simulation.ts) and fixture ledger remain available for isolated development checks. |

### Proposed connection and refresh

Discover MetaMask using EIP-6963 or the injected MetaMask provider and inspect existing permissions without prompting. Use a user-initiated MetaMask account request for **Connect wallet**. Before enabling the workspace, verify Ganache and the deployed runtime as specified in the [integration contract](#frontend-integration-contract). Read wallet balance and bounded contract data over fixed loopback HTTP. On account and chain changes, discard earlier responses and rebuild the workspace. There is no server-side account list, party directory, document store or notification feed. The project author exercised account authorization, network switching and all six writes in the approval-and-withdrawal flow on persistent Ganache. The linked record uses local RPC to confirm the active deployment, receipt-based fees and final ledger. [Manual acceptance record](evidence/metamask-acceptance.json)

Clear old account data and invalidate in-flight reads on account or network changes. On new blocks, refresh visible deadlines and affected records using bounded reads. Recheck immediately before sending, after confirmed writes and when resuming a stale page. Use a consistent block for financial totals. A partial read must show incomplete coverage or withhold the total. Recheck uncertain submissions by hash without repeating a payment.

### Contract interactions

The controls below use the compiled ABI. MetaMask asks the user to approve each write. Receipt and event verification use Ganache.

| Control | Contract operation | Display after a successful receipt |
| --- | --- | --- |
| Review agreement, then confirm creation (R1) | Compare the public fields and locally computed terms digest. Request `createAgreement`. | Open the ID from `AgreementCreated`. Show Created and zero deposited. |
| Accept terms / Cancel agreement (R1) | `acceptAgreement` with the matching local digest or `cancelAgreement` for the original client. | Show Accepted and available client funding, or Cancelled and no further writes. |
| Fund escrow (R2) | `fundAgreement` with exactly the agreed wei. | Show Funded, the deposit and the lock. |
| Verify document / Submit deliverable (R3) | Verification compares bytes locally with the stored digest without a write. Submission requests `submitDeliverable` with a nonzero digest. | Show Submitted, the registered digest and the new review cutoff. |
| Approve delivery / Raise dispute (R4, R5) | `approveDeliverable` or `raiseDispute`. | Show the provider's claim or a continuing lock with the arbitration deadline. |
| Award client / Award provider (R5) | `resolveDispute` with 0 or 1 respectively. | Show Refunded or Completed, the reason and the full recipient claim. |
| Claim delivery refund / Claim review timeout / Settle expired dispute (R4, R5) | `claimDeliveryRefund`, `claimReviewTimeout` or `settleExpiredDispute` once eligible. | Show the fixed client, provider or split allocation. Nobody receives an automatic transfer. |
| Withdraw funds (R4, R5) | `withdraw` for a positive caller claim. | Verify `FundsWithdrawn`, zero remaining claim and cumulative paid amount. Preserve the terminal status. |

Accord rechecks the selected account, deployment, roles and deadlines and estimates gas before requesting signing. Only funding attaches ETH, in the exact agreed wei amount. A browser lock and a local deployment-scoped transaction fingerprint prevent a second request while the first lacks a matching receipt. The [UI matrix](ui-design.md#state-and-action-matrix) describes the advisory role checks. The contract remains authoritative.

### Reading the financial displays

Use deduplicated IDs assigned to the selected address, including arbiter assignments. Five sample agreements are nonterminal. Only three have locks. The overview’s 8.75 test ETH sums 4.30 in delivery (#125), 3.20 in review (#126) and 1.25 in dispute (#124) from the equivalent of `getEscrow(id).locked`. The value expresses custody across assignments. The connected wallet cannot spend those locks directly. The overview links to the contributing agreements through a balance filter. The agreed amount in a row can belong to an unfunded agreement. Only its current lock contributes to the total.

**Available to withdraw** sums only the selected wallet's `getRecipientBalance(id, account).claimable` across its agreements, including closed records. In this example #123 contributes 0.84 test ETH. Each withdrawal is per ID. The 0.56 withdrawn by each party on #120 contributes zero. The live wallet summary shows the selected address’s test-ETH balance separately. The overview lists personal withdrawals and contract-wide outstanding liabilities with their own labels.

The overview orders nonterminal records with available actions by their applicable cutoff. Outstanding withdrawals remain accessible independently of that queue. The Activity view and each agreement’s history share one event list, filtered by agreement ID on the detail screen.

Details reads `getAgreement` and both recipient ledgers. Activity groups the ten event types by transaction and agreement, including the companion event for timeout and arbiter settlement. Use block timestamps and label a transaction sender from its transaction, which can differ from the immediate contract caller. An event without a sender field does not identify one. Accord shows a submission hash as soon as MetaMask returns one. A successful receipt and the expected Accord event establish confirmation. If the hash or receipt never arrives, Accord retains the unresolved fingerprint across reloads and can check a hash copied from MetaMask Activity. The confirmed timeline uses mined events. Preserve uncertainty if a reason or timestamp is unavailable. [Browser dependency assessment](evidence/browser-dependencies.md)
