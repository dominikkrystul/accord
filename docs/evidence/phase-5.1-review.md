# Phase 5.1 security review

AI-assisted review on 2026-12-15 of the Accord contract, its Truffle migration and 24 passing tests. Slither 0.11.5 ran 101 detectors on the Solidity 0.8.30 Truffle artifact. The review used the entry-point, inheritance, function-summary and variables-and-authorization reports, then checked the source and ABI directly. [Source](../../contracts/Accord.sol) · [Tests](../../test/accord.test.js) · [Traceability](../testing-plan.md)

## Entry points

| ABI entry point | Caller and guards | State effect |
| --- | --- | --- |
| [`createAgreement`](../../contracts/Accord.sol#L56) | Public. The sender becomes client. Checks title, distinct non-zero participant addresses, positive amount, non-zero digest and a future deadline. | Increments the counter and initializes a separate Created record. |
| [`acceptAgreement`](../../contracts/Accord.sol#L92) | Assigned provider of an existing Created agreement, with a matching digest before the deadline. | Changes that agreement's status to Accepted. |
| [`cancelAgreement`](../../contracts/Accord.sol#L103) | Original client of an existing Created or Accepted agreement. | Changes that agreement's status to Cancelled. |
| [`getAgreement`](../../contracts/Accord.sol#L115) | Public read with an explicit existence check. | Returns the full agreement tuple. |
| [`agreementCount`](../../contracts/Accord.sol#L53) | Public counter getter. | Returns the count. |

The Phase 5.1 artifact had three state-changing entry points, all nonpayable. There was no inheritance, admin, upgrade path, token interaction, external call, fallback or receive function. Slither's authorization printer listed the storage reference used by `getAgreement` as a write. The source and ABI marked it `view`, and the tests confirmed that the getter left state identical when sent as a transaction.

## Findings and limits

| Severity | Finding | Disposition and evidence |
| --- | --- | --- |
| Low, medium confidence | Slither flagged two R1 comparisons using `block.timestamp`, in creation and acceptance. | Retained the approved cutoff. The timestamp of the block that includes the transaction determines eligibility. Tests pin the just-before, exact and after-deadline cases. |
| Design limitation | Agreement data and logs are visible. A digest does not establish availability, authorship, quality or the arbiter's off-chain consent. | Keep sensitive material off-chain, choose public titles and arrange arbiter consent before creation. [Business rules](../business-rules.md) |
| Deferred financial checks | Forced ETH can increase the contract balance independently of agreement accounting. | Later phases must reconcile deposits, locked funds, claims and withdrawals per agreement, and check that aggregate liabilities remain covered. [Testing plan](../testing-plan.md#planned-follow-up) |

The mapping sentinel protects ID zero and unused positive IDs from being interpreted as Created. The tests covered roles, immutable fields, terminal cancellation, interleaved records and rejection of ordinary ETH calls with deterministic fixtures. Separate fuzzing and formal verification were outside the Phase 5.1 review.
