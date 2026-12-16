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
| Vite 7.3.8 | [Release guide](https://github.com/vitejs/vite/blob/v7.3.8/docs/guide/index.md) | 2026-12-15 | Development server, build behavior and compatible Node.js minimum for the frontend workspace. |
| Web3.js 4.16.0 | [Release package README](https://github.com/ChainSafe/web3.js/blob/v4.16.0/packages/web3/README.md) | 2026-12-15 | Contract and JSON-RPC abstractions for the planned typed browser adapter. |
| MetaMask Ethereum provider API | [Wallet provider reference](https://docs.metamask.io/wallet/reference/provider-api/) | 2026-12-15 | EIP-1193 provider and account or chain events for planned wallet integration. |
| Web Crypto `SubtleCrypto.digest` | [MDN API reference](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest) | 2026-12-15 | Verified SHA-256 and secure-context support for the planned local digest comparison. |

The [skill register](skills.md) lists the project workflows, source revisions and provenance limits.

## Security and runtime sources

| Source | Access date | Use |
| --- | --- | --- |
| [EIP-170, Contract code size limit](https://eips.ethereum.org/EIPS/eip-170) | 2026-12-15 | Compared deployed runtime with the 0x6000 byte maximum. |
| [Solidity compiler bug register, development branch](https://raw.githubusercontent.com/ethereum/solidity/develop/docs/bugs.json) | 2026-12-15 | Checked entries through SOL-2026-10 whose version ranges include 0.8.30 against the compilation settings and source patterns. |
| [OpenZeppelin Contracts repository advisories](https://api.github.com/repos/OpenZeppelin/openzeppelin-contracts/security-advisories) | 2026-12-15 | Compared affected components and releases, including GHSA-9rcw-c2f9-2j55, to the two installed imports. |
| npm audit, full [workspace lockfile](../package-lock.json), npm 10.9.8 | 2026-12-15 | Reviewed dependency severity totals, direct package paths and the registry summary of [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Advisory counts can change. |

## Interface references

### React application

The approved [Financial Precision prototype](ui-design.md#approved-prototype) and its desktop and phone captures were the primary references. The following sources were inspected visually in Chromium on 2026-12-15. The implementation uses Accord's own mark and local assets. Product images served only as references.

| Source | Observation and application |
| --- | --- |
| Mercury, [Business Checking & Savings Accounts](https://mercury.com/business-banking), [interactive demo](https://demo.mercury.com) (opened [Dashboard](https://demo.mercury.com/dashboard)) and [Solar Textiles dashboard image](https://www.datocms-assets.com/115132/1756221680-2025-08-13_fem_ecommerce-dashboard_2x1.webp) | The large balance, smaller units and aligned account values distinguish custody from detail. Accord names the scope of both balances and links to the underlying agreements. No historical chart is implied. |
| Mercury, Evan Doyle, [Getting the most out of our updated Transactions page](https://mercury.com/blog/updated-transactions-page) | The article illustrates a filtered transaction view. In Accord a balance link applies the corresponding register filter. |
| Linear, [How we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui), [A calmer interface for a product in motion](https://linear.app/now/behind-the-latest-design-refresh) and [interface image](https://webassets.linear.app/images/ornj730p/production/73b5bcd3d1d73d0b15322d5cbb57c0aae7ff7b5f-2352x1380.png) | Compact rows and low-emphasis navigation preserve space for the subject and status. Accord pairs a small indicator with a written state and keeps technical values behind disclosures. |
| Stripe, [Payments](https://stripe.com/payments) (redirected to the [Swiss German page](https://stripe.com/de-ch/payments)) and [Dashboard search](https://docs.stripe.com/dashboard/search) | The payment example keeps the amount near the decision. The search guide groups results by relevant fields. Accord limits search to agreements and identifies the public ID lookup separately. |
| Mudfish Forums, [How to check refund status on stripe](https://forums.mudfish.net/t/how-to-check-refund-status-on-stripe/67035), seller screenshot in reply 7 | The supplied [direct PNG](https://forums.mudfish.net/uploads/default/original/2X/5/5c8b0e2861f5fe12101d6d49f03dd01cf518b5a1c.png) returned HTTP 404. The embedded screenshot in the thread was visible. Its payment timeline distinguishes initiation, success and refund. Accord distinguishes agreement settlement from later recipient withdrawals. |
| Vercel, [Geist Design System](https://vercel.com/geist/introduction) | The component examples use consistent control proportions, quiet borders and clear grouping. Accord applies these principles with Public Sans and native controls. |

On 2026-12-16, a second visual review in Chromium compared the running Accord screens with the two Linear articles, Mercury's banking page, dashboard demo and Transactions article, Stripe's Payments and Dashboard search pages, and the Geist introduction. Stripe served localized German content. Linear's navigation and Mercury's transaction filters informed the active tab and filter treatments. Stripe's payment examples informed the placement of the amount and outcome in transaction dialogs. The [Geist Input](https://vercel.com/geist/input) examples and the opened [Geist Modal](https://vercel.com/geist/modal) informed field spacing, dialog grouping and focus feedback. All application imagery remains local to Accord.

### Earlier design research

Two supplied images were inspected on 2026-12-15 for the refinement. Their original publication URLs and product versions are unknown. The files served as visual references only.

| Supplied image | Influence on Financial Precision |
| --- | --- |
| Mercury, Solar Textiles account overview, `codex-clipboard-64ab697f-8dd7-4ad4-a5ef-24933a010b1f.png` | The balance is easy to find above the accounts. Accord pairs each amount with a way to inspect its source. A historical trend would require additional data. |
| Linear, Mercury, Vercel and Stripe reference board, `codex-clipboard-3fdf656c-f912-4ecd-a264-21bbfabd511c.png` | Linear’s aligned issue rows informed the agreement list. Vercel’s quiet navigation and dark primary action informed the controls. Stripe’s payment view groups the amount, state and timeline. Accord keeps the decision and recipient balances together and reveals transaction identifiers on demand. |

The following public pages were inspected visually in Chromium on 2026-12-15 for the original proposals. The screenshots in this project show only Accord. The observations describe design choices, without claims about usability or financial guarantees.

| Title and exact source | Observed pattern and influence |
| --- | --- |
| [Mercury business banking](https://mercury.com/) and [Mercury demo dashboard](https://demo.mercury.com/dashboard) | The account list aligns balances separately from labels. The demo distinguishes the primary balance, accounts and task navigation. A separates locked funds, claims and activity. C shows current allocation without constructing a historical trend. |
| [Linear Inbox](https://linear.app/docs/inbox) | The illustrated priority tabs and compact subject rows informed B's filtered queue, task labels and selected item. |
| [Linear Issues](https://linear.app/docs/creating-issues) | The creation dialog groups the subject, contextual properties and commit action. B separates participant entry from the final review. |
| [Stripe Payments, Swiss German edition](https://stripe.com/de-ch/payments) | The illustrated payment form places plan details beside the entry area. A and C keep a separate amount summary and distinguish registration from a later deposit. |
| [PandaDoc agreement management](https://www.pandadoc.com/) | The new-document picker and field panel make the document choice explicit. Accord names the selected terms file and puts its digest in review. File exchange remains external. |
| [IBM Carbon, Data table guidelines](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) | The live example groups a heading, aligned columns and repeated text rows. The register uses a single filter area and consistent row structure. No Carbon components were installed. |

The legacy Linear paths `https://linear.app/docs/issues` and `https://linear.app/docs/issue-view` returned 404. The two working Linear pages above supplied the visual references. The earlier candidate inspirations remain unreviewed. The claim ledger, timeouts, simulated transaction states and empty-state text follow Accord's own [rules](business-rules.md) and [interface contract](architecture.md#frontend-integration-contract).

## Interface assets

Package archives and their license files were inspected on 2026-12-15. Font files are unchanged Latin variable-weight WOFF2 subsets. The outline symbols are assembled locally from Tabler paths. No remote font service, UI kit or new npm dependency is required.

| Source | Use and license |
| --- | --- |
| [Public Sans 5.3.1](https://registry.npmjs.org/@fontsource-variable/public-sans/-/public-sans-5.3.1.tgz) | Current interface, original Ledger and Folio body. [Application OFL 1.1](../frontend/public/public-sans-LICENSE.txt) · [Prototype license](../design/assets/public-sans-LICENSE.txt) |
| [DM Sans 5.3.1](https://registry.npmjs.org/@fontsource-variable/dm-sans/-/dm-sans-5.3.1.tgz) | Historical Workroom. [SIL OFL 1.1](../design/assets/dm-sans-LICENSE.txt) |
| [Source Serif 4 5.3.2](https://registry.npmjs.org/@fontsource-variable/source-serif-4/-/source-serif-4-5.3.2.tgz) | Historical Folio statement headings, date figures and key amounts. [SIL OFL 1.1](../design/assets/source-serif-4-LICENSE.txt) |
| [Tabler Icons 3.34.1](https://registry.npmjs.org/@tabler/icons/-/icons-3.34.1.tgz) | [Application sprite](../frontend/public/icons.svg) and [prototype sprite](../design/assets/icons.svg), Paweł Kuna. [Application MIT notice](../frontend/public/tabler-LICENSE.txt) · [Prototype notice](../design/assets/tabler-LICENSE.txt) |

The [browser dependency assessment](evidence/browser-dependencies.md) used the npm advisory metadata returned on 2026-12-15, the lockfile, the installed validator source and local Vite module output. The browser audit covered the frontend workspace with development dependencies omitted.


### Live wallet and document integration

- MetaMask, [Ethereum provider API](https://docs.metamask.io/wallet/reference/provider-api/). Account and chain events, request handling and listener cleanup.
- Ethereum Improvement Proposals, [EIP-1193](https://eips.ethereum.org/EIPS/eip-1193) and [EIP-6963](https://eips.ethereum.org/EIPS/eip-6963). Provider requests, connection events and wallet discovery.
- Web3.js, [ABI utilities](https://docs.web3js.org/libdocs/ABI). Function signatures, encoded arguments and event decoding.
- W3C, [Web Cryptography API](https://www.w3.org/TR/WebCryptoAPI/). Secure browser context and SHA-256 digest computation.
