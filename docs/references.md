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
| Slither 0.11.5 | [Release](https://github.com/crytic/slither/releases/tag/0.11.5) · [Agreement management review](evidence/agreement-management-security-review.md) · [Escrow review](evidence/escrow-security-review.md) · [Settlement review](evidence/settlement-security-review.md) | 2026-12-15 | Scanned the compiled Truffle artifacts, inventoried state writes and compared custody, withdrawal and timestamp findings. |
| MetaMask documentation         | <https://docs.metamask.io/>                                            | Pending     | Wallet provider and signing. Influence pending review.          |
| MDN SubtleCrypto.digest        | <https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest> | Pending     | Browser SHA-256 and secure contexts. Influence pending review.  |
| Archived Truffle documentation | <https://archive.trufflesuite.com/>                                    | Pending     | Toolchain configuration and commands. Influence pending review. |
| Solidity 0.8.30 Security Considerations | [Sending and Receiving Ether](https://docs.soliditylang.org/en/v0.8.30/security-considerations.html#sending-and-receiving-ether) | 2026-12-15 | Informed separation of obligations from the raw contract balance and the test for forced ETH. |
| EIP-6780 · SELFDESTRUCT only in same transaction | [Specification](https://eips.ethereum.org/EIPS/eip-6780) | 2026-12-15 | Reviewed for the test fixture that transfers test ETH from its constructor, including the distinction between changing the balance and deleting a contract after Cancun. Actual tests run on Shanghai. |
| OpenZeppelin Contracts 5.5.0 ReentrancyGuard | [Guard source](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.5.0/contracts/utils/ReentrancyGuard.sol) · [MIT license](openzeppelin-contracts-license.md) | 2026-12-15 | The storage-based guard provides `nonReentrant` on Shanghai. The source and registry metadata were checked against the exact installed package. |
| Solidity 0.8.30 known compiler bugs | [Bug register](https://github.com/ethereum/solidity/blob/v0.8.30/docs/bugs.json) | 2026-12-15 | Verified that the compiler fixed all three issues Slither associated with the dependency's broader version constraints. |

The two local Accord skills and the four applied external workflows are listed with their sources in the [skill register](skills.md).
