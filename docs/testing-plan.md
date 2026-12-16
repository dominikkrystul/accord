# Testing plan

Run JavaScript contract tests through Truffle on local Ganache. The HSLU design template requires at least three contract unit tests. The project author completed manual MetaMask acceptance on 16 December 2026. See [assignment requirements](assignment-requirements.md) and [project status](project-status.md).

## Agreement management

`npm run test` passed all **24** cases on Ganache 7.9.2. Each test deploys a fresh instance. Fixed fixtures use exact wei values and SHA-256 digests. Deadline cases mine a block at the requested timestamp, confirm its timestamp and call against the mined block. Negative cases assert the exact Solidity error selector or the compiler's empty revert for nonpayable calls. Positive state changes use transactions. [Test source](../test/accord.test.js) · [Contract source](../contracts/Accord.sol)

| Requirement | Contract entry point | Test group and verified behavior |
| --- | --- | --- |
| R1 | `createAgreement` | **Creation (9)**. Sender-derived client, initial state and every stored field, event, empty title, two zero-address cases, all three duplicate pairs, zero wei, zero digest, past and current deadlines, and rejection of ETH even with valid input. |
| R1 | `acceptAgreement` | **Acceptance (6)**. Provider with the correct digest, event, unchanged original fields, wrong roles and digest, success just before expiry, rejection at and after expiry, and repeated acceptance. |
| R1 | `cancelAgreement` | **Cancellation (5)**. Original client can cancel Created and Accepted, including either after expiry. Verifies event, zero contract balance, wrong roles, repeated cancellation, and rejection when attempting to accept a cancelled agreement. |
| R1 | `getAgreement`, `agreementCount`, all ID-based paths and all write paths | **Lookups and invariants (4)**. Missing zero and unused positive IDs, public reads, no state changes from getters even when invoked in transactions, sequential IDs, correct count after cancellation, interleaved and role-isolated records with exact wei including `uint256` max, and rejection of direct ETH or ETH attached to acceptance or cancellation. |

All 24 agreement-management tests still pass in the full suite. [Agreement management review](evidence/agreement-management-security-review.md)

## Escrow funding and deliverable registration

The funding-and-submission build passed **47 tests** on Ganache 7.9.2, including the 24 agreement-management tests and 23 escrow tests. Boundary tests mine and verify blocks at deadline minus one second, at the exact deadline and one second after. The tests assert exact custom-error selectors or empty nonpayable revert data. Rollback cases also verify the failed receipt, replay for the exact error at that block, and inspect the resulting state. [Escrow tests](../test/escrow.test.js)

| Requirement | Contract interface | Coverage |
| --- | --- | --- |
| R2 | `fundAgreement` and `cancelAgreement` | **6 funding tests.** Exact-value funding, status, event, wrong callers and states, zero/under/overpayment, duplicate funding, cancellation after funding, deadline boundaries and unchanged accounting after failed funding transactions. |
| R3 | `submitDeliverable` | **6 submission tests.** Assigned provider, valid digest and event, exact 48-hour timer, immutable terms and escrow, caller and state restrictions, zero digest, duplicate and replacement rejection, deadline boundaries and attached ETH rejection. |
| R1–R3 | ID-based escrow getters, custody and shared accounting | **3 integrity tests and 8 generated cases.** Missing IDs, ordinary ETH rejection, forced ETH surplus, exact wei, per-agreement conservation, aggregate liabilities and isolation across wallet roles. |

The generated cases cross four wei boundary inputs (1, 2, `2^53 − 1`, `2^53 + 1`) with two wallet rotations. Each case creates two agreements with different amounts and shared wallets in different roles. Across all eight cases, the suite verified **16 successful deposits, 8 mined reverts for invalid funding amounts, 8 submissions and 40 accounting checkpoints** on deployed Solidity bytecode. The separate forced-transfer test added 19 wei to the contract balance and checked that it remained outside both ledgers during later funding and submission.

The four-transaction deployment workflow recorded agreement 1 as Submitted with custody of 9,007,199,254,740,993 wei and zero recipient claims or withdrawals. [Escrow deployment](evidence/escrow-deployment.json) · [Escrow security review](evidence/escrow-security-review.md)

## Approval and withdrawals

The approval-and-withdrawal build passed **69 tests** on Ganache 7.9.2, including all 47 agreement-management and escrow cases and 22 settlement cases. All 69 still pass in the complete suite. [Settlement tests](../test/settlement.test.js)

| Requirement | Contract interface | Coverage |
| --- | --- | --- |
| R4 | `approveDeliverable` | **6 cases** cover the role and status gates, exact review cutoff, completion, immutability, settlement event, unchanged liabilities and balance, repeat approval and ETH rejection. |
| R4 | `withdraw` and both settlement entry points | **4 cases** cover gas-adjusted exact payout, one-time claim consumption, missing IDs, calls by recipients without claims, attached ETH rejection, withdrawn wei and retained Completed status. |
| R2, R4 | Withdrawal callback and ledger behavior | **4 cases** cover rejected ETH, rollback, withdrawal by an independent recipient, reentrant calls on the same and another agreement, and forced ETH before approval and before withdrawal. Fixtures compile only within the settlement tests. |
| R1–R4 | Generated lifecycle checks | **8 cases** exercise two independent agreements per case with overlapping wallet roles and varied exact wei amounts. |

The eight generated cases cross four wei inputs (1, 2, `2^53 − 1`, `2^53 + 1`) with two role rotations, with the second agreement using the input plus 3 wei. They cover **16 complete agreement lifecycles**, **120 post-deployment transactions** and **128 accounting checkpoints** on deployed Solidity bytecode. The transaction count includes 96 lifecycle writes, 8 forced transfers and 16 mined duplicate-operation reverts. Each case reconciles the starting state and the state after every transaction. The checks verify conservation, recipient eligibility, isolation, solvency and exclusion of surplus from claims. The generation is deterministic and bounded. Broader fuzzing remains planned.

The deployment verification exercised a separate six-transaction workflow. After approval, liabilities stayed equal to the provider claim. After withdrawal, the provider received the exact payment after accounting for gas, the agreement remained Completed and both liabilities and the contract balance were zero. [Settlement deployment](evidence/settlement-deployment.json) · [Settlement security review](evidence/settlement-security-review.md)

## Disputes, refunds and timeouts

The baseline passed **91 Truffle tests**, including 22 new dispute, timeout and lifecycle tests. The new tests pause Ganache's miner, queue the transaction, mine an explicit timestamp and verify the resulting receipt block. Rejected transactions check receipt status and replay at that block for the exact revert data. Out-of-range enum values use Solidity's empty decoder revert. [Dispute tests](../test/disputes.test.js)

| Requirement | Operation and coverage |
| --- | --- |
| R3–R5 | **4 competing-transition cases.** Dispute opened at the last review second, exact 72-hour deadline and event, digest and ledger preservation, wrong roles and states, attached ETH rejection, duplicate dispute, and approval or timeout rejection afterward. The final eligible delivery second and the competing missed-delivery refund are also checked. |
| R5 | **3 arbiter cases.** Each award and terminal state, the allocation and reason events, no arbiter claim, winner withdrawal, invalid enum values, wrong actors and states, the last dispute second, and rejected repeat resolution or timeout. |
| R4–R5 | **9 timeout and entry-point cases.** Three timeouts reject early use and accept unrelated callers at and after expiry. Competing in-period paths stop at the same boundary. The cases verify claims and withdrawals, even and odd splits, the one-wei deposit, both withdrawal orders, zero claims, absent IDs, wrong states and repeated settlement. |
| R2, R4–R5 | **2 receiver cases.** A rejecting split provider's claim survives the revert while the client can withdraw. A callback during one payout cannot take a live claim on another agreement. Forced ETH before and after settlement stays outside both claims and liabilities. |
| R1–R5 | **4 generated cases.** Each case rotates participant roles across six independent agreements and interleaves the six settlement routes. Inputs include 1, 100, 101 and 9,007,199,254,740,993 wei for the split, with different amounts in the other agreements. |

The generated cases verified **24 settlements, 27 withdrawals, 163 mined transactions after deployment and 167 accounting checkpoints** against actual Accord bytecode. The transaction count includes eight mined duplicate-operation reverts. Every checkpoint reconciles each deposit against the participants' locked, claimable and withdrawn wei, sums outstanding liabilities, and compares them with the actual contract balance. The deterministic cases also verify agreement isolation and unchanged agreement conditions. This is bounded integration coverage. Broader fuzzing and independent review remain planned.

On a separate fresh Ganache chain, the deployment verifier mined **39 successful transactions** across the six routes. It checked the receipt and runtime bytecode, all six allocations and reason events, the balance and ledger at every step, the gas-adjusted value received by each winner, and zero liabilities and contract balance after the last withdrawal in each agreement. [Verification script](../scripts/verify-lifecycle.js) · [Complete lifecycle evidence](evidence/complete-lifecycle-deployment.json) · [Security review](evidence/dispute-resolution-security-review.md)

## Stateful and callback checks

On 2026-12-15 the clean installation passed **95 Truffle tests** (24 agreement, 23 escrow, 22 settlement and 26 dispute and security cases). [Additional tests](../test/disputes.test.js) · [Receiver fixture](../test/fixtures/withdrawal-receivers.sol.fixture) · [Security assessment](evidence/contract-security-assessment.md)

- R1–R5. The nine-state matrix tests ten actions with correct actors and valid arguments. Of 90 combinations, 11 admit the source state, counting both cancellation states and treating the two award choices as one function. The other 79 calls return InvalidStatus. Each state has a ledger checkpoint and a zero-address recipient read. These probes use eth_call.
- R1–R5. Two seeded cases use Park-Miller generation (multiplier 16807, modulus 2147483647) to select roles, amounts above 2^60 wei, action order, surplus and payout order. Seeds 1729 and 65537 produce six concurrent agreements each, one per route. Each run checks the initial ledger, 39 successful Accord writes, six rejected overpayments, three rejected cancellations, seven rejected repeat withdrawals and one forced transfer. Across both runs that is **112 mined transactions** after Accord deployment, including 32 reverts and two surplus fixture deployments, with **114 accounting checkpoints**. Empty time-advance blocks and reads are excluded.
- The expected records use the assigned route, receipt timestamps and known deposits. The tests compare all fields, recipient rights, conservation, aggregate obligations and exact surplus after each step. The provider split oracle uses the rounded-up half, independently of the contract's subtraction. The schedules preserve prerequisites and group expiry calls after active actions. This bounded sampling leaves other orderings unexplored. No additional fuzzing framework was installed.
- R2, R4, R5. The fourth case checks a callback into a different timeout, rollback, retry and independent payment. An initial combined receiver exceeded the fixture deployment gas budget and caused six failures. Separate receiver contracts restored the original budget and all assertions passed.

### Clean installation and evidence

A fresh archive of the reviewed commit with the current verifier, tests and fixture used the locked dependencies. Offline installation missed web3-utils. Normal `npm ci --no-fund --no-audit` installed 1,707 packages. The disposable copy changed only the local port in the Ganache command and Truffle configuration from 8545 to 39627 to isolate the existing node. The clean Ganache CLI used the same Shanghai and network flags as the [README](../README.md). Compilation, migration, lifecycle verification, tests, frontend lint, type checking and build passed. The host emitted legacy package, JavaScript µWS fallback and listener count warnings. These checks establish a clean package installation on the same Mac.

The [new trace](evidence/contract-verification.json) verifies the deployment at block 1, all six routes and seven gas-adjusted payouts. Run the [reproduction commands](../README.md#reproduce-the-lifecycle-verification) before other activity on a fresh node. The [deployment screenshot](evidence/ganache-deployment.png) shows live Ganache RPC responses queried from Terminal and the runtime comparison against the compiled artifact.

## Frontend application

Use the [live browser verification](#live-browser-verification) and [interface checks](#interface-and-accessibility-verification) for the current application. The simulation checks below record the frontend baseline and its fixture coverage.

On 2026-12-15, TypeScript, ESLint and the Vite build passed. Run `npm run typecheck`, `npm run lint`, `npm run build` and `node --test frontend/test/agreements.test.mjs` at the repository root. The nine [frontend tests](../frontend/test/agreements.test.mjs) passed. They use Node's test runner and Vite's TypeScript loader with listening sockets disabled. The tests check exact conversion through uint256 max, fixture coverage, per-wallet balances, boundaries at one second before, at and after the cutoff, invalid creation and writes, six settlements, withdrawal isolation, odd wei and independent document examples.

Separately, `npm run compile` reported up-to-date artifacts. `npm test` passed all 95 existing Truffle tests on a disposable local Ganache at chain ID 1337. The Node.js fallback warning for µWS persisted. The node was stopped. Solidity, migrations, contract tests, Truffle settings and dependency pins had no Git diff. The SHA-256 values below matched the pre-implementation checks.

| Input | SHA-256 |
| --- | --- |
| `contracts/Accord.sol` | `65f0a820186125b38bdcd9dc0652b0276901aa53c1c6e15f792ab3f6658627bb` |
| `JSON.stringify` of the ABI in `build/contracts/Accord.json` | `fdb2f5d937675d840370c5baeca58af9d55074a47e3b5e08284b85500fc67231` |

### Browser interactions

Playwright CLI 0.1.26 and Chromium headless shell 156.0.8078.4 exercised the application served by `npm run dev`. All nine browser scenarios passed on the final run. Use [the simulation controls](../README.md#run-the-application) to reproduce the flows. A full reload restores the fixtures.

| Scope | Actions and observed results |
| --- | --- |
| R1 and navigation | Followed the three-lock link, combined role and status filters, reset an empty result, searched by ID and address, navigated back, opened a public ID, handled a missing record and expanded activity. All 15 IDs displayed the expected status, lifecycle endpoint and available operations. |
| R1–R4 | Checked empty and duplicate fields, zero address, negative amount and deadline equality. Reviewed and created a one-wei agreement. The provider could not accept mismatched terms. Switched accounts for acceptance, funding, submission, approval and the final withdrawal. The terminal status remained Completed. |
| R3 | Compared example terms and delivery, a changed file, an unreadable sample and a missing digest. Selected local file metadata with a supplied test digest. Switching document type cleared the previous comparison. These checks do not establish SHA-256 correctness. |
| R4 and R5 | Cancelled #127. Disputed #126 and awarded the client. Awarded the provider on #124. Opened #116, #115 and #114 as an unrelated wallet and executed the three timeout routes. Both split recipients withdrew independently. The unrelated caller had no claim. |
| Wallet and transaction states | Checked missing, disconnected, loading, wrong-network and failed states, recovery, an unassigned account and a live-mode request without an adapter. Advancing the clock opened a timeout without automatic settlement. Pending confirmation prevented duplicate submission. Rejection, revert and network failure preserved the #123 claim and confirmed history. Withdrawal removed that claim from the overview. |
| Interaction and rendering | Checked skip navigation, keyboard activation, first-invalid-field focus, dialog containment, Escape and focus restoration, keyboard disclosure and reduced motion. The app made no observed off-origin requests and raised no page exceptions during the final checks. [Bundle inspection](evidence/browser-dependencies.md#application-bundle) |

### Visual and accessibility review

The [simulation captures](ui-design.md#historical-simulation-captures) retain five desktop and five mobile examples. Chromium checked all five screens at 1440 × 900, 1280 × 800, 1024 × 768, 768 × 1024, 390 × 844 and 320 × 720. The review used the [approved prototype](ui-design.md#approved-prototype) and [visual references](references.md#react-application).

- The initial rendering repeated IDs at tablet width and left the meaning of the two totals implicit. Grouped the balances with scope labels, removed the duplicate IDs, named the desktop cutoffs, compacted the activity timeline and moved the comparison result above the long digests.
- The next phone rendering clipped the time field and broke wallet addresses just before the last character in the settlement review. Stacked narrow date inputs, adjusted the review text and kept confirmation controls within reach. Reduced the desktop detail spacing to show the full #126 activity history at 1440 × 900.
- Keyboard checks initially caught delayed error focus and focus loss on dialog dismissal. Synchronous invalid-field focus and closing the native dialog before removal fixed both. The final checks found no page-level horizontal overflow or unlabeled inputs in the sampled views. The lowest sampled text contrast against solid backgrounds was 5.46 to 1 or higher.

These results cover Chromium with synthetic inputs. Physical touch devices, classroom projection, native picker internals, screen readers, system clipboard permissions and human usability remain unverified. The review does not certify WCAG 2.2 AA compliance. The next section records the later live contract checks.

## Live browser verification

On 15 December 2026, 20 frontend tests passed, including the nine original simulation and business-rule tests. The new cases use known SHA-256 vectors and Node crypto for independent digest checks. They cover same bytes with different names, changed bytes at the same size, empty and over-limit files, unavailable Web Crypto, rapid selection, UTC conversion in three timezones, strict ABI and RPC validation, exact wei, event decoding and persisted receipt fingerprints.

Chromium ran 15 scenarios against an actual disposable Ganache deployment at chain and network 1337. The [test fixture](../frontend/test/live-browser.mjs) uses an injected EIP-1193 test provider that forwards wallet requests to Ganache through Playwright. The application reads deployed bytecode, exact accounting and live activity, and used Web Crypto to compare the actual terms and deliverable. The fixture does not supply MetaMask extension evidence. [Browser receipts and scenarios](evidence/live-browser.json) · [Earlier Ganache captures](ui-design.md#earlier-ganache-captures)

| Settlement route | Verified recipient withdrawals |
| --- | --- |
| Client approval | Provider withdrew 9,007,199,254,740,993 wei. |
| Delivery timeout | Client recovered 9,007,199,254,740,993 wei. |
| Review timeout | Provider withdrew 9,007,199,254,740,993 wei. |
| Arbiter awards client | Client recovered 9,007,199,254,740,993 wei. |
| Arbiter awards provider | Provider withdrew 9,007,199,254,740,993 wei. |
| Dispute timeout | Client withdrew 4,503,599,627,370,496 wei. Provider withdrew 4,503,599,627,370,497 wei. |

The observer received zero claim on each route. After all eligible withdrawals, each agreement had zero locked wei and the contract had zero outstanding liabilities. The browser also checked a fresh empty deployment, wrong chain, incorrect deployment, unavailable RPC, public lookup, rejected signing, duplicate prevention, insufficient gas balance, a mined revert, a delayed receipt, a lost response hash, page reload and account change during a read. The browser monitored outgoing requests while using local document bytes. It observed no document upload. Snapshot restoration removed the browser test transactions from the running chain.

### Interface and accessibility verification

On 16 December 2026, the baseline and refined application both passed 95 Truffle tests, 20 frontend tests and all 15 [Chromium scenarios](../frontend/test/live-browser.mjs). The final run recorded 39 transactions across the six routes above and reproduced each allocation. Playwright 1.62.1 and Chromium 156.0.8078.4 used an injected test provider. A temporary project copy used Vite on port 15178 and in-memory Ganache 7.9.2 on port 18647, both on loopback. Only the test copy used these port substitutions. The persistent deployment stayed outside the test.

`npm run compile -- --all` used Solidity 0.8.30 targeting Shanghai. The canonical ABI matched the existing artifact after omitting legacy `constant` and `payable` flags. The compiled runtime and the 11,417 bytes read back from the disposable deployment matched the original runtime byte for byte. ESLint, TypeScript and the [Vite production build](evidence/browser-dependencies.md#application-bundle) passed. The local tools used the JavaScript µWS fallback. Node reported a listener-count warning on the temporary server.

| Check | Observed result |
| --- | --- |
| Wallet and transactions | A delayed request showed approval only after preflight. Escape and double-click could not dismiss or repeat the pending write. A submitted hash without a receipt never produced success. Rejection, revert, wrong network, disconnect, stale responses, unknown outcomes and reconciliation remained distinct. |
| Files | Chromium compared the original delivery and its one-byte modification. Both expanded digests matched independent Node calculations. Changing document type cleared the result and retained selector focus. A delayed read could not replace a newer file. An oversized replacement removed the old verdict. Removing the file returned focus to the picker. No document upload or page exception was observed. |
| Layout | 53 samples covered the register, activity, overview, details, creation, verification and dialogs. Viewports included 1440 × 900, 1280 × 800, 768 × 1024 and 390 × 844, plus 1024 and 320 px widths. Long titles, expanded addresses, hashes and 18-decimal payments produced no detected horizontal overflow. The 390 px checks found no sampled target smaller than 24 × 24 CSS pixels. |
| Keyboard and motion | Checked skip navigation, the first invalid field, forward and reverse Tab in the wallet dialog, Escape, focus restoration and keyboard disclosure of both hashes. Reduced motion disabled dialog and backdrop animation. The verification result and expanded hashes had no running animations under this preference. |
| Contrast and zoom | The lowest of 3,363 sampled text and control foreground comparisons against solid backgrounds was 5.39 to 1. At 150% and 200% browser zoom, five **development simulation** views fit 960 and 720 CSS pixels respectively without page overflow. Zoom used a disposable Chrome profile. |

The [screenshots](ui-design.md#application-screens) use additional records created on the disposable chain. The review covered empty and populated accounts, submitted work, a disputed lock, a completed agreement with a claim, and a completed agreement after withdrawal. The first review exposed narrow payment columns, a disclosure icon extending beyond its control and short mobile row links. A repeat check after the layout changes found no remaining instances in the sample.

The checks do not establish WCAG conformance. Physical phones, projector readability, full screen-reader use and manual MetaMask arbitration remain unverified. The [author's walkthrough](#metamask-extension-acceptance) documents the earlier approval route.

### Reproduce the browser checks

Start the [local demo environment](../README.md#run-the-application) with a fresh, empty Accord deployment. Use an installed Playwright JavaScript package and compatible Chromium. The test restores a Ganache snapshot on exit. Run it against a disposable chain without other users.

```sh
PLAYWRIGHT_PACKAGE=/absolute/path/to/playwright \
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/absolute/path/to/chromium \
node frontend/test/live-browser.mjs
```

Set `ACCORD_SCREENSHOT_DIR` to capture the live screens. To verify the course wallet workflow, follow the [demonstration](../README.md#four-minute-demonstration) in a separate MetaMask profile. Check that Connect requests account access only, wallet switching updates the visible role, each write opens an actual MetaMask confirmation, and the final withdrawal's mined receipt and balances agree.

### MetaMask extension acceptance

On 16 December 2026 the project author used the actual MetaMask extension on persistent local Ganache. The author authorized the site, demonstrated wrong-network detection and switching, and confirmed all six writes for Agreement #1, **Customer reporting portal**. Client and provider account changes exposed the appropriate agreement actions. The author also reported a digest match for the original delivery and a mismatch for the modified copy.

Read-only RPC verification matched the six mined receipts, senders, decoded calls and events to the active deployment. Only funding carried transaction value, exactly 0.01 test ETH. The agreement ended Completed, with zero locked or claimable and the entire 0.01 test ETH recorded as withdrawn by the provider. The contract had one agreement, zero outstanding liabilities and zero ETH balance. The provider wallet gained 9,882,372,000,000,000 wei in the withdrawal block. Adding the receipt-based fee of 117,628,000,000,000 wei reconciles to the 10,000,000,000,000,000 wei payment.

The independent file check reproduced the registered terms and deliverable SHA-256 digests. Both delivery files contained 197 bytes and differed only at zero-based offset 69, where ASCII `0` changed to `1`. The reviewed deadline was 18 December 2026 at 10:28:11 UTC, 48 hours after the mined submission block.

The author retained the manual screenshots separately. The repository record contains the read-only procedure, actual transaction hashes, gas fees and decoded events. The earlier RPC-backed Chromium suite remains separate evidence for the six settlement routes. [Manual acceptance record](evidence/metamask-acceptance.json) · [Automated browser record](evidence/live-browser.json)

## Remaining evaluation

Future security work can expand randomized state sequences, simultaneous transaction ordering and recipient behavior while retaining the same wei-conservation oracle and exact deadline checks.

Human usability, classroom projection, and the assessed presentation remain outside these automated browser checks.

The disposable tooling probe verified the compiler and migration setup. The named deployment records verify actual Accord deployments.

## Interface prototypes

### Financial Precision

On 2026-12-15, Playwright CLI 0.1.26 drove the cached Chromium headless shell 156.0.8078.4 against the [isolated prototype](../design/README.md). The [prototype captures](ui-design.md#approved-prototype) cover Overview, Agreements, agreement details, creation and verification at 1440 × 900, 1280 × 800 and 390 × 844 CSS pixels.

| Review | Finding and change |
| --- | --- |
| First visual pass | In the phone captures, agreement titles wrapped early and IDs overlapped the participant lines. The detail view placed the lock below the decision. Moved IDs beside the role on phones and the amount into the agreement heading. Compared the bundled fonts with tabular figures enabled. Public Sans gave equal digit widths in Chromium. |
| Second visual pass | The register still inherited tablet column widths on phones. Restricted those widths to tables, aligned participant labels and shortened the creation form so the review control fits at 390 × 844. Kept the transaction state visible by removing the repeated full review from the confirmation dialog. |
| Final inspection | Visually checked all 15 viewport captures and compared the original and revised layouts. Long withdrawal entries needed a fixed space for timestamps. After the correction, checks of 12 sample views at widths 320, 390, 650, 768, 851, 1024, 1280 and 1440 px returned no horizontal overflow or sampled text contrast below 4.5:1. This compares visible text and form foregrounds against solid backgrounds. Native control internals and non-text contrast require separate evaluation. |
| Interactions | 65 assertions passed with reduced motion requested. They covered keyboard focus and skip navigation, balance links, combined filters and reset, invalid fields, one-wei review, dialog dismissal and focus return, both verification outcomes, actions on 15 records, file prerequisites, four transaction outcomes and eight wallet previews. Copy checks intercepted the clipboard write to compare the complete value and simulate refusal. They did not change the system clipboard. No page exceptions or external requests were observed. |
| Accounting and build | The 15 fixtures covered nine statuses and six settlement reasons. Each deposit equalled the lock plus both recipients’ claims and withdrawals. Verified 12 assigned records, five due actions, 8.75 test ETH locked and 0.84 claimable. TypeScript, ESLint and Vite builds passed for both the prototype and scaffold. Checksums for the contract, artifact, migration, Truffle configuration, manifests, lockfile and tracked frontend files matched the pre-refinement values. |

Inspection at 1024 × 768 approximated projection. Classroom conditions, physical phones, screen readers, system clipboard permissions and human usability remain unverified. File checks and wallet outcomes use fictional data. These results cover the design only. The [live application evidence](#live-browser-verification) is recorded separately.

### Historical proposals

The [original comparison](evidence/interface/index.html) preserves the three proposals from 2026-12-15. The following results belong to that earlier design. Direction A was selected for refinement. B and C were rejected.

| Scope | Observed result |
| --- | --- |
| Desktop, laptop and phone | Each dashboard, agreement detail and creation screen was rendered at 1440 × 900, 1280 × 800 and 390 × 844 CSS pixels. The 27 viewport PNGs and nine full phone pages were visually inspected. Desktop and phone captures of agreements, verification, activity and wallet add 24 images. All 60 images decoded from the offline comparison page. |
| Layout and readability | Checked composition, typography, status labels, deadlines and payment hierarchy. Replaced clipped address inputs with wrapping fields, moved an amount closer to the mobile decision and replaced C's repeated agreement list with transaction activity. Final captures had no measured page overflow or visible text-node contrast flags below 4.5:1 against the nearest solid background. This check excludes non-text graphics, native control internals and every possible interaction combination. |
| Smaller displays | Additional overflow checks on overview, details, agreements and creation at widths of 320, 768 and 1024 px found no visible container overflows. Inspected detail renders at 1024 × 768 as a projection approximation. Classroom lighting, viewing distance, physical devices and screen reader behavior remain unverified. |
| Interaction checks | 60 checks passed with reduced motion requested. Each direction covered keyboard focus, skip navigation, invalid amount focus, exact one-wei review, modal opening, Escape with focus return, both comparison results, an empty search and combined filters. The shared action logic was checked on A across all 15 sample IDs, three file-dependent actions or restrictions, four transaction result previews and eight wallet states. No external requests were observed in these flows. |
| Data and build | The fixture check confirmed all nine statuses, six settlement reasons, distinct participant addresses, ordered histories and deposit conservation. The prototype type check, ESLint and independent Vite build passed. The [browser dependency assessment](evidence/browser-dependencies.md) records the separate bundle inspection. |

[Match](evidence/interface/match.png) · [Mismatch](evidence/interface/mismatch.png) · [Wrong network](evidence/interface/wrong-network.png) · [Pending confirmation](evidence/interface/pending.png) · [Arbiter decision](evidence/interface/arbiter-decision.png) · [Public timeout](evidence/interface/public-timeout.png) · [Available claim](evidence/interface/claimable-payment.png) · [Withdrawn split](evidence/interface/withdrawn-split.png)

These checks use a fixed sample clock and simulated data. No human usability trial, live account access, file hashing, signing, transaction submission or bonus demonstration was performed. See the [later live application checks](#live-browser-verification).
