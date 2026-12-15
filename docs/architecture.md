# Accord architecture

## System

The Solidity contract owns agreement state and escrow. Truffle compiles, tests and deploys it to Ganache. The current browser build is a React and TypeScript scaffold with Vite and CSS. The planned browser workflow will use Web3.js for contract calls, MetaMask for account permission and transaction signing, and Web Crypto to hash local files. The design requires no central application backend or database. [Technology decisions](decisions.md) · [UI design](ui-design.md)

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

Browser ABI integration, hashing and wallet interactions remain planned. [Business rules](business-rules.md) · [Decisions](decisions.md)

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
