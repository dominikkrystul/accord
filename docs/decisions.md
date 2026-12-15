# Technical decisions

## Execution and local toolchain

**Solidity on an Ethereum-compatible network.** The contract needs to enforce the same role, state, deadline and wei-allocation rules for all participants. A database-backed service could provide private records, simpler recovery and no on-chain transaction fees, while its operator would control state and would need a separate way to hold and transfer funds. Accord puts the public state machine and native ETH escrow together in Solidity. Transaction senders, block timestamps and checked integer arithmetic supply the inputs used by those rules. This introduces gas costs, public metadata and transaction-ordering effects. Ganache validates the bytecode locally on one developer-controlled node. It does not establish production decentralization, finality or custody readiness. [Technical sources](references.md#technical-documentation) · [Complete lifecycle verification](evidence/complete-lifecycle-deployment.json)

**Truffle 5.11.5 and Ganache 7.9.2.** Truffle produces ABI and bytecode artifacts, runs the migration and executes the JavaScript contract tests. Ganache supplies disposable test ETH, controllable block timestamps and the Shanghai EVM. The HSLU template accepts this testing combination and specifies Ganache for the separate MetaMask bonus. Consensys sunset both tools, so routine development and long-term support favor alternatives such as Hardhat with a local node and JavaScript or TypeScript tests, or Foundry with Forge and Anvil. Keeping the pinned pair preserves the verified migration, fixtures and course workflow. A future migration would need fresh artifact, receipt, deadline and end-to-end checks. [HSLU requirements](assignment-requirements.md) · [Toolchain sources](references.md#technical-documentation)

**Solidity 0.8.30 and Shanghai.** The workspace resolves the exact local compiler through the lockfile. Both the compiler target and the tested node are Shanghai, so deployed bytecode uses instructions the node supports and compilation does not need a compiler download. The existing Node.js version and npm workspace build the contract and frontend from one locked dependency tree. [Verified environment](project-status.md#verified-environment)

## Roles, cancellation and recovery policy

| Decision | Rationale |
| --- | --- |
| Only the original client can cancel a Created or Accepted agreement, including after its delivery deadline. Funded agreements cannot be unilaterally cancelled. | The client can close an unfunded record. Once funded, settlement follows the agreed escrow rules. |
| Keep all three timeout actions permissionless at or after their applicable deadlines. | Requiring a specific participant or dedicated relayer can leave funds locked when that actor is unavailable. Any account can execute the stored rules. Execution still depends on someone paying gas, and the caller receives no share or reward. |
| The parties arrange the arbiter's consent off-chain before creating an agreement. | The MVP records the chosen arbiter address without requiring a separate on-chain acceptance transaction. |
| Use a deterministic 50/50 split if a dispute expires. The client receives the rounded-down half and the provider receives the remainder. | Waiting indefinitely for an arbiter would block settlement. A default full award would always favor one side. The split conserves every wei and provides a predictable exit, while a party expecting to lose can prefer the fallback and the result can diverge from the merits. |
| Agreement IDs start at 1. Every operation taking an agreement ID explicitly rejects nonexistent IDs. | A Solidity mapping returns default values for an unused key, including enum value zero (Created). |
| The assigned provider must supply the registered terms hash to accept before the delivery deadline. | Acceptance binds to the specific digest and agreement. The deadline cutoff is exclusive. |

The arbiter's two-choice enum fixes both legal recipients and awards the full lock. A configurable recipient or partial award would add trust and rule complexity to a single-payment agreement. The enum's ABI decoder rejects values outside its two decisions. Approval, arbitration and timeout retain the existing `AgreementSettled` signature. Supplemental reason events distinguish arbitration and timeout without changing existing listeners. [Business rules](business-rules.md) · [Interfaces](architecture.md#disputes-refunds-and-timeouts)

## Escrow accounting and deliverable registration

| Decision | Rationale |
| --- | --- |
| Store deposited and locked wei per agreement and claimable and withdrawn wei per agreement and recipient. Keep one aggregate outstanding-liability counter. | A shared pool without per-agreement claims could not identify each entitlement. Recomputing all liabilities by enumeration would grow with agreement count. The fixed deposit supplies a conservation baseline and the counter provides constant-time visibility, with tests checking every successful and reverted accounting change. |
| Fund from verified `msg.value` and treat any balance above outstanding liabilities as unallocated surplus. | The ETH balance alone is an unreliable ledger because ETH can be forced in. Surplus remains outside claims and may be inaccessible. |
| Expose ID-checked financial getters independently of the existing agreement tuple. | Agreement terms and financial reads remain compatible with the existing R1 interface. |
| Register one non-zero deliverable digest per funded agreement. Use the submission block's timestamp plus 48 hours as the review deadline. | The provider's submission freezes the registered digest and gives both parties the full review period. |

## Pull payments and withdrawal protection

**Pull payments.** A direct settlement transfer would combine recording the outcome with calling the recipient. A contract recipient that reverts could then block settlement or the other participant's share. Each settlement entry point checks the required source state and time, then the private helper uses the original participants and full recorded lock to allocate claims in one state change. Each recipient withdraws independently and pays for an extra transaction. A permanently rejecting beneficiary can still leave its own claim inaccessible. [Accounting design](architecture.md#wei-accounting) · [Dispute and withdrawal verification](testing-plan.md#disputes-refunds-and-timeouts)

**Checks-Effects-Interactions and OpenZeppelin Contracts 5.5.0.** A low-level ETH call gives a receiver's code a chance to call Accord again. The withdrawal clears the claim, increases withdrawn wei and reduces total liabilities before the external call. A failed call reverts the transaction. Checks-Effects-Interactions alone protects the cleared claim but would still allow a receiver with a valid claim on a different agreement to withdraw during the callback. An in-house mutex could block that path, with additional review of slot initialization, release on return and error behavior. The pinned MIT-licensed storage-based `ReentrancyGuard` provides an established `nonReentrant` mutex across agreement IDs on Solidity 0.8.30 and Shanghai. The transient variant uses EIP-1153, which requires Cancun and is incompatible with the chosen target. OpenZeppelin supplies the guard. Accord implements the roles, lifecycle, amounts and ledger. The guard is not a substitute for those checks and guarded entry points cannot call one another. OpenZeppelin marks its storage guard for removal in v6, so a dependency or EVM migration needs compiler, gas and callback regression checks. [OpenZeppelin license](openzeppelin-contracts-license.md) · [Guard and EIP sources](references.md#technical-documentation) · [Withdrawal tests](../test/settlement.test.js)

## Document digests and browser stack

**SHA-256.** Publishing file bytes on-chain would expose their contents and consume blockchain storage. A server could hold files and compare them but would introduce an operator and availability dependency. The selected design hashes local files with SHA-256 through the browser's Web Crypto API and stores a 32-byte digest. Ethereum-native Keccak-256 is another digest option, but the contract does no hashing and the selected browser API supplies SHA-256 directly. Matching bytes can reproduce the digest. This tells users nothing about quality, authorship, fairness, availability or confidentiality of predictable content. Browser hashing remains planned. [Document integrity](architecture.md#document-integrity) · [Web Crypto source](references.md#technical-documentation)

| Technology | Selection and trade-off |
| --- | --- |
| React 19.2.4 | Reusable components and state updates fit the planned role-based views, pending transactions and account changes. Plain DOM code would suffice for a static page. Framework code adds a dependency and rendering layer. |
| TypeScript 5.9.3 | Static types help with differing agreement states, event payloads and wallet responses. Plain JavaScript is sufficient for the Truffle tests. TypeScript does not validate external RPC data at runtime. |
| Vite 7.3.8 | Its development server and production build support the small JSX/TypeScript scaffold without a custom build pipeline. The pinned Node 22 version meets Vite's requirements. A hand-built pipeline would give more control with additional maintenance. |
| Web3.js 4.16.0 | The planned browser adapter gets ABI encoding and typed contract calls without constructing raw JSON-RPC by hand. It is pinned separately from the Web3.js bundled with Truffle. The local RPC probe verified the installed frontend package and exact wei conversion. The browser has no contract integration yet. |
| MetaMask | An injected provider allows users to approve wallet access and sign locally. Application-managed keys would shift custody and credential security to Accord. Wallet availability, selected account and chain still need explicit UI handling, and live integration is pending. |

[Versioned frontend sources](references.md#frontend-documentation) · [UI design](ui-design.md) · [Verified environment](project-status.md#verified-environment)
