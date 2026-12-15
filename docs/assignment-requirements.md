# BCHAIN.H2601 assignment requirements

The rubric below follows the supplied *DApp Design Template 2026*, pp. 1–8. It lists available points. Assessment is pending.

## Deliverables

- Complete the design document with the motivation, core features, user roles and flows, UI mockups, technical stack, smart contract and deployment design, frontend implementation description, tests, security, business and legal rationale, challenges, future extensions and references or inspirations.
- Deliver working smart contract(s) and at least three unit tests in Remix or JavaScript using Truffle and Ganache.
- Provide local deployment evidence. The cover accepts a screenshot as evidence, and the Network section requests one showing the deployed project contract.
- Present the project and demonstrate the smart contract.
- The bonus requires a working frontend that connects through MetaMask and interacts with a contract deployed on Ganache. The standard Front-End criterion requires the implementation description. Accord implements the frontend with a simulated data source. The live bonus demonstration remains pending.

| Criterion | Available points |
| --- | ---: |
| Overview | 0.50 |
| UI/UX Design | 1.00 |
| Technical Stack | 0.25 |
| Smart Contracts | 1.00 |
| Network | 0.25 |
| Front-End | 1.00 |
| Testing, Evaluation and Security | 1.00 |
| Business and Legal / Use Case Rationale | 0.50 |
| Presentation and Smart Contract Demo | 0.50 |
| **Regular total** | **6.00** |
| End-to-End DApp Demo bonus | **1.00** |

## Evidence by rubric criterion

| Criterion | Evidence and remaining work |
| --- | --- |
| Overview | The product requirements record the rationale, scope and roles. [Product requirements](requirements.md) |
| UI/UX Design | Role flows and [application captures](ui-design.md#application-screens) show the approved design in React. [Browser checks](testing-plan.md#frontend-application) cover simulated interactions. [UI design](ui-design.md) |
| Technical Stack | The pinned compiler, toolchain and Shanghai target were verified. [Project status](project-status.md) |
| Smart Contracts | R1, R2, on-chain R3, R4 and R5 are verified. Six settlement routes cover approvals, refunds, arbiter awards and timeout outcomes. [Contract and ABI](architecture.md) |
| Network | A successful Ganache receipt, matching runtime and 39 verified transaction steps document the complete lifecycle. [Deployment screenshot](evidence/ganache-deployment.png) · [Deployment record](evidence/contract-verification.json) |
| Front-End | The [implementation and control mapping](architecture.md#front-end) describe application startup, simulation, transaction results and the planned MetaMask and Ganache connection. [UI design](ui-design.md) |
| Testing, Evaluation and Security | 95 contract tests and nine frontend tests pass. Static analysis, exact deadline checks, financial conservation and withdrawal rollback tests cover the implemented contract. [Testing plan](testing-plan.md) · [Security review](evidence/contract-security-assessment.md) |
| Business and Legal / Use Case Rationale | The documents record the use case and current arbitration and fallback limits. [Product requirements](requirements.md#business-and-legal-rationale) · [Challenges](challenges.md) · [Extensions](future-extensions.md) · [References](references.md) |
| Presentation and Smart Contract Demo | The local verification exercises all six routes from creation to withdrawal. Demonstrate creation, acceptance, funding and submission, then compare approval with the expired dispute and its two withdrawals. Show the final ledger. Presentation and live demo remain pending. [Verification transactions](evidence/contract-verification.json) |
| End-to-End DApp Demo bonus | The MetaMask/Ganache frontend demonstration remains pending. [Testing plan](testing-plan.md#planned-follow-up) |

The cover and Testing Plan confirm the three-test minimum (pp. 1 and 7). Network requests a local deployment screenshot (p. 5). Front-End requires an implementation description even when the frontend is still planned (p. 5). The MetaMask and Ganache demonstration is a separate bonus (p. 1). Security Considerations asks for at least one concern and how it would be addressed (p. 8).

The supplied PDF was checked again on 2026-12-15. The supplied UI/UX Design and Front-End sections on pp. 2 to 6 informed the mockups and [control mapping](architecture.md#front-end). Final document assembly remains pending. Business sustainability and jurisdiction-specific legal analysis remain open. No grade or demonstration result is inferred from automated checks.
