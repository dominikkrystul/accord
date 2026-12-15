# Product requirements

Accord is an Ethereum escrow DApp for businesses hiring service providers. Its full title is *Accord: A Decentralized Platform for Business Agreements and Automated Escrow Payments*. Programmable payment rules give participants a shared record of funding, submission and settlement while holding test ETH until the applicable conditions are met.

## MVP features

| ID  | Feature                       | Required behavior                                                                                                                                                         |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Service Agreement Management  | The client creates independent agreements with a single agreed amount, assigned roles, immutable terms and a delivery deadline. The provider accepts the registered digest. The client may cancel before funding. |
| R2  | Secure Escrow Funding         | The client funds an accepted agreement exactly once for the specified wei amount before the delivery deadline.                                                            |
| R3  | Deliverable Verification      | The provider registers a deliverable hash. Users can compare locally selected terms or deliverables against their registered hashes.                                      |
| R4  | Conditional Payment Release   | Client approval or a review timeout allocates funds to the provider. Recipients withdraw their allocated funds.                                                           |
| R5  | Dispute and Refund Management | The client can dispute within the review period. Arbiter decisions, missed delivery and dispute timeout settle escrow according to the business rules.                    |

## Participants and scope

- **Client** creates an agreement, assigns participants, deposits ETH and approves or disputes the submission.
- **Service Provider** accepts the agreement, registers the deliverable hash and withdraws available payments.
- **Arbiter** resolves disputes within an agreement under the agreed rules.
- Roles are assigned per agreement. All three addresses must be distinct and non-zero. There is no privileged platform administrator.
- The MVP uses test ETH and a local network. The browser and chain handle execution without a central backend or database. Documents stay on users’ devices and are shared separately between participants.

## Business and legal rationale

The proposed value is transparent payment rules and a shared record without a central escrow operator. Parties still need agreed off-chain terms, a reliable file exchange method and an arbiter they trust. On-chain settlement and hash registration leave questions about enforceability, participant identity and payment regulation. Any real-payment use would require jurisdiction-specific review. The MVP has no platform token or commercial payment processing.

Phase 5.1 implements and verifies the R1 contract operations and public reads. The browser flow and R2–R5 remain planned. See [business rules](business-rules.md), [architecture](architecture.md) and the [testing plan](testing-plan.md) for enforcement and traceability.
