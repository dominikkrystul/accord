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

All three write functions are nonpayable. Acceptance and cancellation write only the status field. Agreement terms and participant addresses remain immutable. Truffle deploys the contract with [one migration](../migrations/1_deploy_accord.js). See the [verified local deployment](evidence/phase-5.1-deployment.json).

## Planned escrow implementation

Dedicated financial storage and period constants are deferred until their operations are added. The plan includes `lockedFunds`, `claimableFunds`, `withdrawnFunds`, `REVIEW_PERIOD` and `DISPUTE_PERIOD`. Track locked and withdrawn totals per agreement and claimable balances per agreement and recipient. The system must preserve the following invariant for each funded agreement across settlement and withdrawals.

```text
Deposited funds = locked funds + total claimable funds + withdrawn funds
```

| Planned functions | Responsibility |
| --- | --- |
| `fundAgreement`, `submitDeliverable` | Lock exactly the agreed wei amount and record the provider’s deliverable hash. Only `fundAgreement` is payable. |
| `approveDeliverable`, `raiseDispute`, `resolveDispute` | Enforce the participant, state and deadline for approval and dispute resolution. |
| `claimReviewTimeout`, `claimDeliveryRefund`, `settleExpiredDispute` | Enforce timeout boundaries and allocate funds under the business rules. |
| `withdraw` | Withdraw the caller’s allocation. |

Settlement uses the Pull Payment Pattern. It moves locked funds into claimable balances. Withdrawal uses Checks-Effects-Interactions and reentrancy protection and updates the accounting before any external call. A failed transfer must revert the withdrawal and preserve the claim. Emit events for significant transitions and withdrawals. Enforce authorization and state transitions on-chain even when the frontend hides unavailable actions.

## Document integrity

Use `crypto.subtle.digest("SHA-256", bytes)` on the browser’s secure context with locally selected files. The contract stores the resulting 32-byte hashes. Verification compares the computed digest with the registered hash and reports whether the bytes match. A match establishes correspondence with the registered content. It gives no proof of authorship, delivery quality, legal compliance or file availability. File exchange happens between participants outside Accord. The MVP excludes file uploads and IPFS.

Phase 5.1 deploys Accord over local Ganache. Browser ABI integration, hashing and wallet interactions remain planned. See the [business rules](business-rules.md) and [decisions](decisions.md).
