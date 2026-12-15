# BCHAIN.H2601 assignment requirements

The supplied *DApp Design Template 2026*, pp. 1–8, was checked directly during Phase 5.2. The rubric below lists available points. Assessment is pending.

## Deliverables

- Complete the design document with the motivation, core features, user roles and flows, UI mockups, technical stack, smart contract and deployment design, frontend implementation description, tests, security, business and legal rationale, challenges, future extensions and references or inspirations.
- Deliver working smart contract(s) and at least three unit tests in Remix or JavaScript using Truffle and Ganache.
- Provide local deployment evidence. The cover accepts a screenshot as evidence, and the Network section requests one showing the deployed project contract.
- Present the project and demonstrate the smart contract.
- The bonus requires a working frontend that connects through MetaMask and interacts with a contract deployed on Ganache. The standard Front-End criterion requires the implementation description. Phase 5.0 provides a buildable scaffold and planning documentation.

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

## Phase 5.2 evidence

| Criterion | Evidence and remaining work |
| --- | --- |
| Overview | The product requirements record the rationale, scope and roles. [Product requirements](requirements.md) |
| UI/UX Design | Role flows are documented. Mockups and interaction evidence remain pending. [UI design](ui-design.md) |
| Technical Stack | The pinned compiler, toolchain and Shanghai target were verified. [Project status](project-status.md) |
| Smart Contracts | R1 agreement management, R2 funding and R3 digest registration are verified on-chain. R4–R5 remain planned. [Contract and ABI](architecture.md#phase-52-funding-and-deliverable-registration) |
| Network | Ganache receipt, bytecode checks and four transaction receipts verify the intermediate project deployment and create-to-submit workflow. The screenshot requested in the Network section remains pending. [Deployment record](evidence/phase-5.2-deployment.json) |
| Front-End | The scaffold builds. Wallet and contract integration remain pending. [UI design](ui-design.md) |
| Testing, Evaluation and Security | 47 contract tests pass, exceeding the minimum of three. The review addresses the actual custody limits and deadline behavior. [Testing plan](testing-plan.md) · [Security review](evidence/phase-5.2-review.md) |
| Business and Legal / Use Case Rationale | The documents record the use case and current arbitration and fallback limits. [Product requirements](requirements.md#business-and-legal-rationale) · [Challenges](challenges.md) |
| Presentation and Smart Contract Demo | The presentation and demonstration remain pending. [Project status](project-status.md) |
| End-to-End DApp Demo bonus | The MetaMask/Ganache frontend demonstration remains pending. [Testing plan](testing-plan.md#planned-follow-up) |

The cover and Testing Plan confirm the three-test minimum (pp. 1 and 7). Network requests a local deployment screenshot (p. 5). Front-End requires an implementation description even when the frontend is still planned (p. 5). The MetaMask and Ganache demonstration is a separate bonus (p. 1). Security Considerations asks for at least one concern and how it would be addressed (p. 8).
