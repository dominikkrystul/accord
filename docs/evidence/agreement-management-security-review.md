# Agreement management security review

On 2026-12-15, Slither 0.11.5 ran 101 detectors on the Solidity 0.8.30 agreement-management artifact. The review cross-checked the entry-point, inheritance, function-summary and authorization reports against the source and ABI. All 24 Truffle tests passed. The reviewed source is recorded in Git at `32b8fc5`. [Tests](../../test/accord.test.js) · [Traceability](../testing-plan.md#agreement-management)

## Entry points

| ABI entry point | Caller and guards | State effect |
| --- | --- | --- |
| `createAgreement` | Public. The sender becomes client. Checks title, distinct non-zero participant addresses, positive amount, non-zero digest and a future deadline. | Increments the counter and initializes a separate Created record. |
| `acceptAgreement` | Assigned provider of an existing Created agreement, with a matching digest before the deadline. | Changes that agreement's status to Accepted. |
| `cancelAgreement` | Original client of an existing Created or Accepted agreement. | Changes that agreement's status to Cancelled. |
| `getAgreement` | Public read with an explicit existence check. | Returns the full agreement tuple. |
| `agreementCount` | Public counter getter. | Returns the count. |

The reviewed artifact had three state-changing entry points, all nonpayable. It had no inheritance, admin, upgrade path, token interaction, external call, fallback or receive function. Slither's authorization printer listed the storage reference used by `getAgreement` as a write. The source and ABI marked it `view`, and the tests confirmed that the getter left state identical when sent as a transaction.

## Findings and limits

| Severity | Finding | Disposition and evidence |
| --- | --- | --- |
| Low, medium confidence | Slither flagged two R1 comparisons using `block.timestamp`, in creation and acceptance. | Retained the approved cutoff. The timestamp of the block that includes the transaction determines eligibility. Tests pin the just-before, exact and after-deadline cases. |
| Design limitation | Agreement data and logs are visible. A digest does not establish availability, authorship, quality or the arbiter's off-chain consent. | Keep sensitive material off-chain, choose public titles and arrange arbiter consent before creation. [Business rules](../business-rules.md) |
| Financial verification | Forced ETH can increase the contract balance independently of agreement accounting. | Funding and settlement tests reconcile deposits, locked funds, claims and withdrawals. [Testing plan](../testing-plan.md) |

The mapping sentinel protects ID zero and unused positive IDs from being interpreted as Created. The tests covered roles, immutable fields, terminal cancellation, interleaved records and rejection of ordinary ETH calls with deterministic fixtures. Verification used that fixed suite and static analysis.
