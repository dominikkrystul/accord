# Architecture baseline

## System

The planned React and TypeScript client will use Vite and CSS. Web3.js will read the contract and interact with the MetaMask provider. MetaMask handles permissions and transaction signing. Truffle compiles, tests and deploys the Solidity contract against Ganache CLI. Git and GitHub track the project. The application is entirely browser-side with on-chain state and no central backend or database.

The development RPC is `http://127.0.0.1:8545`, chain ID and Truffle network ID are both `1337`, and its currency is test ETH. Ganache runs the Shanghai hardfork. Truffle resolves the exact installed Solidity compiler and explicitly targets Shanghai for opcode compatibility.

## Phase 5.1 contract

[Accord.sol](../contracts/Accord.sol) stores agreements in a private mapping keyed by sequential IDs starting at 1. The public counter tracks successful creations, including agreements later cancelled. There is no on-chain discovery loop. Every ID-based call checks the stored ID before using the record.

- The `Agreement` tuple returns `id`, `title`, `client`, `provider`, `arbiter`, `amount` in wei, `termsHash`, `deliverableHash`, `deliveryDeadline`, `reviewDeadline`, `disputeDeadline` and `status`, in that order. Deadline fields are Unix timestamps in seconds. Delivery, review and dispute data share this tuple, with the deliverable hash and the review and dispute deadlines set to zero in Phase 5.1.
- The `AgreementStatus` enum encodes `Created` (0), `Accepted` (1), `Funded` (2), `Submitted` (3), `Disputed` (4), `Completed` (5), `Refunded` (6), `Cancelled` (7) and `Split` (8). Phase 5.1 reaches Created, Accepted and Cancelled.

| Implemented ABI | Responsibility |
| --- | --- |
| `createAgreement(string title, address provider, address arbiter, uint256 amount, bytes32 termsHash, uint256 deliveryDeadline) → uint256 id` | Creates and validates the agreement with the caller as client. Emits `AgreementCreated(uint256 indexed id, address indexed client, address indexed provider, address arbiter)`. |
| `acceptAgreement(uint256 id, bytes32 expectedTermsHash)` | The assigned provider accepts Created terms before expiry by supplying the matching digest. Emits `AgreementAccepted(uint256 indexed id, address indexed provider)`. |
| `cancelAgreement(uint256 id)` | The original client can cancel a Created or Accepted agreement, including after expiry. Emits `AgreementCancelled(uint256 indexed id, address indexed client)`. |
| `getAgreement(uint256 id) → Agreement` | Returns the complete tuple for an existing ID. |
| `agreementCount() → uint256` | Returns the number of successful creations. |

The three agreement-management writes are nonpayable. Acceptance and cancellation write only the status field. Agreement terms and participant addresses remain immutable. Truffle deploys Accord with [one migration](../migrations/1_deploy_accord.js). [Phase 5.1 deployment](evidence/phase-5.1-deployment.json)

## Phase 5.2 funding and deliverable registration

| Implemented ABI | Responsibility |
| --- | --- |
| `fundAgreement(uint256 agreementId) payable` | The original client sends the exact agreed amount before the delivery deadline. Accepted becomes Funded. Emits `AgreementFunded(uint256 indexed id, address indexed client, uint256 amount)`. This is Accord's sole payable entry point. |
| `submitDeliverable(uint256 agreementId, bytes32 deliverableHash)` | The assigned provider registers a non-zero digest before the delivery deadline. Funded becomes Submitted, and the review deadline is set to the submission block timestamp plus 48 hours. Emits `DeliverableSubmitted(uint256 indexed id, bytes32 deliverableHash, uint256 reviewDeadline)`. This call is nonpayable and leaves custody and accounting unchanged. |
| `getEscrow(uint256 agreementId) → (uint256 deposited, uint256 locked)` | Reads wei deposited and still locked in the agreement. A valid unfunded agreement returns zero balances. |
| `getRecipientBalance(uint256 agreementId, address recipient) → (uint256 claimable, uint256 withdrawn)` | Reads one recipient's balances in wei. Both are zero during Phase 5.2. |
| `totalOutstandingLiabilities() → uint256` | Returns the aggregate wei obligation across all agreements. |

`getEscrow` and `getRecipientBalance` use the same explicit ID check as `getAgreement`. The original `Agreement` tuple and enum values remain compatible. Deliverable registration updates `deliverableHash`, `reviewDeadline` and `status`. The dispute deadline remains zero until the dispute workflow exists.

### Wei accounting

Each agreement has one private `Escrow` record containing the deposited amount, current locked amount and a mapping of recipient balances. The deposited amount records the successful deposit and serves as the baseline after funds eventually leave the locked balance. Funding records both deposits and locks from `msg.value` and increments a single contract-wide liability counter. Recipient claimable and withdrawn amounts have storage fields for later operations. There are no separate contract-wide locked or claimable counters, and none of the getters enumerates agreements or recipients.

```text
Per agreement: deposited = locked + sum of claimable + sum of withdrawn
Across agreements: outstanding liabilities = sum of locked + sum of claimable
Contract ETH balance >= outstanding liabilities
```

The contract balance can exceed liabilities. Forced ETH changes only the balance and creates no deposit or claim. Surplus disposition awaits a later decision. [Phase 5.2 evidence](evidence/phase-5.2-deployment.json)

## Planned escrow operations

| Planned functions | Responsibility |
| --- | --- |
| `approveDeliverable`, `raiseDispute`, `resolveDispute` | Enforce the participant, state and deadline for approval and dispute resolution. |
| `claimReviewTimeout`, `claimDeliveryRefund`, `settleExpiredDispute` | Enforce timeout boundaries and allocate funds under the business rules. |
| `withdraw` | Withdraw the caller’s allocation. |

Planned settlement uses pull payments. Moving locked funds to claimable balances leaves total outstanding liabilities unchanged. A successful withdrawal reduces the claim and total liabilities and increases the recipient's withdrawn balance. The planned withdrawal applies Checks-Effects-Interactions and reentrancy protection. A failed transfer must revert the withdrawal and preserve the claim.

## Document integrity

Use `crypto.subtle.digest("SHA-256", bytes)` on the browser’s secure context with locally selected files. The contract stores the resulting 32-byte hashes. Verification compares the computed digest with the registered hash and reports whether the bytes match. A match establishes correspondence with the registered content. It gives no proof of authorship, delivery quality, legal compliance or file availability. File exchange happens between participants outside Accord. The MVP excludes file uploads and IPFS.

Phase 5.2 verified funding and digest registration on local Ganache. Browser ABI integration, hashing and wallet interactions remain planned. See the [business rules](business-rules.md) and [decisions](decisions.md).
