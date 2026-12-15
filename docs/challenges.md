# Challenges

| Challenge | Planned response or open limitation |
| --- | --- |
| Reentrancy and contract vulnerabilities | Pull payments, checks before external calls, reentrancy protection and adversarial tests. |
| Incorrect access control | Explicit per-agreement role checks and negative tests for every privileged action. |
| Duplicate payments | Enforce exactly-once funding and settlement, and consume a withdrawal claim before transferring. |
| Locked escrow | Define timeout routes, account for funds per agreement and test deadline boundaries. Users must submit timeout transactions. |
| Arbiter availability and trust | Require distinct participants and an expiry fallback. The arbiter still needs to assess off-chain facts. |
| Strategic dispute timeout abuse | Document incentives and unfair outcomes under the fixed split. |
| Confidentiality and on-chain privacy | Keep files off-chain and avoid sensitive titles. Addresses, amounts, hashes and events are observable. A digest does not make predictable content secret. |
| Legal enforceability and payment regulations | Document open legal questions before considering real payments or jurisdictions. |
| Wallet usability and key loss | Provide clear account, network and transaction feedback. MVP has no key recovery. |
| Legacy tooling | Pin Truffle and Ganache, and restrict tooling to loopback and test ETH. |
| Agreement discovery scalability | Evaluate event-based discovery and bounded reads as the number of agreements grows. |
| File availability | Participants arrange their own exchange and backups. |
| Contract immutability | Review and test before release. Treat upgrades and migrations as later design decisions. |
| Ganache versus a production network | Local tests do not establish real network behavior under fees, confirmation delays, reorgs or adversarial ordering. |
