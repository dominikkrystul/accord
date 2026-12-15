# Reference register

## Course references

The template was supplied and read. The other entries were identified in the project brief. Add their original URLs and access dates after reading the course materials.

| Title                                       | URL             | Access date | Relevance and actual influence                                       |
| ------------------------------------------- | --------------- | ----------- | -------------------------------------------------------------------- |
| HSLU BCHAIN.H2601 DApp Design Template 2026 | Supplied PDF, pp. 1–8 | 2026-12-15 | Verified the rubric, test minimum, local deployment screenshot, security discussion, Front-End description and separate MetaMask bonus. |
| HSLU Blockchain 4                           | Course material | Pending     | Solidity, Remix and unit testing. Influence pending review.          |
| HSLU Blockchain 5                           | Course material | Pending     | Ganache, Truffle, MetaMask and Web3.js. Influence pending review.    |
| HSLU Applied Crypto                         | Course material | Pending     | Hash-based binding commitments. Influence pending review.            |
| HSLU Week 9                                 | Course material | Pending     | IPFS and content addressing. Influence pending review.               |
| HSLU Week 11                                | Course material | Pending     | Game theory and economics. Influence pending review.                 |

## Candidate inspirations

| Title          | URL                               | Access date | Relevance and actual influence                   |
| -------------- | --------------------------------- | ----------- | ------------------------------------------------ |
| Trustless Work | <https://docs.trustlesswork.com/> | Pending     | Escrow patterns. Candidate only.                 |
| Kleros         | <https://kleros.io/>              | Pending     | Dispute resolution. Candidate only.              |
| OpenTimestamps | <https://opentimestamps.org/>     | Pending     | Content hashes and timestamping. Candidate only. |

## Technical documentation

| Title                          | URL                                                                    | Access date | Relevance and actual influence                                  |
| ------------------------------ | ---------------------------------------------------------------------- | ----------- | --------------------------------------------------------------- |
| Solidity 0.8.30 Types and Control Structures | [Types](https://docs.soliditylang.org/en/v0.8.30/types.html) · [Control Structures](https://docs.soliditylang.org/en/v0.8.30/control-structures.html) | 2026-12-15 | Mapping defaults and enum zero values informed explicit existence checks. Custom errors support exact revert assertions. |
| Ganache 7.9.2 JSON-RPC implementation | [Ethereum API](https://github.com/trufflesuite/ganache/blob/v7.9.2/packages/ethereum/ethereum/src/api.ts) · [Block production](https://github.com/trufflesuite/ganache/blob/v7.9.2/packages/ethereum/ethereum/src/blockchain.ts) | 2026-12-15 | `evm_setTime` and `evm_mine` support deterministic deadline tests. |
| OpenZeppelin Contracts 5.5.0 | [Component tree](https://github.com/OpenZeppelin/openzeppelin-contracts/tree/v5.5.0/contracts) · [AccessControl](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.5.0/contracts/access/AccessControl.sol) | 2026-12-15 | Component fit review. Global or separately administered roles do not fit Accord's immutable per-agreement participants. |
| Slither 0.11.5 | [Release](https://github.com/crytic/slither/releases/tag/0.11.5) · [Agreement review](evidence/agreement-management-security-review.md) · [Escrow review](evidence/escrow-security-review.md) · [Settlement review](evidence/settlement-security-review.md) · [Dispute review](evidence/dispute-resolution-security-review.md) | 2026-12-15 | Scanned the Truffle builds and compared all deadline, custody and dependency findings. |
| Archived Truffle documentation | <https://archive.trufflesuite.com/>                                    | Pending     | Toolchain configuration and commands. Influence pending review. |
| Solidity 0.8.30 Security Considerations | [Sending and Receiving Ether](https://docs.soliditylang.org/en/v0.8.30/security-considerations.html#sending-and-receiving-ether) | 2026-12-15 | Informed separation of obligations from the raw contract balance and the test for forced ETH. |
| EIP-6780 · SELFDESTRUCT only in same transaction | [Specification](https://eips.ethereum.org/EIPS/eip-6780) | 2026-12-15 | Reviewed for the test fixture that transfers test ETH from its constructor, including the distinction between changing the balance and deleting a contract after Cancun. Actual tests run on Shanghai. |
| OpenZeppelin Contracts 5.5.0 ReentrancyGuard | [Guard source](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.5.0/contracts/utils/ReentrancyGuard.sol) · [MIT license](openzeppelin-contracts-license.md) | 2026-12-15 | The storage-based guard provides `nonReentrant` on Shanghai. The source and registry metadata were checked against the exact installed package. |
| Solidity 0.8.30 known compiler bugs | [Bug register](https://github.com/ethereum/solidity/blob/v0.8.30/docs/bugs.json) | 2026-12-15 | Verified that the compiler fixed all three issues Slither associated with the dependency's broader version constraints. |
| Ethereum smart contracts | [Ethereum developer documentation](https://ethereum.org/en/developers/docs/smart-contracts/) | 2026-12-15 | Informed the comparison of on-chain state, transactions and native ETH custody with an operator-run database and payment service. |
| Truffle 5.11.5 and Ganache 7.9.2 | [Truffle source](https://github.com/trufflesuite/truffle/blob/v5.11.5/README.md) · [Ganache source](https://github.com/trufflesuite/ganache/blob/v7.9.2/packages/ganache/README.md) · [Truffle Suite sunset notice](https://github.com/trufflesuite/truffle/blob/develop/README.md) | 2026-12-15 | Verified compile, migration and JavaScript test roles, the local JSON-RPC simulator, and the legacy maintenance status. |
| Hardhat and Foundry | [Hardhat documentation](https://hardhat.org/docs/getting-started) · [Foundry tools](https://github.com/foundry-rs/foundry#foundry) | 2026-12-15 | Compared retained Truffle and Ganache with Hardhat development workflows and Forge/Anvil for future tooling migration. |
| EIP-1153 and OpenZeppelin's transient guard | [EIP-1153](https://eips.ethereum.org/EIPS/eip-1153) · [ReentrancyGuardTransient 5.5.0](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.5.0/contracts/utils/ReentrancyGuardTransient.sol) | 2026-12-15 | Verified the transient-storage requirement that rules out the variant on Shanghai. |

## Frontend documentation

| Title | Source | Access date | Relevance and actual influence |
| --- | --- | --- | --- |
| React 19.2.4 | [Release source README](https://github.com/facebook/react/blob/v19.2.4/README.md) | 2026-12-15 | Component and declarative rendering model for planned role views and local wallet state. |
| TypeScript 5.9.3 | [Release source README](https://github.com/microsoft/TypeScript/blob/v5.9.3/README.md) | 2026-12-15 | Static types for agreement and wallet state, with runtime validation still required at the ABI boundary. |
| Vite 7.3.8 | [Release guide](https://github.com/vitejs/vite/blob/v7.3.8/docs/guide/index.md) | 2026-12-15 | Development server, build behavior and compatible Node.js minimum for the existing scaffold. |
| Web3.js 4.16.0 | [Release package README](https://github.com/ChainSafe/web3.js/blob/v4.16.0/packages/web3/README.md) | 2026-12-15 | Contract and JSON-RPC abstractions for the planned typed browser adapter. |
| MetaMask Ethereum provider API | [Wallet provider reference](https://docs.metamask.io/wallet/reference/provider-api/) | 2026-12-15 | EIP-1193 provider and account or chain events for planned wallet integration. |
| Web Crypto `SubtleCrypto.digest` | [MDN API reference](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest) | 2026-12-15 | Verified SHA-256 and secure-context support for the planned local digest comparison. |

The two local Accord skills and the four applied external workflows are listed with their sources in the [skill register](skills.md).

## Security and runtime sources

| Source | Access date | Use |
| --- | --- | --- |
| [EIP-170, Contract code size limit](https://eips.ethereum.org/EIPS/eip-170) | 2026-12-15 | Compared deployed runtime with the 0x6000 byte maximum. |
| [Solidity compiler bug register, development branch](https://raw.githubusercontent.com/ethereum/solidity/develop/docs/bugs.json) | 2026-12-15 | Checked entries through SOL-2026-10 whose version ranges include 0.8.30 against the compilation settings and source patterns. |
| [OpenZeppelin Contracts repository advisories](https://api.github.com/repos/OpenZeppelin/openzeppelin-contracts/security-advisories) | 2026-12-15 | Compared affected components and releases, including GHSA-9rcw-c2f9-2j55, to the two installed imports. |
| npm audit, full [workspace lockfile](../package-lock.json), npm 10.9.8 | 2026-12-15 | Reviewed dependency severity totals, direct package paths and the registry summary of [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Advisory counts can change. |
