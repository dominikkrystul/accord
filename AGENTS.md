# Accord project instructions

- Start with [project status](docs/project-status.md). Read the relevant requirements, business rules, architecture, testing plan and decisions before editing. Follow the approved scope and current phase. Advance phases only with explicit approval.
- Keep changes correct, secure, simple and maintainable. Preserve working behavior and avoid unrequested features, dependencies, abstractions and comments. Write code, comments and project documentation in English.
- Enforce role-based access and valid state transitions in the contract. Use integer wei for blockchain amounts. Use local test networks and test ETH exclusively.
- Keep keys, seed phrases, credentials and sensitive configuration out of Git.
- Run relevant tests, linting, type checking and builds after changes. Report actual results, limitations and unresolved issues. Never fabricate tests, deployments, citations or implementation claims.
- Maintain traceability from requirements to implementation and tests. Update documentation when decisions change. Keep references, challenges and future extensions current, and mark proposals and implemented behavior explicitly.
- Commit, push or merge only when explicitly requested.

## Agent skills

- `accord-smart-contract-review` for reviewing Accord designs, Solidity changes and tests against the approved roles, lifecycle and escrow accounting rules.
- `accord-academic-documentation` for maintaining HSLU rubric coverage, references and verified evidence throughout development.
- `design-taste-frontend` for the public landing page or visual redesigns.
- `vercel-react-best-practices` for React performance and bundle reviews in the Vite frontend.
- `web-design-guidelines` for accessibility and interaction reviews using the bundled guidelines.
- `develop-secure-contracts` when evaluating OpenZeppelin components for approved Solidity work.
- `secure-workflow-guide` for planning contract security reviews and applying relevant checks.
- `entry-point-analyzer` for mapping state-changing Solidity entry points to caller roles.
- `property-based-testing` for designing invariants for transitions, roles and wei accounting.
- `playwright` for browser smoke checks and approved local user flows.

See [skill sources, dependencies and verification](docs/skills.md). Follow the approved phase and use only local test networks and test ETH when a skill touches the chain.
