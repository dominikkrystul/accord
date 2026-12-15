# Agreement business rules

These rules describe the approved lifecycle. Terminal states are **Completed**, **Refunded**, **Cancelled** and **Split**. Terminal agreements cannot reopen. The title, terms hash, agreed amount, delivery deadline and three participant addresses are immutable after creation. In the planned funding flow, funding must equal the agreed amount in wei and can happen only once.

The transaction sender is the client. Creation requires a non-empty public title, distinct non-zero participant addresses, a positive wei amount, a non-zero SHA-256 terms digest and a delivery deadline strictly in the future. The contract assigns sequential IDs starting at 1. Every operation taking an ID rejects nonexistent agreements. The parties arrange the arbiter's consent off-chain before creation.

| From | To | Trigger and guard | Phase |
| --- | --- | --- | --- |
| Created | Accepted | Assigned provider supplies the stored terms hash before the delivery deadline. | 5.1 |
| Created or Accepted | Cancelled | Original client cancels an unfunded agreement, including at or after its delivery deadline. | 5.1 |
| Accepted | Funded | Client funds the full amount before the delivery deadline. | Planned |
| Funded | Submitted | Assigned provider registers the deliverable hash before the delivery deadline. | Planned |
| Funded | Refunded | Anyone triggers a delivery refund at or after the delivery deadline. | Planned |
| Submitted | Completed | Client approves within the review period, or anyone triggers a review timeout at or after the review deadline. | Planned |
| Submitted | Disputed | Client raises a dispute within the review period. | Planned |
| Disputed | Completed | Assigned arbiter awards 100% to the provider within the dispute period. | Planned |
| Disputed | Refunded | Assigned arbiter awards 100% to the client within the dispute period. | Planned |
| Disputed | Split | Anyone triggers dispute timeout at or after the dispute deadline. | Planned |

The client selects the delivery deadline. In the planned flow, submission starts a 48-hour review period and raising a dispute starts a 72-hour dispute period. In-period actions require `block.timestamp < deadline`. Timeout actions require `block.timestamp >= deadline` and an explicit transaction. The caller receives no reward and cannot redirect funds. The agreement's stored rules alone determine the recipients and amounts. Funded agreements cannot be unilaterally cancelled.

Approval and review timeout allocate the full amount to the provider. Missed delivery allocates the full amount to the client. An arbiter decision allocates the full amount to one party. A dispute timeout allocates `amount / 2` using integer division to the client and the remaining wei to the provider. Withdrawals may only claim the caller's allocation.

A party expecting to lose may prefer a 50/50 fallback and could raise a weak dispute or delay cooperation with the arbiter. The fallback can underpay a provider who delivered satisfactory work or charge a client for deficient work. It prioritizes eventual recovery of locked funds with a predictable split. It does not evaluate the merits of the dispute.

The contract cannot verify the arbiter's off-chain consent, impartiality or assessment of the work. An unavailable arbiter or missing evidence can leave the case unresolved until a caller pays gas to trigger the planned fallback.
