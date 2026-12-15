# Accord escrow security assessment

**2026-12-15 · Ready for local frontend integration with documented limitations.** Reviewed [Accord.sol](../../contracts/Accord.sol) at `937dc72fdf897972d27c8e76b7eda399079a778e`. This AI-assisted source review, static analysis and local execution provide bounded evidence. No professional audit, formal proof or production assurance is claimed.

## Findings and scope

No confirmed critical, high, medium or low implementation defect was found against R1–R5. No Solidity, dependency, migration or ABI change was needed. The largest remaining risks concern the off-chain decision maker, deadlines and recipient access. The [dependency review](#compiler-and-dependency-review) also found unresolved advisories outside the contract. Use isolated local test accounts only.

The initial run reproduced 91 passing tests, 39 verified transactions, the previous runtime hash and all detector results. The original verifier checked creation input, receipt, code, timestamps, decoded events, stored terms, claims, liability totals, contract balances and gas-adjusted wallet deltas. It ran sequentially with only one open ledger at a time. It checked zero starting liabilities but could accept a previously used instance, and rerunning it wrote over historical evidence. The [updated verifier](../../scripts/verify-lifecycle.js) checks zero then six agreements, seven withdrawals and the size limit, records receipt gas and writes to ignored build output. The concurrency tests independently cover several outstanding agreements. No change to settlement policy was made.

## Threats and trust boundaries

The assets are deposited ETH, withdrawal rights, immutable agreement fields, status history and the integrity of digest comparisons. The EVM enforces sender identity at the address level. Wallet security, RPC accuracy, block inclusion, actual identities, file exchange and honest evaluation of work remain external.

| Scenario | Consequence and classification |
| --- | --- |
| A client funds at the last second or selects a very distant deadline | A provider may miss submission or a client may face a practically indefinite wait for a refund. Accepted timing policy. Check the window before acceptance and funding. |
| A provider registers meaningless bytes or withholds the file | An inactive client can lose the full payment after review. Off-chain availability and quality risk. Verify delivery and dispute before expiry. |
| A client disputes satisfactory work and anticipates an absent arbiter | The client can recover half rounded down. Accepted incentive problem. A one-wei lock pays only the provider on expiry and collection gas may exceed any small claim. |
| A biased arbiter colludes with either party or one person controls multiple wallets | The entire award can go to the wrong party. Distinct addresses prevent direct self-awards to the recorded arbiter but cannot prove independence. Consent and evidence are off-chain. |
| An outsider or participant from another ID requests payment or races a timeout | Stored roles and claims are local to the ID. Anyone may accelerate an eligible timeout, with no fee, reward or choice of beneficiary. Reordered calls face the updated state. |
| A recipient spends gas, rejects ETH or loses wallet access | Its own withdrawal may revert or never be signed. No administrator, redirection or recovery exists. Other claims remain usable. Forced ETH creates permanent unallocated surplus. |
| A malicious interface substitutes a wallet, digest, amount or ID | Valid but unintended inputs can be signed. Review every field and deployment independently. Acceptance checks the supplied digest, which anyone can copy. |
| An observer correlates public data or guesses a document | Titles, amounts, addresses, timestamps and hashes are public. SHA-256 comparison tests byte correspondence only. It conveys no authorship, availability, legal validity, confidentiality or quality guarantee. |

Deadline bounds, alternate arbitration and recovery would change the design. They are outside this review. There is no token, proxy, delegate call, signature verification, oracle, price dependency or randomness in the deployed source. Flash liquidity cannot change the fixed payout formula.

## Entry points and transition matrix

The [write inventory](dispute-resolution-security-review.md#state-changing-entry-points) and [typed interface](../architecture.md) were checked against source and artifact. Four writes are open, seven require a role and one requires a claim. Five public reads include two generated counters. The inherited constructor initializes only the guard. No inherited external function, administrator, receive or fallback exists. Slither's storage alias report overstates writes through requireAgreement and does not express the positive claim check. Every ID lookup checks a nonzero stored ID before using mapping defaults.

Each row lists all possible next states. A dash means no lifecycle change is permitted. Creation initializes a new Created record. Withdrawal consumes a claim without a state transition.

| Source | Active transaction | At or beyond cutoff |
| --- | --- | --- |
| Created | Provider accepts → Accepted, client cancels → Cancelled | Client cancels → Cancelled |
| Accepted | Client funds → Funded or cancels → Cancelled | Client cancels → Cancelled |
| Funded | Provider submits → Submitted | Anyone claims delivery refund → Refunded |
| Submitted | Client approves → Completed or disputes → Disputed | Anyone claims review timeout → Completed |
| Disputed | Arbiter awards client → Refunded or provider → Completed | Anyone settles expiry → Split |
| Completed | None | None |
| Refunded | None | None |
| Cancelled | None | None |
| Split | None | None |

The [approved rules](../business-rules.md) and implementation agree. Delivery uses the client's future Unix timestamp. Submission starts 172,800 seconds of review and dispute opening starts 259,200 seconds of arbitration. Inclusion strictly before the stored cutoff permits active action. At equality the matching timeout becomes eligible, without overlap or gap. A submission or dispute replaces the previous timeout path. The first successful competing action changes state even inside a single block. Wallet send time provides no priority. No automatic execution occurs. Every funded state has a settlement route given a reachable timestamp, advancing chain and willing gas payer. Unfunded expiry needs no financial recovery.

## Custody and callbacks

Funding is the only payable call. It creates an equal deposit, lock and liability once. Submission and dispute creation leave all three unchanged. Settlement requires a positive lock, bounds the client's share and gives the exact remainder to the provider. It clears the lock, preserving total liabilities. Checked uint256 operations avoid wraparound. Each agreement's deposit equals its lock plus both outstanding and withdrawn shares. The sum of all locks and claims equals liabilities, independently of surplus.

The only external interaction is [withdrawal](../../contracts/Accord.sol#L260). Claim consumption, cumulative paid amount and liability reduction precede the value call. The storage guard uses a fixed namespaced uint256 slot, transitions from 1 to 2 and restores 1 on return. Reversion restores storage and ETH. Neither the same ID nor a second live claim can be withdrawn recursively. Other entry points still enforce their own checks.

The [receiver test](../../test/disputes.test.js) executes several storage writes, reads the consumed claim and triggers a different expired refund inside a payout. A rejection undoes both operations. A successful retry observes 73 wei outstanding and 84 wei held including 11 surplus, while receiving 101 wei. The client separately withdraws 73 wei. Forwarded gas allows substantial work. Exhaustion can still revert the transaction. Deliberate full gas exhaustion was not separately measured.

## Slither dispositions

Slither 0.11.5 ran all 101 detectors on the three compiled contracts twice. Both JSON reports contained the same 22 finding IDs. Exit 255 indicated reported findings. No filtering or suppression was used. A separate locked-ether check returned zero. The withdrawal path explains the change from the historical custody-only build. Recipient access and surplus remain limited. Entry-point, inheritance-graph, function-summary and vars-and-auth printers corroborated the call surface after checking aliases against source.

Reproduce after compilation with the local Truffle binary on PATH and Slither installed separately. Run printers in a disposable copy because they write a graph.

```sh
export PATH="$PWD/node_modules/.bin:$PATH"
slither . --truffle-ignore-compile --json build/slither.json
slither . --truffle-ignore-compile --detect locked-ether
slither . --truffle-ignore-compile --print entry-points,inheritance-graph,function-summary,vars-and-auth
```

Each timestamp result is **Low impact, Medium confidence, accepted limitation**. Inclusion time can change eligibility. Pairing the cutoffs mitigates ambiguity. The [boundary evidence](dispute-resolution-security-review.md#timestamp-findings) identifies tests for each comparison.

| Accord line | Impact and check |
| --- | --- |
| 125 creation | Nonfuture terms rejected. Current and past timestamps fail. |
| 150 acceptance | Late consent fails. Last second succeeds, cutoff and later fail. |
| 173 funding | No late deposit. Exact amount tested on both sides and at expiry. |
| 189 submission | Last-second delivery prevents a refund. Late submission fails. |
| 204 approval | Approval closes exactly as review timeout opens. |
| 213 dispute | Last-second dispute closes approval and review timeout. Late opening fails. |
| 225 resolution | Both awards tested in the last second. Expired authority cannot override a split. |
| 238 refund | Early refund fails. Exact and late calls pay the client. |
| 246 review timeout | Early release fails. Exact and late calls pay the provider. |
| 254 dispute timeout | Early split fails. Exact and late calls conserve odd and even deposits. |

Each remaining result is **Informational, High confidence**. The [library assessment](dispute-resolution-security-review.md#informational-findings) and installed dependency show that only the uint256 accessor is reachable. The unused assembly overloads have no Accord execution path to test.

| Detector and source | Disposition and support |
| --- | --- |
| assembly StorageSlot L67 address | Inapplicable. No address slot access. |
| assembly L76 bool | Inapplicable. No Boolean slot access. |
| assembly L85 bytes32 | Inapplicable. No fixed bytes slot access. |
| assembly L94 uint256 | Mitigated. Guard fixes the slot internally. Nested rejection and later withdrawal verify exclusion and release. |
| assembly L103 int256 | Inapplicable. No signed slot access. |
| assembly L112 string by key | Inapplicable. Title storage uses normal Solidity assignment. |
| assembly L121 string by reference | Inapplicable. No string slot alias used. |
| assembly L130 bytes by key | Inapplicable. No dynamic bytes slot access. |
| assembly L139 bytes by reference | Inapplicable. No dynamic bytes alias used. |
| pragma Accord L2, guard L4, StorageSlot L5 | Mitigated. Pinned 0.8.30 satisfies both library ranges. Clean build and deployed runtime matched. |
| solc-version guard L4 and StorageSlot L5 | Inapplicable to this build. The reported VerbatimInvalidDeduplication, FullInlinerNonExpressionSplitArgumentEvaluationOrder and MissingSideEffectsOnSelectorAccess fixes predate 0.8.30. |
| low-level-calls Accord L270 | Mitigated. Checked return, fixed destination, prior accounting and guard. Rejection, independent withdrawal and callback tests passed. |

## Compiler and dependency review

The [current compiler register and package sources](../references.md#security-and-runtime-sources) were checked separately from Slither. The clean artifact targets Shanghai with optimization disabled and the legacy pipeline. No Accord compiler warnings appeared. The test-only forced transfer uses deprecated selfdestruct. The guard requires no transient storage.

- For 0.8.30, SOL-2026-10 and -7 require Yul optimization. SOL-2026-9 involves ABI coder v1. SOL-2026-6, -4, -2 and -1 depend on IR compilation. No such configuration is used.
- Neither variant of SOL-2026-8 applies to the nonrecursive records. There is no memory byte element deletion (-5), near-end custom storage layout warning (-3), or reachable array spanning the end of storage (SOL-2025-1). The title uses ordinary mapping-derived storage and is written once. These are source and configuration assessments.
- OpenZeppelin advisory GHSA-9rcw-c2f9-2j55 concerns Bytes.lastIndexOf, patched in 5.4.0 and absent from this import graph. The installed 5.5.0 guard and StorageSlot were inspected directly. No applicable guard advisory was identified.
- Full workspace npm audit reported **132 vulnerable package entries** including propagated dependencies (13 critical, 62 high, 40 moderate, 17 low). Truffle and Ganache were high and solc's npm tooling moderate. Critical paths include legacy signing, archive and HTTP dependencies. No OpenZeppelin package finding appeared. These are unresolved host software risks, distinct from Solidity detector results. Use trusted inputs, loopback and disposable keys only.
- The report also flags Web3.js including the planned 4.16.0 package. One path through web3-validator reaches Zod 3.25.76 and oversized collection validation (GHSA-mrhx-c7xc-m3w5). Assess bounded input and actual bundle reachability before browser use. No production dependency clearance or full transitive exploitability review was performed. Pins remain unchanged.

## Receipt gas

[Recorded receipts and step measurements](contract-verification.json) on local Shanghai Ganache, in gas units. The [screenshot](ganache-deployment.png) shows a direct RPC receipt and runtime comparison. EIP-170 permits 24,576 runtime bytes. Accord uses 11,417, leaving 13,159 bytes.

| Operation | Gas used |
| --- | ---: |
| Deployment | 2,530,345 |
| Creation, first / later | 281,932 / 264,820–264,916 |
| Acceptance | 55,009 |
| Funding | 104,228 |
| Submission | 80,631 |
| Approval | 61,318 |
| Dispute opening | 57,377 |
| Arbiter client / provider award | 63,561 / 63,380 |
| Delivery / review timeout | 61,804 / 61,642 |
| Dispute split | 86,590 |
| Withdrawal, first split share / all others | 63,614 / 58,814 |

Creation stores immutable fields and a dynamic title. The first counter update starts at zero. The split writes two claims and the first withdrawal leaves nonzero liabilities. No loop scales with agreement count. Title storage and copying scale with input bytes. Initial zero fields are redundant on fresh IDs but express initialization explicitly. No measured reason justified changing storage or compiler settings. These figures cover the tested inputs and ordinary wallet payouts only.
