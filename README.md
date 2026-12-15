# Accord

**Programmable business agreements.**

*Accord: A Decentralized Platform for Business Agreements and Automated Escrow Payments* is an individual HSLU Blockchain Technology project (BCHAIN.H2601). Its Ethereum contract holds each agreement's payment in escrow, records document digests and enforces the settlement rules.

Accord supports agreement management, exact-wei funding, deliverable registration, client approval, arbiter awards, refunds, permissionless timeouts and recipient withdrawals on local Ganache. The React application implements these interactions with a local simulation. MetaMask, live reads, signing and file hashing remain pending. [Project status](docs/project-status.md)

## Setup

Use Node.js **22.23.2** and npm **10.9.8**. The same runtime serves both Truffle and Vite. With [nvm](https://github.com/nvm-sh/nvm) installed, run these commands from the repository root.

```sh
nvm install
nvm use
node --version
npm --version
npm ci
```

`npm ci` installs the root tooling and the frontend workspace from one lockfile. No global Truffle, Ganache or Solidity install is needed.

## Development

### Run the application

Run `npm run dev` at the repository root and open the URL printed by Vite, usually [localhost:5173](http://localhost:5173/). No chain or wallet is required. **Simulation** identifies fictional accounts, agreements and test ETH. The browser keeps changes in memory until reload. Use fictional inputs only. A built application starts with live access unavailable. Choose **Open simulation** to opt in.

- Inspect #126 as the client, #125 as the provider or #124 as the arbiter. Follow **Review withdrawal** for #123.
- In **Agreements**, look up public ID 116, 115 or 114 for the three permissionless timeouts. The wallet control switches accounts and connection states. **Advance 24 hours** moves the sample clock without settling anything.
- In **New agreement**, use **Fill sample**, review the details and select a simulation outcome. A confirmed creation adds the assigned addresses to the account selector. Switch accounts to continue the agreement.
- **Verify document** compares example values or a supplied test digest. A selected local file contributes its name and size only. [Application screens](docs/ui-design.md#application-screens) · [Frontend checks](docs/testing-plan.md#frontend-application)

### Run the contract tests

Start the local blockchain in one terminal.

```sh
npm run ganache
```

| Ganache setting | Value |
| --- | --- |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `1337` |
| Truffle network ID | `1337` |
| Currency | Test ETH |
| Hardfork / Solidity EVM target | Shanghai |

Use a local test wallet and test ETH only. Ganache prints disposable account credentials. Keep these out of Git, logs and screenshots. Keep Ganache running while testing or using a local deployment. Stop it with Ctrl+C to discard the in-memory chain.

### Project commands

Run these commands from the repository root. Only the Truffle tests and deployment require a running Ganache instance.

| Command | Purpose |
| --- | --- |
| `npm run compile` | Compile with the pinned Solidity compiler. |
| `npm test` | Run Truffle tests against the development network. |
| `npm run deploy` | Run Truffle migrations against the development network. Keep Ganache running. |
| `npm run dev` | Serve the application in simulation mode. |
| `node --test frontend/test/agreements.test.mjs` | Check the frontend rules and simulated ledger without Ganache. |
| `npm run build` | Build the frontend to `frontend/dist/`. |
| `npm run lint` | Lint the frontend source. |
| `npm run typecheck` | Check frontend types without emitting files. |

On the verified Apple Silicon setup, Ganache uses its bundled JavaScript fallback because the native µWS binary is unavailable for the Node ABI. Truffle and Ganache are retained for course compatibility and local use. [Contract interface](docs/architecture.md) · [Test coverage](docs/testing-plan.md) · [Complete lifecycle deployment](docs/evidence/complete-lifecycle-deployment.json)

### Reproduce the lifecycle verification

Start a disposable local Ganache instance with `npm run ganache`. From the repository root, compile and deploy a fresh Accord instance, then run the verifier. It advances the local chain clock and executes six fictitious agreements with test ETH.

```sh
npm run compile
npm run deploy
npx --no-install truffle exec scripts/verify-lifecycle.js --network development
```

The verifier writes receipt gas, bytecode checks and step ledgers to `build/contract-verification.json`. Each run needs a newly deployed empty instance. The [reviewed run](docs/evidence/contract-verification.json), [deployment screenshot](docs/evidence/ganache-deployment.png) and [security assessment](docs/evidence/contract-security-assessment.md) are preserved separately.

## Repository guide

- [AGENTS.md](AGENTS.md) records persistent development instructions.
- `contracts/`, `migrations/` and `test/` are the Truffle entry points. `scripts/` is reserved for project scripts.
- [Financial Precision](docs/ui-design.md#before-and-after) is the approved foundation. The [isolated prototype](design/README.md) is retained as design evidence.
- [Frontend source](frontend/src/) contains the application, contract types, development adapter and styles. [Frontend architecture](docs/architecture.md#front-end)
- Start with the [assignment requirements](docs/assignment-requirements.md), [product requirements](docs/requirements.md), [business rules](docs/business-rules.md) and [architecture](docs/architecture.md). The [UI design](docs/ui-design.md), [testing plan](docs/testing-plan.md) and [decisions](docs/decisions.md) describe the implementation, verified behavior and remaining integration work.
- The [reference register](docs/references.md), [challenges](docs/challenges.md), [future extensions](docs/future-extensions.md) and [evidence directory](docs/evidence/) support the design document and eventual demonstration.
