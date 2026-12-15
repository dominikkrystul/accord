# Challenges

| Challenge | Planned response or open limitation |
| --- | --- |
| Reentrancy and failed payments | Withdrawals use Checks-Effects-Interactions and OpenZeppelin's reentrancy guard. Receiver tests verify rollback and same-agreement and cross-agreement callback protection. A receiver that always rejects ETH cannot collect its claim through its current address. |
| Incorrect access control | Explicit per-agreement role checks and negative tests for every privileged action. |
| Duplicate payments | Enforce exactly-once funding and settlement, and consume a withdrawal claim before transferring. |
| Settlement and withdrawal liveness | Every funded state has a permitted settlement path after its deadline. Someone must submit the transaction and pay gas. A permanently rejecting recipient may still have an inaccessible claim even after successful settlement. |
| Arbiter availability and trust | Parties obtain consent off-chain. Distinct addresses do not prove identity, consent or impartiality. The arbiter relies on evidence shared off-chain and can award only the entire amount to one party. |
| Strategic dispute timeout abuse | A fixed 50/50 fallback can favor a party expecting to lose and can produce an outcome that does not match the merits. The fallback requires the expiry of the dispute period and a caller willing to pay gas. |
| Unexpected ETH and outstanding liabilities | Funding, all six settlements and withdrawals are reconciled per agreement and across the contract. Forced ETH increases only the raw ETH balance. Unallocated surplus has no administrative or ordinary withdrawal path. |
| Confidentiality and on-chain privacy | Keep files off-chain and avoid sensitive titles. Addresses, amounts, hashes and events are observable. A digest does not make predictable content secret. |
| Legal enforceability and payment regulations | Document open legal questions before considering real payments or jurisdictions. |
| Wallet usability and key loss | The simulation blocks account views on connection failures and separates rejected, reverted and failed requests. Live provider errors and receipt recovery still require verification. There is no key recovery. |
| Legacy tooling | Pin Truffle and Ganache, and restrict tooling to loopback and test ETH. |
| Agreement discovery scalability | Evaluate event-based discovery and bounded reads as the number of agreements grows. |
| File availability | Participants arrange their own exchange and backups. |
| Contract immutability | Review and test before release. Treat upgrades and migrations as later design decisions. |
| Ganache versus a production network | Local tests do not establish real network behavior under fees, confirmation delays, reorgs or adversarial ordering. |

### Timing and client inputs

An arbitrarily distant deadline can strand a funded balance for practical purposes if the provider disappears. A late deposit can leave almost no time to submit. Both parties should check the actual deadline and wait for confirmed funding before work. The contract places no maximum on title length beyond transaction limits. Oversized or malformed titles can disrupt a naive list view. Use bounded reads, isolate bad records and keep sensitive data out of public fields. [Integration notes](architecture.md#frontend-integration-contract)

The [dependency assessment](evidence/contract-security-assessment.md#compiler-and-dependency-review) identifies risks in the pinned development and browser packages. Keep local RPC isolated and use disposable accounts. The [browser review](evidence/browser-dependencies.md) found affected code in a broad Web3.js bundle probe. The [current application build](evidence/browser-dependencies.md#application-bundle) omits that dependency path. Check the live adapter and its input limits before handling external data.
