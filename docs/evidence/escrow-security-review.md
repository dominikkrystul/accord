# Escrow funding and submission security review

On 2026-12-15, Slither 0.11.5 analyzed the funding-and-submission artifact with 101 detectors. The review compared the entry-point, inheritance, function-summary and authorization reports against the source and ABI. All 47 Truffle tests passed. The reviewed source is recorded in Git at `9419df2`. [Agreement management review](agreement-management-security-review.md) · [Truffle tests](../../test/escrow.test.js) · [Deployment evidence](escrow-deployment.json)

## Entry points and custody

| Entry point | Caller and guards | State and value effects |
| --- | --- | --- |
| `createAgreement` | Public. Caller becomes the client after validation. | Initializes a Created record. Nonpayable. |
| `acceptAgreement` | Assigned provider, existing Created agreement, matching digest and before the delivery deadline. | Changes status to Accepted. Nonpayable. |
| `cancelAgreement` | Original client, existing Created or Accepted agreement. | Changes status to Cancelled. Nonpayable. |
| `fundAgreement` | Original client, existing Accepted agreement, before the delivery deadline and exact agreed value. | Sole payable entry point. Records deposited and locked wei for that ID, increases total liabilities by that amount and sets Funded. |
| `submitDeliverable` | Assigned provider, existing Funded agreement, before the delivery deadline and non-zero digest. | Updates the digest, review deadline and status. Nonpayable, with no escrow writes or external calls. |

Accord had one public and four role-restricted write entry points in this build. The ID-based reads validate existence, including both financial getters. The ABI confirms that the getters are read-only. Slither's storage-alias output also attributed writes to the getters sharing `requireAgreement`. The helper returns a storage reference and checks the ID. The scanned artifact has no receive or fallback function, administration, inheritance, proxy, token interactions or external calls.

## Findings compared with agreement management

| Finding | Change | Disposition |
| --- | --- | --- |
| `locked-ether`, medium impact, high confidence | New. Funding accepts ETH. This build has no withdrawal or refund entry point. | Test deposits on this historical deployment remain locked. |
| Two `timestamp` findings, low impact, medium confidence | Retained on creation and acceptance. | The block timestamp enforces the approved expiry cutoff. |
| Two `timestamp` findings, low impact, medium confidence | New on funding and submission. | The block timestamp enforces the required strict cutoff. Tests cover one second before, exactly at and just after expiry. |

The tests read post-revert state and decode exact errors. A successful submission preserves immutable fields and funded balances. State guards prevent repeated funding, deliverable replacement and cancellation after funding. A test-only constructor forced a 19 wei transfer to Accord. This changed the actual ETH balance without increasing any deposit, lock, recipient balance or liability. The settlement review tracks payout controls and remaining limits. [Test traceability](../testing-plan.md#escrow-funding-and-deliverable-registration) · [Settlement review](settlement-security-review.md)
