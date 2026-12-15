# Dispute resolution and timeout security review

On 2026-12-15, Slither 0.11.5 ran 101 detectors against the Solidity 0.8.30 Truffle build, including the OpenZeppelin library. The entry-point, inheritance, function-summary and variable-authorization reports were checked against the source and ABI. The Truffle suite passed all 91 tests. [Contract](../../contracts/Accord.sol) · [Test evidence](../testing-plan.md#disputes-refunds-and-timeouts) · [Deployment evidence](complete-lifecycle-deployment.json)

## State-changing entry points

| Entry point | Access and conditions | Value and state changes |
| --- | --- | --- |
| [`createAgreement`](../../contracts/Accord.sol#L110) | Public, with input validation. | Creates an independent agreement and assigns the sender as client. |
| [`acceptAgreement`](../../contracts/Accord.sol#L146) | Provider, Created, matching terms digest, before delivery expiry. | Sets Accepted. |
| [`cancelAgreement`](../../contracts/Accord.sol#L157) | Client, Created or Accepted. | Sets Cancelled on an unfunded agreement. |
| [`fundAgreement`](../../contracts/Accord.sol#L169) | Client, Accepted, exact value, before delivery expiry. | Sets Funded and records the deposit, lock and liability. Sole payable entry point. |
| [`submitDeliverable`](../../contracts/Accord.sol#L185) | Provider, Funded, non-zero digest, before delivery expiry. | Sets Submitted, fixes the digest and creates the review deadline. |
| [`approveDeliverable`](../../contracts/Accord.sol#L200) | Client, Submitted, before review expiry. | Sets Completed and credits the provider. |
| [`raiseDispute`](../../contracts/Accord.sol#L209) | Client, Submitted, before review expiry. | Sets Disputed and starts the 72-hour window. No ledger writes. |
| [`resolveDispute`](../../contracts/Accord.sol#L221) | Arbiter, Disputed, before dispute expiry, valid outcome. | Sets Refunded or Completed and credits the named client or provider in full. |
| [`claimDeliveryRefund`](../../contracts/Accord.sol#L235) | Public, Funded, at or after delivery expiry. | Sets Refunded and credits the stored client. |
| [`claimReviewTimeout`](../../contracts/Accord.sol#L243) | Public, Submitted, at or after review expiry. | Sets Completed and credits the stored provider. |
| [`settleExpiredDispute`](../../contracts/Accord.sol#L251) | Public, Disputed, at or after dispute expiry. | Sets Split and credits the two stored parties. |
| [`withdraw`](../../contracts/Accord.sol#L260) | Recipient with a positive claim on that agreement. | Consumes the caller's claim and pays that caller. |

Four entry points are public and eight enforce a stored role or positive claim. Every ID-based entry point checks existence. The ABI contains no payable receive or fallback function, generic settlement, upgrade, token or administration interface. The only external value transfer is the checked withdrawal call. Slither's authorization output can list the shared storage reference returned by `requireAgreement` as a write for a getter. The source and ABI declare the getters read-only, and regression tests confirm they leave state unchanged.

## Timestamp findings

Slither reported ten `timestamp` findings, all low impact and medium confidence. The comparisons implement protocol deadlines against inclusion time. Block timestamps and transaction ordering can move a transaction across a cutoff. The paired paths use complementary comparisons against the same recorded deadline. [Boundary tests](../../test/disputes.test.js) · [Previous settlement review](settlement-security-review.md)

| Affected comparison | Change | Assessment and test evidence |
| --- | --- | --- |
| [Creation](../../contracts/Accord.sol#L125) | Retained | Requires a future deadline. Agreement tests reject the current and past block timestamps. |
| [Acceptance](../../contracts/Accord.sol#L150) | Retained | Allows the provider to accept only strictly before delivery expiry. Agreement tests exercise the exact cutoff and expiry. |
| [Funding](../../contracts/Accord.sol#L173) | Retained | Rejects an otherwise valid deposit at or after delivery expiry. Escrow tests check one second before, at and after it. |
| [Submission](../../contracts/Accord.sol#L189) | Retained | Moves escrow out of the delivery-refund state only if included before expiry. The last-second submission succeeds and the later refund reverts. |
| [Approval](../../contracts/Accord.sol#L204) | Retained | Review expiry closes approval and opens review timeout for Submitted agreements. The competing-transaction tests verify both sides. |
| [Dispute opening](../../contracts/Accord.sol#L213) | New | The exclusive review cutoff prevents a late client from blocking review settlement. Tests accept the last review second, reject the exact cutoff and preserve the prior deadline and accounting. |
| [Arbiter resolution](../../contracts/Accord.sol#L225) | New | The exclusive dispute cutoff prevents an arbiter award after the fallback becomes available. Both awards succeed at the last second and late resolutions revert. |
| [Delivery refund](../../contracts/Accord.sol#L238) | New | The inclusive boundary requires an expired delivery deadline and Funded state. Tests reject early execution and verify outsider transactions mined at and after the deadline. |
| [Review timeout](../../contracts/Accord.sol#L246) | New | The inclusive boundary requires an expired review deadline and Submitted state. Tests verify exact and late outsider execution and rejection once a dispute opens. |
| [Dispute timeout](../../contracts/Accord.sol#L254) | New | The inclusive boundary requires an expired dispute deadline and Disputed state. Tests verify exact and late outsider execution, one-wei and odd splits, and rejection after an arbiter award. |

## Informational findings

All twelve informational findings from the prior review remain, each with high confidence. These include nine separate library assembly findings. [OpenZeppelin StorageSlot 5.5.0](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.5.0/contracts/utils/StorageSlot.sol)

| Detector and affected code | Assessment and verification |
| --- | --- |
| `assembly` · `StorageSlot.getAddressSlot(bytes32)` | Library address slot accessor. The withdrawal guard uses the unsigned-integer accessor. |
| `assembly` · `StorageSlot.getBooleanSlot(bytes32)` | Library Boolean slot accessor. Unused by Accord's guard. |
| `assembly` · `StorageSlot.getBytes32Slot(bytes32)` | Library fixed-byte slot accessor. Unused by Accord's guard. |
| `assembly` · `StorageSlot.getUint256Slot(bytes32)` | Used by the pinned guard to access its fixed namespaced slot. Same-agreement and cross-agreement callback tests verify that it rejects nested withdrawals and releases the guard after the outer call. |
| `assembly` · `StorageSlot.getInt256Slot(bytes32)` | Library signed-integer slot accessor. Unused by Accord's guard. |
| `assembly` · `StorageSlot.getStringSlot(bytes32)` | Library string slot accessor. Unused by Accord's guard. |
| `assembly` · `StorageSlot.getStringSlot(string)` | Library string storage-reference overload. Unused by Accord's guard. |
| `assembly` · `StorageSlot.getBytesSlot(bytes32)` | Library dynamic-bytes slot accessor. Unused by Accord's guard. |
| `assembly` · `StorageSlot.getBytesSlot(bytes)` | Library dynamic-bytes storage-reference overload. Unused by Accord's guard. |
| `pragma` · Accord, ReentrancyGuard and StorageSlot | Accord requires 0.8.30 and the library permits `^0.8.20`. Truffle uses 0.8.30 for both. The compiled artifact and runtime bytecode matched on Shanghai. |
| `solc-version` · ReentrancyGuard and StorageSlot | The library's declared range includes three bugs fixed by 0.8.21 or 0.8.23. The pinned build compiler is 0.8.30. [Solidity bug register](https://github.com/ethereum/solidity/blob/v0.8.30/docs/bugs.json) |
| `low-level-calls` · [`withdraw`](../../contracts/Accord.sol#L270) | The call pays only `msg.sender` after accounting updates, under a storage-based reentrancy guard, and its result is checked. A split-recipient rejection rolls back accounting while the client's separate withdrawal succeeds. |

## Liveness and residual risks

Funded has a delivery refund, Submitted has provider settlement after review expiry, and Disputed has a split after dispute expiry. Each route remains executable by any caller in the matching state after the deadline. It still takes a transaction, gas and chain availability. The prior scanner's `locked-ether` finding remains absent. The six-route trace establishes recovery under local execution and successful withdrawals by accepting recipients.

Settlement liveness does not guarantee withdrawal liveness. A recipient that always rejects ETH preserves its claim but cannot collect it at that address. A forced transfer adds surplus to the raw balance and grants nobody a claim or recovery right. Off-chain arbiter consent and assessment, public metadata, and the economic incentives of a fixed split remain limitations. [Challenges](../challenges.md)
