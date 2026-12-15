# Settlement and withdrawal security review

On 2026-12-15, Slither 0.11.5 scanned the pinned Solidity 0.8.30 artifact and its OpenZeppelin imports with 101 detectors. The review compared the entry-point, inheritance, function summary and authorization reports with the contract source and compiled ABI. Truffle tests exercised access control, deadlines, callback behavior, rollback and financial conservation. [Test traceability](../testing-plan.md#approval-and-withdrawals) · [Deployment evidence](settlement-deployment.json)

## Entry points

| Entry point | Caller and state | State and value effects |
| --- | --- | --- |
| [`createAgreement`](../../contracts/Accord.sol#L87) | Public. Caller becomes client after input validation. | Creates an independent record. |
| [`acceptAgreement`](../../contracts/Accord.sol#L123) | Assigned provider, Created state, matching digest and before delivery expiry. | Sets Accepted. |
| [`cancelAgreement`](../../contracts/Accord.sol#L134) | Original client, Created or Accepted state. | Sets Cancelled without moving ETH. |
| [`fundAgreement`](../../contracts/Accord.sol#L146) | Original client, Accepted state, exact value and before delivery expiry. | Sole payable entry point. Records the deposit and lock, increases liabilities and sets Funded. |
| [`submitDeliverable`](../../contracts/Accord.sol#L162) | Assigned provider, Funded state, valid digest and before delivery expiry. | Registers the digest, sets the review deadline and sets Submitted. |
| [`approveDeliverable`](../../contracts/Accord.sol#L177) | Original client, Submitted state and before review expiry. | Consumes the lock, credits the provider and sets Completed. Liabilities stay unchanged. |
| [`withdraw`](../../contracts/Accord.sol#L186) | Caller with a positive claim on the specified agreement. | Clears the claim, records the withdrawal and reduces liabilities before transferring to the caller. |

Every ID-based entry point checks existence. Funding is the only payable function. There are no receive, fallback, token, upgrade or recovery entry points. The settlement helper is private and credits only the agreement's stored client and provider. It rejects an empty lock or an allocation above it. The only current caller validates the Submitted state and sets Completed. Truffle verifies that the digest, agreed amount, participants and deadlines survive approval and that withdrawal leaves Completed unchanged. [Accounting and interfaces](../architecture.md#approval-and-withdrawals)

## Static analysis

Slither reported **17 findings**, including dependency results. [Previous escrow review](escrow-security-review.md)

| Finding | Count and severity | Disposition |
| --- | --- | --- |
| `timestamp` | 5 low, medium confidence | Four checks retained from the escrow build, plus the new review cutoff in approval. Tests pin the block timestamp immediately before, at and after the cutoff. Transaction inclusion determines the result near expiry. |
| `low-level-calls` | 1 informational, high confidence | Withdrawal uses a checked ETH call to the caller after accounting updates. Failure reverts all writes. Receiver tests check that the claim survives rejection and that a separate recipient can still withdraw. |
| `assembly` | 9 informational, high confidence | The imported `StorageSlot` helper uses assembly to return typed storage references. The guard uses its unsigned integer access on a fixed namespaced slot. |
| `pragma`, `solc-version` | 2 informational, high confidence | OpenZeppelin declares `^0.8.20`; Accord pins 0.8.30. Truffle compiled both with 0.8.30. The three flagged compiler bugs were fixed in 0.8.21 or 0.8.23. [Compiler bug register](https://github.com/ethereum/solidity/blob/v0.8.30/docs/bugs.json) |

The previous medium-impact `locked-ether` finding no longer appears with a working withdrawal entry point. The deployment verifies a complete payout, with no balance or liability left for that agreement. Missed deliveries and unapproved submissions can still lock funds, and the planned dispute path needs its own recovery rules. A receiver that always rejects ETH retains its claim but cannot collect it at that address. [Challenges](../challenges.md)

## Financial and callback checks

Approval moves the entire tested lock into a provider claim with no external interaction. Withdrawal updates claimable, withdrawn and aggregate liability amounts before the external call. One storage-based `nonReentrant` guard covers all agreement IDs. Test receivers verified the exact rejection of callbacks targeting both the withdrawing agreement and another agreement with a live claim. The two outer withdrawals succeeded independently when eligible. Test-only fixtures are compiled in the settlement suite and excluded from the migration.

The generated checks reconcile deposited wei against locked, claimable and withdrawn wei and compare aggregate liabilities with the actual balance after each transaction, including mined reverts. Forced ETH before settlement and withdrawal stays outside all claims. The surplus has no disposal policy. [Financial tests](../../test/settlement.test.js)
