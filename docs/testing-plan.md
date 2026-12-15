# Testing plan

Run JavaScript contract tests through Truffle on local Ganache and supplement with browser checks using MetaMask. The design template requires at least three contract unit tests. The cases below are planned. See [project status](project-status.md) for executed checks.

| Requirement | Planned contract and browser checks |
| --- | --- |
| R1 | Create multiple agreements and verify independent IDs and state. Reject duplicate or zero addresses, invalid lifecycle actions and unauthorized callers. Exercise provider acceptance, cancellations and frozen terms. |
| R2 | Fund once with the exact wei amount. Reject partial, excess, duplicate, late and unauthorized funding. Check contract payable entry points. |
| R3 | Register a digest from the correct provider before expiry. Reject unauthorized or late submissions. In the browser, assert known SHA-256 output and compare exact files versus changed bytes without uploads. |
| R4 | Exercise approval, review timeout and withdrawal. Assert the recipient, exactly-once settlement, prevention of double withdrawals, preservation of a claim after a failed transfer and reentrancy protection. |
| R5 | Exercise each dispute award, missed delivery, timeout split and odd wei amounts. Check unauthorized actions and terminal-state rejection. |

For each timed transition, test immediately before, exactly at and after the deadline with controlled local chain time. Test accounting after every mutation, including split withdrawals in both orders, and confirm that one agreement cannot affect another. Assert events and withdrawal accounting against the deposited, locked, claimable and withdrawn amounts.

For the end-to-end attempt, cover missing MetaMask, connect and rejection, a wrong chain, a missing deployment, account and network changes, transaction success and failure, and balance and role-based UI refresh. Collect a screenshot of an actual Accord deployment and redact any exposed credentials before saving evidence.

Phase 5.0 uses a disposable compilation, deployment and test probe to validate the tooling. It earns no credit as an Accord unit test or project deployment.
