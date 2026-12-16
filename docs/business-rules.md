# Agreement business rules

These rules describe the approved lifecycle. Terminal states are **Completed**, **Refunded**, **Cancelled** and **Split**. Terminal agreements cannot reopen. The title, terms hash, agreed amount, delivery deadline and three participant addresses are immutable after creation. Funding must equal the agreed amount in wei and can happen only once.

The transaction sender is the client. Creation requires a non-empty public title, distinct non-zero participant addresses, a positive wei amount, a non-zero SHA-256 terms digest and a delivery deadline strictly in the future. The contract assigns sequential IDs starting at 1. Every operation taking an ID rejects nonexistent agreements. The parties arrange the arbiter's consent off-chain before creation.

| From | To | Trigger and guard | Implementation |
| --- | --- | --- | --- |
| Created | Accepted | Assigned provider supplies the stored terms hash before the delivery deadline. | Verified |
| Created or Accepted | Cancelled | Original client cancels an unfunded agreement, including at or after its delivery deadline. | Verified |
| Accepted | Funded | The original client funds the exact agreed wei amount before the delivery deadline. | Verified |
| Funded | Submitted | The assigned provider registers a non-zero 32-byte deliverable hash once before the delivery deadline. Submission starts a 48-hour review period and keeps the funds locked. | Verified |
| Funded | Refunded | Anyone triggers a delivery refund at or after the delivery deadline. The client receives the entire lock. | Verified |
| Submitted | Completed | Original client approves strictly before the review deadline. The provider receives a claim for the full locked amount. | Verified |
| Submitted | Completed | Anyone triggers a review timeout at or after the review deadline. The provider receives the entire lock. | Verified |
| Submitted | Disputed | The original client raises a dispute strictly before the review deadline. The dispute deadline is 72 hours after inclusion. | Verified |
| Disputed | Completed | The assigned arbiter awards the entire lock to the provider strictly before the dispute deadline. | Verified |
| Disputed | Refunded | The assigned arbiter awards the entire lock to the client strictly before the dispute deadline. | Verified |
| Disputed | Split | Anyone triggers dispute timeout at or after the dispute deadline. The client receives the rounded-down half and the provider receives the remainder. | Verified |

The client selects the delivery deadline. Funding and submission require `block.timestamp < deliveryDeadline`. A submission mined in time closes the delivery-refund path. The review deadline is the submission block timestamp plus 48 hours. Approval and dispute creation require `block.timestamp < reviewDeadline`. Raising a dispute closes both approval and review timeout and keeps the digest, review deadline and ledger unchanged. Arbiter decisions require `block.timestamp < disputeDeadline`. A registered digest cannot be replaced. The [browser comparison](architecture.md#document-integrity) computes SHA-256 locally.

Timeout actions require `block.timestamp >= deadline`, the applicable source state and an explicit transaction. Review timeout protects the provider when the client leaves a submitted deliverable unreviewed. The caller pays gas and gains no entitlement or control over the allocation. The first valid state transition closes its competing paths.

Every settlement records claims without transferring ETH or paying the arbiter. Claims remain available after expiry and when another participant is unavailable. Each recipient withdraws their full claim to their own address. A failed transfer preserves the claim. A successful withdrawal preserves the terminal state.

An arbiter can only select the client or provider as the winner. The arbiter cannot set an amount or destination. Dispute timeout allocates `locked / 2` using integer division to the client and the remaining wei to the provider. A 100 wei lock splits 50/50, 101 wei splits 50/51, and 1 wei creates only a 1 wei provider claim.

A party expecting to lose may prefer a 50/50 fallback and could raise a weak dispute or delay cooperation with the arbiter. The fallback can underpay a provider who delivered satisfactory work or charge a client for deficient work. It prioritizes eventual recovery of locked funds with a predictable split. It does not evaluate the merits of the dispute.

The contract cannot verify the arbiter's off-chain consent, impartiality or assessment of the work. An unavailable arbiter or missing evidence can leave the case unresolved until a caller pays gas to trigger the fallback. A recipient that permanently rejects ETH can still have an inaccessible claim after settlement.
