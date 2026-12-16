# Accord

**Programmable business agreements.**

*Accord: A Decentralized Platform for Business Agreements and Automated Escrow Payments* is an individual HSLU Blockchain Technology project (BCHAIN.H2601). Its Ethereum contract holds each agreement's payment in escrow, records document digests and enforces the settlement rules.

Accord supports agreement management, exact-wei funding, deliverable registration, client approval, arbiter awards, refunds, permissionless timeouts and recipient withdrawals on local Ganache. The React application reads the deployed contract, sends wallet-authorized transactions through MetaMask and computes SHA-256 over local document files. [Project status](docs/project-status.md)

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

Run the startup command from the repository root.

```sh
npm run start
```

Open [Accord](http://127.0.0.1:5173/) after the terminal prints the URL. The command starts Ganache or verifies the local instance already listening. It reuses Accord when its deployment receipt, block and runtime bytecode match. It compiles if the build artifact is missing, deploys if needed, and synchronizes the frontend configuration.

Press **Ctrl+C** in the startup terminal to stop the frontend and any Ganache instance it started. A reused Ganache keeps running. Run the same command to resume. The ignored `.ganache/` directory holds the chain database, disposable wallet seed, wallet export and deployment records. Keep that directory with this checkout to preserve addresses, balances and agreements. The earlier in-memory chain cannot be recovered from its old deployment configuration.

| Ganache setting | Value |
| --- | --- |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID and network ID | `1337` |
| Currency | Test ETH |
| Ganache hardfork and Solidity target | Shanghai |

If a port is occupied by an incompatible service, startup stops and leaves the existing process running. Stop any previous Accord frontend from its own terminal before starting a second instance on the same address.

For [manual MetaMask acceptance](docs/testing-plan.md#metamask-extension-acceptance), use a disposable browser profile. Add the local network above, then import the first three disposable accounts from the private wallet export printed at startup. Assign them to Client, Provider and Arbiter. Select the Client in MetaMask, click **Connect wallet** in Accord, and follow the demo below. Keep private keys out of Git, terminal output and screenshots.

### Four-minute demonstration

Share the terms with the provider and the deliverable with the client outside Accord. Each party selects its own copy locally. Accord registers only the SHA-256 digest of each file on-chain.

1. As the client, create **Lakeside weekly sales summary** with the provider and arbiter addresses, `0.01` test ETH and a future UTC delivery deadline. Choose the [terms file](docs/evidence/demo-documents/service-terms.txt), review the digest and confirm in MetaMask.
2. Select the provider in MetaMask. Open the agreement, choose the same terms file and accept. Switch to the client and fund the exact amount.
3. Switch to the provider and submit the [sales summary](docs/evidence/demo-documents/sales-summary.txt). As the client, verify it, then select the [modified file](docs/evidence/demo-documents/sales-summary-modified.txt) to show a mismatch.
4. Approve as the client. Show the provider's claim in the ledger, then switch to the provider and withdraw. Open Activity to see confirmed transaction hashes and the final state.

The project author completed this workflow with MetaMask on 16 December 2026. See the [manual acceptance record](docs/evidence/metamask-acceptance.json) for the receipts, document digests and final balances. For timeouts, look up the public agreement by ID and use an unrelated test wallet after the relevant block deadline. The action still requires a transaction. The [browser checks](docs/testing-plan.md#live-browser-verification) cover all six settlement routes and show how to reproduce controlled time advancement.

The [development simulation](http://127.0.0.1:5173/?mode=simulation) remains available through explicit opt-in on the Vite dev server for fixture exploration. It resets on reload and is excluded from the production build.

### Project commands

Run these commands from the repository root. Use an isolated Ganache instance for tests that write to the chain or advance its clock.

| Command | Purpose |
| --- | --- |
| `npm run start` | Start or resume the persistent local application. |
| `npm run ganache` | Start or reuse the persistent chain without serving Vite. |
| `npm run compile` | Compile with the pinned Solidity compiler. |
| `npm test` | Run Truffle tests against the development network. |
| `npm run deploy` | Deploy a fresh instance on local Ganache and export its verified configuration. |
| `npm run dev` | Serve the live application on the Vite development server. |
| `node --test frontend/test/*.test.mjs` | Check the frontend rules, decoder, deployment validation, hashing and receipt handling. Compile first. |
| `npm run build` | Build the frontend to `frontend/dist/`. |
| `npm run lint` | Lint the frontend source. |
| `npm run typecheck` | Check frontend types without emitting files. |

On the verified Apple Silicon setup, Ganache uses its bundled JavaScript fallback because the native µWS binary is unavailable for the Node ABI. Truffle and Ganache are retained for course compatibility and local use. [Contract interface](docs/architecture.md) · [Test coverage](docs/testing-plan.md) · [Complete lifecycle deployment](docs/evidence/complete-lifecycle-deployment.json)

### Reproduce the lifecycle verification

In a separate checkout with its own local storage, start Ganache with `npm run ganache` while the development instance is stopped. Compile and deploy a fresh Accord instance there, then run the verifier. It advances the test chain clock and executes six fictitious agreements with test ETH.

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
- Start with the [assignment requirements](docs/assignment-requirements.md), [product requirements](docs/requirements.md), [business rules](docs/business-rules.md) and [architecture](docs/architecture.md). The [UI design](docs/ui-design.md), [testing plan](docs/testing-plan.md) and [decisions](docs/decisions.md) describe the implementation, verified behavior and remaining acceptance and course work.
- The [reference register](docs/references.md), [challenges](docs/challenges.md), [future extensions](docs/future-extensions.md) and [evidence directory](docs/evidence/) support the design document and eventual demonstration.
