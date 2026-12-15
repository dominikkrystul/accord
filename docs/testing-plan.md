# Testing plan

Run JavaScript contract tests through Truffle on local Ganache. The HSLU design template requires at least three contract unit tests. Browser checks with MetaMask are planned. See [assignment requirements](assignment-requirements.md) and [project status](project-status.md).

## Verified in Phase 5.1

`npm run test` passed all **24** cases on Ganache 7.9.2. Each test deploys a fresh instance. Fixed fixtures use exact wei values and SHA-256 digests. Deadline cases mine a block at the requested timestamp, confirm its timestamp and call against the mined block. Negative cases assert the exact Solidity error selector or the compiler's empty revert for nonpayable calls. Positive state changes use transactions. [Test source](../test/accord.test.js) · [Contract source](../contracts/Accord.sol)

| Requirement | Contract entry point | Test group and verified behavior |
| --- | --- | --- |
| R1 | `createAgreement` | **Creation (9)**. Sender-derived client, initial state and every stored field, event, empty title, two zero-address cases, all three duplicate pairs, zero wei, zero digest, past and current deadlines, and rejection of ETH even with valid input. |
| R1 | `acceptAgreement` | **Acceptance (6)**. Provider with the correct digest, event, unchanged original fields, wrong roles and digest, success just before expiry, rejection at and after expiry, and repeated acceptance. |
| R1 | `cancelAgreement` | **Cancellation (5)**. Original client can cancel Created and Accepted, including either after expiry. Verifies event, zero contract balance, wrong roles, repeated cancellation, and rejection when attempting to accept a cancelled agreement. |
| R1 | `getAgreement`, `agreementCount`, all ID-based paths and all write paths | **Lookups and invariants (4)**. Missing zero and unused positive IDs, public reads, no state changes from getters even when invoked in transactions, sequential IDs, correct count after cancellation, interleaved and role-isolated records with exact wei including `uint256` max, and rejection of direct ETH or ETH attached to acceptance or cancellation. |

R2–R5 and browser interaction remain outside this evidence. The security review records the entry-point inventory and residual risks. [Phase 5.1 review](evidence/phase-5.1-review.md)

## Planned follow-up

| Requirement | Planned contract and browser checks |
| --- | --- |
| R1 browser flow | Exercise creation, acceptance against the selected terms digest, cancellation and public agreement reads from the connected frontend. |
| R2 | Fund once with the exact wei amount. Reject partial, excess, duplicate, late and unauthorized funding. Check contract payable entry points. |
| R3 | Register a digest from the correct provider before expiry. Reject unauthorized or late submissions. In the browser, assert known SHA-256 output and compare exact files versus changed bytes without uploads. |
| R4 | Exercise approval, review timeout and withdrawal. Assert the recipient, exactly-once settlement, prevention of double withdrawals, preservation of a claim after a failed transfer and reentrancy protection. |
| R5 | Exercise each dispute award, missed delivery, timeout split and odd wei amounts. Check unauthorized actions and terminal-state rejection. |

For each timed transition, test immediately before, exactly at and after the deadline with controlled local chain time. Check that a funded agreement rejects cancellation, and that an unrelated account can trigger each eligible timeout without earning a reward or choosing the recipients. Check that the provider receives any odd wei on a dispute timeout. Test accounting after every mutation, including split withdrawals in both orders, and confirm that one agreement cannot affect another. Reconcile per-agreement deposits, locked funds, claims and withdrawals. Check that the contract balance covers all locked and claimable wei across agreements and that forced ETH can only increase surplus, with no effect on agreement accounting or claims.

For the end-to-end attempt, cover missing MetaMask, connect and rejection, a wrong chain, a missing deployment, account and network changes, transaction success and failure, and balance and role-based UI refresh. Collect a screenshot of an actual Accord deployment and redact any exposed credentials before saving evidence.

Phase 5.0 used a disposable probe for tooling verification. The Phase 5.1 deployment record identifies the actual contract, transaction, receipt and verified runtime bytecode. The assignment screenshot remains pending. [Local deployment record](evidence/phase-5.1-deployment.json)
