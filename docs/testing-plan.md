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

All 24 tests passed again before the Phase 5.1 checkpoint and in the full Phase 5.2 suite. [Phase 5.1 review](evidence/phase-5.1-review.md)

## Verified in Phase 5.2

`npm run test` passed **47 tests** on Ganache 7.9.2. The original 24 R1 tests are unchanged. The 23 new tests deploy fresh Accord instances with fixed fixtures. Boundary tests mine and verify blocks at deadline minus one second, at the exact deadline and one second after. The tests assert exact custom-error selectors or empty nonpayable revert data. Transaction rollback cases also verify the failed receipt, replay for the exact error at that block, and read the resulting state. [Escrow tests](../test/escrow.test.js)

| Requirement | Contract interface | Coverage |
| --- | --- | --- |
| R2 | `fundAgreement` and `cancelAgreement` | **6 funding tests.** Exact-value funding, status, event, wrong callers and states, zero/under/overpayment, duplicate funding, cancellation after funding, deadline boundaries and unchanged accounting after failed funding transactions. |
| R3 | `submitDeliverable` | **6 submission tests.** Assigned provider, valid digest and event, exact 48-hour timer, immutable terms and escrow, caller and state restrictions, zero digest, duplicate and replacement rejection, deadline boundaries and attached ETH rejection. |
| R1–R3 | ID-based escrow getters, custody and shared accounting | **3 integrity tests and 8 generated cases.** Missing IDs, ordinary ETH rejection, forced ETH surplus, exact wei, per-agreement conservation, aggregate liabilities and isolation across wallet roles. |

The generated cases cross four wei boundary inputs (1, 2, `2^53 − 1`, `2^53 + 1`) with two wallet rotations. Each case creates two agreements with different amounts and shared wallets in different roles. Across all eight cases, the suite verified **16 successful deposits, 8 mined reverts for invalid funding amounts, 8 submissions and 40 accounting checkpoints** on deployed Solidity bytecode. The checkpoints compare external expected deposits, isolated ledger fields, aggregate liabilities and actual ETH balance. The separate forced-transfer test added 19 wei to the contract balance and verified that the surplus stayed outside both agreements' ledgers during further funding and submission. This phase uses bounded deterministic generation in Truffle. Broader fuzzing is planned for Phase 6.

The deployment verification exercised a separate four-transaction workflow. It recorded agreement 1 as Submitted with unchanged custody of 9,007,199,254,740,993 wei and zero recipient claims or withdrawals. [RPC deployment evidence](evidence/phase-5.2-deployment.json) · [Phase 5.2 security review](evidence/phase-5.2-review.md)

## Planned follow-up

| Requirement | Planned contract and browser checks |
| --- | --- |
| R1 browser flow | Exercise creation, acceptance against the selected terms digest, cancellation and public agreement reads from the connected frontend. |
| R2 browser flow | Submit exact wei through the connected frontend and refresh escrow state and balances after confirmation. |
| R3 browser flow | Assert known SHA-256 output and compare matching files and changed bytes locally. |
| R4 | Exercise approval, review timeout and withdrawal. Assert the recipient, exactly-once settlement, prevention of double withdrawals, preservation of a claim after a failed transfer and reentrancy protection. |
| R5 | Exercise each dispute award, missed delivery, timeout split and odd wei amounts. Check unauthorized actions and terminal-state rejection. |

For each later timed transition, test immediately before, exactly at and after the deadline with controlled local chain time. Check that an unrelated account can trigger each eligible timeout without earning a reward or choosing recipients. Check that the provider receives any odd wei on a dispute timeout. Reconcile per-agreement deposits, locked funds, claims and withdrawals after every mutation, including split withdrawals in both orders and failed transfers. Check that the contract balance covers all locked and claimable wei across agreements, and that forced ETH increases only surplus during settlement and withdrawal.

For the end-to-end attempt, cover missing MetaMask, connect and rejection, a wrong chain, a missing deployment, account and network changes, transaction success and failure, and balance and role-based UI refresh. Collect a screenshot of an actual Accord deployment and redact any exposed credentials before saving evidence.

Phase 5.0 used a disposable tooling probe. The Phase 5.1 and 5.2 deployment records identify the actual contract, transaction, receipt and verified runtime bytecode for each phase. The assignment screenshot remains pending. [Phase 5.1 evidence](evidence/phase-5.1-deployment.json) · [Phase 5.2 evidence](evidence/phase-5.2-deployment.json)
