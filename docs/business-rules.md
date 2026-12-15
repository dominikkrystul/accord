# Agreement business rules

These rules describe the approved lifecycle. Terminal states are **Completed**, **Refunded**, **Cancelled** and **Split**. Terminal agreements cannot reopen. The title, terms hash, agreed amount, delivery deadline and three participant addresses are immutable after creation. Funding must equal the agreed amount in wei and can happen only once.

The transaction sender is the client. Creation requires a non-empty public title, distinct non-zero participant addresses, a positive wei amount, a non-zero SHA-256 terms digest and a delivery deadline strictly in the future. The contract assigns sequential IDs starting at 1. Every operation taking an ID rejects nonexistent agreements. The parties arrange the arbiter's consent off-chain before creation.

| From | To | Trigger and guard | Implementation |
| --- | --- | --- | --- |
| Created | Accepted | Assigned provider supplies the stored terms hash before the delivery deadline. | Verified |
| Created or Accepted | Cancelled | Original client cancels an unfunded agreement, including at or after its delivery deadline. | Verified |
| Accepted | Funded | The original client funds the exact agreed wei amount before the delivery deadline. | Verified |
| Funded | Submitted | The assigned provider registers a non-zero 32-byte deliverable hash once before the delivery deadline. Submission starts a 48-hour review period and keeps the funds locked. | Verified |
| Funded | Refunded | Anyone triggers a delivery refund at or after the delivery deadline. | Planned |
| Submitted | Completed | Original client approves strictly before the review deadline. The provider receives a claim for the full locked amount. | Verified |
| Submitted | Completed | Anyone triggers a review timeout at or after the review deadline. | Planned |
| Submitted | Disputed | Client raises a dispute within the review period. | Planned |
| Disputed | Completed | Assigned arbiter awards 100% to the provider within the dispute period. | Planned |
| Disputed | Refunded | Assigned arbiter awards 100% to the client within the dispute period. | Planned |
| Disputed | Split | Anyone triggers dispute timeout at or after the dispute deadline. | Planned |

The client selects the delivery deadline. In-period actions require `block.timestamp < deadline`. Funding and submission both reject a transaction at the exact delivery deadline. Funded and Submitted agreements cannot be cancelled. The review deadline is the timestamp of the submission block plus 48 hours. A registered digest cannot be replaced. Browser-based SHA-256 comparison remains planned.

In the planned flow, raising a dispute starts a 72-hour dispute period. Timeout actions require `block.timestamp >= deadline` and an explicit transaction. The caller receives no reward and cannot redirect funds. The agreement's stored rules alone determine the recipients and amounts.

Approval records the provider's claim without transferring ETH. The claim remains available after the review deadline or when the client is unavailable. The provider withdraws their full claim to their own address. A failed transfer preserves the claim, and a successful withdrawal leaves the agreement Completed.

Planned review timeout allocates the full amount to the provider. Missed delivery allocates the full amount to the client. An arbiter decision allocates the full amount to one party. A dispute timeout allocates `amount / 2` using integer division to the client and the remaining wei to the provider.

A party expecting to lose may prefer a 50/50 fallback and could raise a weak dispute or delay cooperation with the arbiter. The fallback can underpay a provider who delivered satisfactory work or charge a client for deficient work. It prioritizes eventual recovery of locked funds with a predictable split. It does not evaluate the merits of the dispute.

The contract cannot verify the arbiter's off-chain consent, impartiality or assessment of the work. An unavailable arbiter or missing evidence can leave the case unresolved until a caller pays gas to trigger the planned fallback.
