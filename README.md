# Accord

**Programmable business agreements.**

*Accord: A Decentralized Platform for Business Agreements and Automated Escrow Payments* is an individual HSLU Blockchain Technology project (BCHAIN.H2601). The planned Ethereum DApp holds escrow for independent business agreements and supports deliverable verification, payment release and dispute handling.

Phase 5.2 provides agreement management, exact-wei funding and deliverable digest registration on local Ganache. Escrow remains locked in this intermediate build. The frontend is a minimal React and TypeScript page. [Project status](docs/project-status.md)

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

Use a local test wallet and test ETH only. Ganache gives disposable accounts to the running session and prints their credentials. Keep these out of Git, logs and screenshots. Stop Ganache with Ctrl+C to discard the in-memory chain. Keep it running while testing, deploying or connecting MetaMask to a deployment in a later phase.

From the repository root in another terminal:

| Command | Purpose |
| --- | --- |
| `npm run compile` | Compile with the pinned Solidity compiler. |
| `npm test` | Run Truffle tests against the development network. |
| `npm run deploy` | Run Truffle migrations against the development network. Keep Ganache running. |
| `npm run dev` | Serve the Vite scaffold. Open the local URL printed by Vite. |
| `npm run build` | Build the frontend to `frontend/dist/`. |
| `npm run lint` | Lint the frontend source. |
| `npm run typecheck` | Check frontend types without emitting files. |

On the verified Apple Silicon setup, Ganache uses its bundled JavaScript fallback because the native µWS binary is unavailable for the Node ABI. Truffle and Ganache are retained for course compatibility and are intended for local use. [Contract interface](docs/architecture.md#phase-52-funding-and-deliverable-registration) · [Test coverage](docs/testing-plan.md) · [Intermediate deployment evidence](docs/evidence/phase-5.2-deployment.json)

## Repository guide

- [AGENTS.md](AGENTS.md) records persistent development instructions.
- `contracts/`, `migrations/` and `test/` are the Truffle entry points. `scripts/` is reserved for project scripts.
- `frontend/` is the Vite workspace. Its starter page and stylesheet live under `src/`.
- Start with the [assignment requirements](docs/assignment-requirements.md), [product requirements](docs/requirements.md), [business rules](docs/business-rules.md) and [architecture](docs/architecture.md). The [UI design](docs/ui-design.md), [testing plan](docs/testing-plan.md) and [decisions](docs/decisions.md) capture planned implementation details.
- The [reference register](docs/references.md), [challenges](docs/challenges.md), [future extensions](docs/future-extensions.md) and [evidence directory](docs/evidence/) support the design document and eventual demonstration.
