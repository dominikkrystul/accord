# Agreement business rules

These rules describe the proposed contract. Terminal states are **Completed**, **Refunded**, **Cancelled** and **Split**. Terminal agreements cannot reopen. The terms, agreed amount and three participant addresses are immutable after creation. Funding must equal the agreed amount in wei and can happen only once.

| From | To | Trigger and guard |
| --- | --- | --- |
| Created | Accepted | Assigned provider accepts before the delivery deadline. |
| Created or Accepted | Cancelled | Cancellation before funding. Caller policy requires approval before implementation. |
| Accepted | Funded | Client funds the full amount before the delivery deadline. |
| Funded | Submitted | Assigned provider registers the deliverable hash before the delivery deadline. |
| Funded | Refunded | Delivery refund transaction at or after the delivery deadline. |
| Submitted | Completed | Client approves within the review period, or a review timeout transaction arrives at or after the review deadline. |
| Submitted | Disputed | Client raises a dispute within the review period. |
| Disputed | Completed | Assigned arbiter awards 100% to the provider within the dispute period. |
| Disputed | Refunded | Assigned arbiter awards 100% to the client within the dispute period. |
| Disputed | Split | Dispute timeout transaction at or after the dispute deadline. |

The client selects the delivery deadline. Submission starts a 48-hour review period. Raising a dispute starts a 72-hour dispute period. In-period actions require `block.timestamp < deadline`. Timeout actions require `block.timestamp >= deadline`. A timeout requires an explicit transaction. The chain does not execute one as time passes.

Approval and review timeout allocate the full amount to the provider. Missed delivery allocates the full amount to the client. An arbiter decision allocates the full amount to one party. A dispute timeout allocates `amount / 2` using integer division to the client and the remaining wei to the provider. Withdrawals may only claim the caller's allocation.

A party expecting to lose may prefer a 50/50 fallback and could raise a weak dispute or delay cooperation with the arbiter. The fallback can underpay a provider who delivered satisfactory work or charge a client for deficient work. It prioritizes eventual recovery of locked funds with a predictable split. It does not evaluate the merits of the dispute.

The authorized callers for cancellation and the three timeout transactions still require confirmation before contract implementation. The approval and arbiter decision cutoffs follow the supplied in-period versus timeout boundary rule.
