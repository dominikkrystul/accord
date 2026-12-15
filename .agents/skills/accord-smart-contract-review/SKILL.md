---
name: accord-smart-contract-review
description: Review Accord escrow designs, Solidity changes, and contract tests against approved lifecycle, authorization, deadline, and wei accounting rules. Use for Accord contract design reviews, implementation reviews, or test coverage assessments.
---

Keep token use minimal and below 272K input tokens. Follow AGENTS.md and the approved phase. Use one focused source pass and one verification pass. Skip recursive scans, historical material and unrelated files.

## Phase 1 · Establish the baseline

From the repo root, read `docs/project-status.md`, `docs/requirements.md`, `docs/business-rules.md`, `docs/architecture.md`, `docs/decisions.md` and `docs/testing-plan.md`. Limit implementation evidence to the relevant contract, tests and configuration. Flag conflicting sources and open decisions for approval, especially cancellation and timeout caller policies.

## Phase 2 · Review the requested artifact

- Trace each entry point to R1–R5, the permitted source and destination states, agreement existence, caller role and deadline. Include nonexistent IDs and terminal states. Check distinct non-zero participants, immutable creation terms, and deadline initialization and boundaries exactly as specified in the business rules.
- Trace every wei from deposit through withdrawal. Check exact one-time funding, isolated agreement and recipient balances, refund and dispute allocations, and the provider's odd wei on dispute timeout. Settlement credits claims once. Withdrawal consumes only the caller's claim, updates accounting before the external call using Checks-Effects-Interactions and reentrancy protection, and preserves the claim if the transfer fails.
- For every funded agreement after each mutation, require deposited wei = locked wei + sum of claimable wei + withdrawn wei. Across the contract, compare the ETH balance with total outstanding liabilities, the sum of locked and claimable wei. Check that unexpected ETH is neither counted as agreement funding nor used to mask broken agreement accounting. Flag unspecified surplus handling as a design question.
- Map each requirement and branch to positive and negative tests. Include nonexistent IDs, wrong roles and states, invalid participants, wrong funding values, repeated actions, just before/at/after each deadline, interleaved agreements, split withdrawals in both orders, rejecting recipients, reentrancy resistance and unexpected ETH. Use local tests and test ETH within the approved scope.
- Use `develop-secure-contracts` for OpenZeppelin component fit, `entry-point-analyzer` for caller and entry-point inventories, `secure-workflow-guide` for applicable security checks and `property-based-testing` for invariant coverage.

## Phase 3 · Verify and report

Cross-check each finding once against the source and relevant test evidence. Give severity, affected code or design section, violated requirement, rationale, recommended mitigation and relevant tests or gaps. Distinguish confirmed findings, open decisions and checks awaiting implementation. Describe the work as an AI-assisted review and avoid any claim of an independent professional security audit.
