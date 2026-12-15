# Challenges

| Challenge | Planned response or open limitation |
| --- | --- |
| Reentrancy and contract vulnerabilities | Pull payments, checks before external calls, reentrancy protection and adversarial tests. |
| Incorrect access control | Explicit per-agreement role checks and negative tests for every privileged action. |
| Duplicate payments | Enforce exactly-once funding and settlement, and consume a withdrawal claim before transferring. |
| Locked escrow | Phase 5.2 accepts deposits and has no payout or refund path. Its local test deposits remain locked. Planned timeouts require a transaction, and expiry alone cannot guarantee prompt settlement. |
| Arbiter availability and trust | Parties obtain consent off-chain. Distinct addresses do not prove identity, consent or impartiality. The arbiter relies on evidence shared off-chain and can award only the entire amount to one party. |
| Strategic dispute timeout abuse | A fixed 50/50 fallback can favor a party expecting to lose and can produce an outcome that does not match the merits. The fallback requires the expiry of the dispute period and a caller willing to pay gas. |
| Unexpected ETH and outstanding liabilities | Phase 5.2 verifies conservation while deposits stay locked, including when forced ETH increases only the balance. Settlement and withdrawal need fresh conservation and liability checks. Surplus handling remains open. |
| Confidentiality and on-chain privacy | Keep files off-chain and avoid sensitive titles. Addresses, amounts, hashes and events are observable. A digest does not make predictable content secret. |
| Legal enforceability and payment regulations | Document open legal questions before considering real payments or jurisdictions. |
| Wallet usability and key loss | Provide clear account, network and transaction feedback. MVP has no key recovery. |
| Legacy tooling | Pin Truffle and Ganache, and restrict tooling to loopback and test ETH. |
| Agreement discovery scalability | Evaluate event-based discovery and bounded reads as the number of agreements grows. |
| File availability | Participants arrange their own exchange and backups. |
| Contract immutability | Review and test before release. Treat upgrades and migrations as later design decisions. |
| Ganache versus a production network | Local tests do not establish real network behavior under fees, confirmation delays, reorgs or adversarial ordering. |
