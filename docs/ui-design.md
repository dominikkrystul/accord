# UI/UX Design

**Financial Precision is the selected foundation. The refined design awaits visual approval.** [Open the prototype](../design/README.md) · [Before and after](#before-and-after) · [Screenshots](#ui-mockups--screenshots--drawings)

The prototype uses fictional records and simulated wallet responses. The journeys below describe the proposed application. The [Front-End design](architecture.md#front-end) maps controls to the verified contract.

## User Roles

Small businesses commissioning work, independent providers, software agencies, IT consultants, automation specialists and independent arbiters need to answer three questions. What did we agree to? Where is the payment? Who must act next? People familiar with invoices should be able to answer these before learning about transaction hashes or gas.

A wallet can be a client for one agreement, a provider for another and the arbiter for a third. Compare the selected address to the three stored addresses for each ID. Role filters only narrow the list. An assignment does not prove identity or the arbiter's consent.

| Person | What the interface prioritizes |
| --- | --- |
| Client | Check terms and recipients, fund only after acceptance, compare the delivered file, decide before review expires and collect any refund. |
| Service Provider | Check the precise terms and available delivery window. Wait for confirmed funding before work. Share the file privately, register its digest and withdraw any payment. |
| Arbiter | Inspect both digests, the decision cutoff and independently exchanged evidence. The two choices allocate the entire lock to the client or provider. There is no fee, custom destination or partial award. |
| Unrelated wallet | Find a public agreement by ID. Explain why participant actions are absent. Show a timeout only once eligible, with its fixed beneficiary and gas cost to the caller. |
| Disconnected visitor | Explain account access and local test ETH. Offer connection without a signature request. Hide account-specific workspace context and writes. Public contract data remains public. |

## Information architecture

The three primary destinations correspond to checking obligations, finding a record and checking a file. Activity answers a follow-up question about what changed. It shares the overview with the task list, so users can switch to history without losing the balances. Each agreement also shows its own events. The trade-off is one extra selection to see recent events on arrival.

| Destination | What a user can do |
| --- | --- |
| Overview | Trace 8.75 test ETH in custody to the three agreements with locks. Open the separate 0.84 test ETH withdrawal. Review five open decisions in deadline order or switch to Activity for confirmed events. |
| Agreements | Search by title, ID or address and combine status or balance with role. Each row identifies the parties, amount, deadline and next action. Reset an empty search or look up a public ID outside the assigned list. |
| Verify document | Choose an agreement, terms or registered delivery and a sample file. Verification from a specific record carries its ID and document type. No signature is needed. |
| New agreement | From Overview or Agreements, enter the public title, amount, UTC cutoff, participant addresses and terms file in one form. Review the exact amount and all immutable fields before wallet confirmation. |
| Agreement details | Open a row to see the current role, amount, status, cutoff, eligible actions and consequences. Compare claimable and withdrawn funds by recipient. Expand the payment breakdown, participant addresses, digests and event metadata as needed. |
| Wallet | The address in the header opens the connection preview. Check the full address, network and wallet balance here. Account permission and signing are separate decisions. |

## Steps

1. **Create and agree (R1).** Confirm both the provider and arbiter off-chain. Use a public title without sensitive information, three distinct nonzero wallets, an exact positive amount and a future delivery time. Select the agreed terms file. The planned browser computes SHA-256 locally and never uploads the file. Review the full addresses, UTC cutoff, wei amount and SHA-256 before registering. Creation costs gas. It does not deposit the payment. The provider should independently compare the terms before accepting.
2. **Fund and register delivery (R2, R3).** The client checks the remaining work window and funds exactly once. The provider confirms the lock, exchanges the deliverable outside Accord and registers its digest. Submission starts a 48-hour review and closes the delivery refund route.
3. **Check and decide (R3, R4).** Compare the local file with the registered SHA-256. A [match](evidence/financial-precision/verification-match-mobile-full.png) supports byte correspondence. It proves neither authorship, authenticity, delivery quality, legal enforceability nor continued availability. On a mismatch, check the version and agreement with the sender. File selection and comparison do not pause a deadline. Approval makes the provider's claim available.
4. **Resolve an exception (R5).** A client can dispute before the review cutoff. The arbiter has 72 hours from dispute inclusion to decide. If the decision window closes, a submitted transaction can split the deposit. Each recipient withdraws independently.
5. **Collect (R4, R5).** Compare the outstanding claim with the two withdrawn shares. A closed agreement can still have a claim. Only a successful withdrawal pays the recipient. A failed withdrawal preserves the claim and may consume gas.

### Wallet and transaction flow

On load, check for MetaMask and existing account permissions without prompting. If missing, explain where to obtain MetaMask. Request access only from **Connect wallet**. Check chain, network and the current deployment before loading the workspace. A wrong network or missing deployment blocks writes. On account or network changes, clear previous data and pending prompts, discard stale responses, then verify and reload. Never ask for wallet secrets.

Before a write, show the account, agreement, exact value, deadline, expected recipient and consequence as applicable. Validate inputs locally and re-read eligibility. These checks advise the user. The contract decides at block inclusion. During pending confirmation, show the hash and prevent resubmission. Rejection before sending has no receipt. For a revert, explain the known error and reload. For a missing receipt, keep the outcome unknown and reconcile before retrying. After success, refresh the record, claims, workspace, history and balance. See [Front-End](architecture.md#front-end) for the call mapping.

### State and action matrix

Time-limited actions require inclusion strictly before the applicable deadline. An unfunded client cancellation has no cutoff. At equality the matching timeout becomes eligible. Elapsed time never changes the record by itself. Any connected account can pay gas for an eligible timeout transaction and cannot choose the recipient or earn a reward.

| Stored status | Before the relevant cutoff | At or after the cutoff |
| --- | --- | --- |
| Created | Provider accepts matching terms. Client can cancel. | Client can still cancel. |
| Accepted | Client funds exactly or cancels. | Client can still cancel. |
| Funded | Provider registers delivery. | Anyone can trigger a full client refund. |
| Submitted | Client approves or disputes. | Anyone can trigger a full provider allocation. |
| Disputed | Arbiter awards client or provider. | Anyone can trigger the split. Client gets half rounded down in wei, provider gets the remainder. |
| Completed | Full provider allocation through approval, review timeout or arbiter award. | No new transition. |
| Refunded | Full client allocation through missed delivery or arbiter award. | No new transition. |
| Split | Dispute expired and settlement was confirmed. A one-wei deposit gives the provider the sole claim. | No new transition. |
| Cancelled | Closed unfunded. No deposit or claim. | No new transition. |

Show **Withdraw** only for a positive claim on that ID. Omit unavailable writes and explain the relevant restriction or next actor. A receipt can change a claim without changing status. Invalid IDs require an explicit missing-record message. [Approved rules](business-rules.md) · [Contract tests](testing-plan.md)

## UI Mockups / Screenshots / Drawings

All images below are Chromium captures of the same fictional account on 15 December 2026. Select a size for the original PNG.

| Current screen | 1440 × 900 | 1280 × 800 | 390 × 844 |
| --- | --- | --- | --- |
| Overview | [Desktop](evidence/financial-precision/overview-desktop.png) | [Laptop](evidence/financial-precision/overview-laptop.png) | [Mobile](evidence/financial-precision/overview-mobile.png) |
| Agreements | [Desktop](evidence/financial-precision/agreements-desktop.png) | [Laptop](evidence/financial-precision/agreements-laptop.png) | [Mobile](evidence/financial-precision/agreements-mobile.png) |
| Agreement #126 | [Desktop](evidence/financial-precision/details-desktop.png) | [Laptop](evidence/financial-precision/details-laptop.png) | [Mobile](evidence/financial-precision/details-mobile.png) |
| New agreement | [Desktop](evidence/financial-precision/create-desktop.png) | [Laptop](evidence/financial-precision/create-laptop.png) | [Mobile](evidence/financial-precision/create-mobile.png) |
| Verify document | [Desktop](evidence/financial-precision/verify-desktop.png) | [Laptop](evidence/financial-precision/verify-laptop.png) | [Mobile](evidence/financial-precision/verify-mobile.png) |

[Full mobile agreement](evidence/financial-precision/details-mobile-full.png) · [Review before confirmation](evidence/financial-precision/review-mobile-full.png) · [Sample match](evidence/financial-precision/verification-match-mobile-full.png)

### Before and after

| Original Direction A | Refined Financial Precision |
| --- | --- |
| [![Segmented balance and parallel activity feed](evidence/interface/ledger-overview-desktop.png)](evidence/interface/ledger-overview-desktop.png) Segmented balance and parallel activity feed | [![Two traceable balances and one deadline list](evidence/financial-precision/overview-desktop.png)](evidence/financial-precision/overview-desktop.png) Two traceable balances and one deadline list |
| [![Lifecycle strip and separate decision panel](evidence/interface/ledger-details-desktop.png)](evidence/interface/ledger-details-desktop.png) Lifecycle strip and separate decision panel | [![Role, custody and decision above the supporting evidence](evidence/financial-precision/details-desktop.png)](evidence/financial-precision/details-desktop.png) Role, custody and decision above the supporting evidence |
| [![Form and duplicate summary](evidence/interface/ledger-create-desktop.png)](evidence/interface/ledger-create-desktop.png) Form and duplicate summary | [![Single form followed by financial review](evidence/financial-precision/create-desktop.png)](evidence/financial-precision/create-desktop.png) Single form followed by financial review |

On the [original phone layout](evidence/interface/ledger-details-mobile.png), progression occupied space before the decision. The [refined layout](evidence/financial-precision/details-mobile.png) puts the amount above the approval and dispute controls. Confirmed events provide the lifecycle record. Expanding a row reveals the sender and transaction hash.

The [original proposals](evidence/interface/index.html) remain as historical evidence. Direction B, Modern Business Workspace, and Direction C, Premium Institutional, were rejected. Only refined A is active in the prototype.

### Brand and components

The [Accord mark](../design/assets/accord.svg) uses two equal, opposing shapes separated by one continuous line. They represent two parties agreeing on the same terms. The gap remains two pixels wide at the centre of a 16 px favicon. Pair the mark with the tightly spaced Accord wordmark in Public Sans. Reserve *Programmable business agreements.* for contexts where the product needs an introduction.

| Foundation | Proposed values and use |
| --- | --- |
| Neutral surfaces | White #FFFFFF canvas, #F7F7F8 hover and review surfaces, #E6E6E9 rules and #929399 input borders. Use 1 px strokes, 6 px corners and a 10 px dialog radius. Only the modal has a backdrop. |
| Text and actions | #191A1E text and primary buttons, #4B4D55 secondary data, #65676E supporting text. The mark, actionable links and focus use #354ED2. Active navigation uses an ink underline. |
| Status | #13734B for a match or completion, #94530A for disputes and #B42339 for errors, mismatches and elapsed deadlines. Words identify every state. Completion alone gives no evidence of withdrawal. |
| Type | One local Public Sans variable font. Metadata 12–13 px, rows and controls 14–16 px, section headings 18 px, page titles 24–28 px and prominent balances 26–44 px. Weights 400, 500, 550 and 600, with 650 for the wordmark. Tabular figures align amounts, IDs and times. |
| Layout | 1080 px maximum for records, 620 px for forms. Align the decision and financial allocation in two columns. Spacing uses 4 px increments with smaller 6 and 10 px control gaps. Use 15–18 px outline icons for controls and disclosure. |
| Responsive behavior | Narrow the register through 1150 px. At 850 px and below, navigation wraps onto its own line, rows become stacked records and the detail columns merge. At 650 px, balances share a row above creation. At 388 px and below, amount and delivery time stack. Full identifiers wrap. |
| Interaction | Keyboard focus has a 2 px blue outline. Native disclosure controls expose complete values and Copy reports success or a manual fallback. Forms focus the first invalid field. Dialogs restore focus on dismissal. Announce verification and transaction outcomes. |
| Motion | A 120 ms chevron rotation indicates expansion and a 120 ms opacity change introduces confirmation. Reduced motion removes both. Navigation, errors, status text and money values update directly. |

For classroom projection, show one record at a time and enlarge the decision or payment area when needed. Reuse the local typeface and vector mark for offline diagrams. Keep locked, claimable and withdrawn funds distinct in any future lifecycle explanation. The 15-minute slot reserves 12 minutes for presentation and 3 for questions. Presentation production remains pending.

[Styles](../design/style.css) · [Visual references and licenses](references.md#interface-references) · [Browser checks and limitations](testing-plan.md#interface-prototypes)
