# Architecture baseline

## System

The planned React and TypeScript client will use Vite and CSS. Web3.js will read the contract and interact with the MetaMask provider. MetaMask handles permissions and transaction signing. Truffle compiles, tests and deploys the Solidity contract against Ganache CLI. Git and GitHub track the project. The application is entirely browser-side with on-chain state and no central backend or database.

The development RPC is `http://127.0.0.1:8545`, chain ID and Truffle network ID are both `1337`, and its currency is test ETH. Ganache runs the Shanghai hardfork. Truffle resolves the exact installed Solidity compiler and explicitly targets Shanghai for opcode compatibility.

## Contract plan

One primary contract, `Accord.sol`, will store the agreement lifecycle and separate per-agreement payment accounting. The proposed `Agreement` struct contains:

- `id`, `title`, `client`, `provider`, `arbiter`, `amount`
- `termsHash`, `deliverableHash`
- `deliveryDeadline`, `reviewDeadline`, `disputeDeadline`, `status`

Planned state includes `agreementCount`, `agreements`, `lockedFunds`, `claimableFunds`, `withdrawnFunds`, `REVIEW_PERIOD` and `DISPUTE_PERIOD`. Track locked and withdrawn totals per agreement and claimable balances per agreement and recipient. The system must preserve the following invariant for each funded agreement across settlement and withdrawals.

```text
Deposited funds = locked funds + total claimable funds + withdrawn funds
```

| Planned functions | Responsibility |
| --- | --- |
| `createAgreement`, `acceptAgreement`, `cancelAgreement` | Validate roles, inputs, state and eligibility for opening, accepting or cancelling. |
| `fundAgreement`, `submitDeliverable` | Lock exactly the agreed wei amount and record the provider’s deliverable hash. Only `fundAgreement` is payable. |
| `approveDeliverable`, `raiseDispute`, `resolveDispute` | Enforce the participant, state and deadline for approval and dispute resolution. |
| `claimReviewTimeout`, `claimDeliveryRefund`, `settleExpiredDispute` | Enforce timeout boundaries and allocate funds under the business rules. |
| `withdraw`, `getAgreement` | Withdraw the caller’s allocation or read an agreement’s data. |

Settlement uses the Pull Payment Pattern. It moves locked funds into claimable balances. Withdrawal uses Checks-Effects-Interactions and reentrancy protection and updates the accounting before any external call. A failed transfer must revert the withdrawal and preserve the claim. Emit events for significant transitions and withdrawals. Enforce authorization and state transitions on-chain even when the frontend hides unavailable actions.

## Document integrity

Use `crypto.subtle.digest("SHA-256", bytes)` on the browser’s secure context with locally selected files. The contract stores the resulting 32-byte hashes. Verification compares the computed digest with the registered hash and reports whether the bytes match. A match establishes correspondence with the registered content. It gives no proof of authorship, delivery quality, legal compliance or file availability. File exchange happens between participants outside Accord. The MVP excludes file uploads and IPFS.

The scaffold in this phase has no deployed Accord contract, ABI integration, hashing or wallet interactions. The implementation plan is subject to the [business rules](business-rules.md) and [decisions](decisions.md).
