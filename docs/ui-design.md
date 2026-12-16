# UI/UX Design

**Financial Precision is the approved foundation for the React application.** [Application screens](#application-screens) · [Role and state rules](#state-and-action-matrix) · [Prototype comparison](#before-and-after)

Accord reads agreements from local Ganache. MetaMask authorizes the account and signs transactions. The browser checks document contents locally. [Front-End](architecture.md#front-end) describes the live integration and the separate development simulation.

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
| Overview | Trace locked escrow across all assigned roles to the underlying agreements. Open personal claims separately. Review decisions in deadline order or switch to Activity for confirmed events. |
| Agreements | Search by title, ID or address and combine status or balance with role. Each row identifies the agreement, role, amount, status, deadline and next action. Open a record for full participant addresses. Reset an empty search or look up a public ID outside the assigned list. |
| Verify document | Select an agreement and compare a local copy of the terms or deliverable with its registered SHA-256 digest. Opening verification from a record selects its ID and document type. No signature is needed. |
| New agreement | From Overview or Agreements, enter the public title, amount, UTC cutoff, participant addresses and terms file in one form. Review the exact amount and all immutable fields before confirming in MetaMask. |
| Agreement details | Open a row to see the current role, amount, status, cutoff, eligible actions and consequences. Compare claimable and withdrawn funds by recipient. Expand the payment breakdown, participant addresses, digests and event metadata as needed. |
| Wallet | The header opens the wallet summary with the address, network and wallet balance. Select the active account in MetaMask. |

## Steps

The live application reads local Ganache and sends writes only after MetaMask approval. The development [simulation](#simulation-controls) remains available for fixture exploration.

1. **Create and agree (R1).** Confirm the provider and arbiter off-chain. Share the terms file with the provider separately. Enter their addresses, a public title without sensitive information, an exact positive amount and a future delivery time. All three wallets, including the connected client, must be distinct and nonzero. Selecting the file computes SHA-256 locally. Accord neither stores nor sends the original. Review the addresses, UTC cutoff, wei amount and digest before registering. Creation costs gas. Funding follows acceptance. The provider selects the same file to check the digest before accepting.
2. **Fund and register delivery (R2, R3).** The client checks the remaining work window and funds exactly once. The provider confirms the lock, exchanges the deliverable outside Accord and registers its digest. Submission starts a 48-hour review and closes the delivery refund route.
3. **Check and decide (R3, R4).** A match supports byte correspondence under the security assumptions of SHA-256. It cannot establish authorship, quality, legal validity, availability or confidentiality. On a mismatch, check the agreement, document type and version with the sender. File selection and comparison do not pause a deadline. Approval makes the provider's claim available.
4. **Resolve an exception (R5).** A client can dispute before the review cutoff. The arbiter has 72 hours from dispute inclusion to decide. If the decision window closes, a submitted transaction can split the deposit. Each recipient withdraws independently.
5. **Collect (R4, R5).** Compare the outstanding claim with the two withdrawn shares. A closed agreement can still have a claim. Only a successful withdrawal pays the recipient. A failed withdrawal preserves the claim and may consume gas.

### Simulation controls

Use **Fill sample** for a fictional agreement or enter a title, payment, cutoff and two addresses. The sample selector supplies a test digest. Local file selection shows the name and size and requires a separate test digest. No file bytes are read or uploaded. The comparison updates as soon as both values are available. Changing the selected agreement or document type clears the previous comparison.

The confirmation dialog lists the amount in test ETH and wei, applicable addresses, deadline and consequences. **Confirm simulation** uses the chosen outcome. Rejection creates no receipt. A simulated revert or network failure leaves the agreement unchanged. Pending requests block duplicate submission. Successful settlement creates recipient claims. Their withdrawals appear separately in Activity.

### Wallet and transaction flow

On load, check for MetaMask and existing account permissions without prompting. If missing, explain where to obtain MetaMask. Request access only from **Connect wallet**. Check chain, network and the current deployment before loading the workspace. A wrong network or missing deployment blocks writes. On account or network changes, clear previous data and pending prompts, discard stale responses, then verify and reload. Never ask for wallet secrets.

Before a write, the review shows the account, agreement, exact value, deadline, recipient and consequence as applicable. The dialog distinguishes checks before signing, the MetaMask approval request and the wait for a mined receipt. A returned hash identifies the submission. Only a successful receipt with the expected Accord event establishes confirmation. Pending requests block duplicate submission and dismissal.

Rejection before sending has no receipt. A mined revert preserves the previous state. If a response or receipt is missing, the outcome stays unknown. The wallet banner lets the user check a hash from MetaMask Activity before retrying. A confirmed allocation identifies who must withdraw. Withdrawal changes the recipient ledger and leaves the agreement status intact. See [Front-End](architecture.md#front-end) for the call mapping.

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

### Application screens

On 16 December 2026, Chromium captured the following screens using a test provider and a disposable Ganache deployment. The records were created for visual checks with test ETH. **Customer reporting portal is #2 in these captures.** The author's [manual MetaMask acceptance](testing-plan.md#metamask-extension-acceptance) used #1 on a different deployment. The phone images show full pages at a 390 × 844 viewport.

| Screen | What to inspect |
| --- | --- |
| [Overview](evidence/application/refined/overview.png) · [Agreements](evidence/application/refined/register.png) | Four locks total 8.76 test ETH. The wallet can withdraw 0.84. Its own balance is available separately in Wallet. The register aligns payments and names the next action. |
| [New agreement](evidence/application/refined/new-agreement.png) · [Financial review](evidence/application/refined/review.png) | The client checks the exact value, recipients, UTC deadline and terms digest before signing. Creation leaves escrow unfunded. |
| [Submitted](evidence/application/refined/submitted.png) · [Mobile decision](evidence/application/refined/agreement-mobile.png) | The role, lock and review deadline precede the actions. Payment allocation separates available and withdrawn amounts for each recipient. |
| [Arbitration](evidence/application/refined/dispute.png) · [Confirmed approval](evidence/application/refined/confirmed.png) | The designated arbiter can award the lock to either party. On the separate approval route the provider receives a claim and still needs to withdraw. |
| [Match](evidence/application/refined/document-match.png) · [Mismatch](evidence/application/refined/document-mismatch.png) · [Mobile verification](evidence/application/refined/verification-mobile.png) | Two 197-byte files differ by one byte. The verdict appears beside an icon and a short explanation. A disclosure exposes both exact digests. |

The original register could split long amounts and gave the same emphasis to every row action. Tabular figures, extra room for precise amounts and quieter links for read-only visits make the actionable rows easier to find. Long titles wrap to two lines in lists and remain complete in details and confirmation. The lifecycle shows only recorded transitions. It omits future steps and keeps withdrawals in Activity.

The file control identifies the selected name and byte count, reports hashing or read errors and allows replacement. Changing the agreement or document type clears the comparison while keeping focus on the selector. An absent delivery digest has its own message. [Interaction and accessibility checks](testing-plan.md#interface-and-accessibility-verification)

### Earlier Ganache captures

Chromium rendered the live Ganache application on 15 December 2026 with an RPC-backed test provider. Browser actions created the agreements and mined each transaction on the disposable chain. The project author separately verified the wallet flow through the MetaMask extension on 16 December 2026. The manual screenshots remain with the author. [Manual acceptance](testing-plan.md#metamask-extension-acceptance) · [Browser verification](testing-plan.md#live-browser-verification)

| Screen | Live capture |
| --- | --- |
| Overview | [Desktop](evidence/application/live/overview-desktop.png) · [Fresh deployment](evidence/application/live/empty-desktop.png) |
| Agreements | [Desktop](evidence/application/live/agreements-desktop.png) |
| Agreement details | [Desktop](evidence/application/live/details-desktop.png) |
| Create agreement | [Desktop](evidence/application/live/create-desktop.png) |
| Verify document | [Desktop](evidence/application/live/verify-desktop.png) · [Mobile](evidence/application/live/verify-mobile.png) |

### Historical simulation captures

Chromium captured these five screens on 15 December 2026 using the historical development simulation account. Desktop images show 1440 × 900. Mobile images use 390 × 844 with full-page captures for details and the two forms. [Browser verification](testing-plan.md#frontend-application)

| Screen | Desktop | Mobile | What to inspect |
| --- | --- | --- | --- |
| Overview | [Desktop](evidence/application/overview-desktop.png) | [Mobile](evidence/application/overview-mobile.png) | Assigned locks and personal claims above the deadline queue. |
| Agreements | [Desktop](evidence/application/agreements-desktop.png) | [Mobile](evidence/application/agreements-mobile.png) | Assigned records with search, role and status filters. |
| Agreement #126 | [Desktop](evidence/application/details-desktop.png) | [Mobile](evidence/application/details-mobile.png) | Delivery review, custody, recipient balances and the actual path to Submitted. |
| New agreement | [Desktop](evidence/application/create-desktop.png) | [Mobile](evidence/application/create-mobile.png) | Sample terms selected before financial review. |
| Verify document | [Desktop](evidence/application/verify-desktop.png) | [Mobile](evidence/application/verify-mobile.png) | A simulated digest match for the delivery on #126. |

The overview groups two balances under one heading. A label and drill-down link distinguish escrow across all assigned roles from the connected wallet's own claims. Aligned figures, named deadlines and compact status marks make the register easier to scan. The text remains meaningful without color.

On agreement details, the lifecycle follows actual state changes. A cancellation can follow creation or acceptance. A delivery refund skips submission. Arbitration and split settlement include the dispute. A withdrawal changes the ledger and activity history without adding an agreement state. The current decision sits beside the recipient allocation on wide screens. The mobile layout puts the decision first. The verification result appears before the full digests so a phone user can see it without reading hexadecimal strings.

### Approved prototype

These older Chromium captures show the same fictional account in the [isolated prototype](../design/README.md) on 15 December 2026.

| Prototype screen | 1440 × 900 | 1280 × 800 | 390 × 844 |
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

| Foundation | Application values and use |
| --- | --- |
| Neutral surfaces | White #FFFFFF canvas, #F7F8FA summary and review surfaces, #E4E6EB rules and #888C97 input borders. Controls use 6 px corners and dialogs use 10 px corners. |
| Text and actions | #191A1E text and primary buttons, #494C56 secondary data and #626570 supporting text. The mark, links, focus and current lifecycle underline use #354ED2. |
| Status | #13734B for a match or completion, #94530A for disputes and #B42339 for errors, mismatches and elapsed deadlines. Words identify every state. Completion alone gives no evidence of withdrawal. |
| Type | Local Public Sans with tabular figures. Metadata uses 12–13 px, rows and controls 14–16 px, section headings 17–18 px, page headings 24–29 px and overview balances up to 43 px. |
| Layout | 1100 px maximum for records and 640 px for forms. The two-column structure keeps decisions near payment allocation and documents near participant addresses. |
| Responsive behavior | At 880 px and below the navigation takes its own line and rows become stacked records. Detail columns merge at 700 px. The payment and UTC input stack at 420 px. |
| Interaction | Keyboard focus has a 2 px blue outline. Native disclosure controls expose complete values and Copy reports success or a manual fallback. Forms focus the first invalid field. Dialogs restore focus on dismissal. Announce verification and transaction outcomes. |
| Motion | CSS uses 140 ms for button feedback and dismissal, 190 ms for navigation, disclosures and dialog entry, and 260 ms for status colors and result icons. Values update immediately without interpolation. Reduced motion removes animation and keeps progress text visible. |

For classroom projection, show one record at a time and enlarge the decision or payment area when needed. Reuse the local typeface and vector mark for offline diagrams. Keep locked, claimable and withdrawn funds distinct in any future lifecycle explanation. The 15-minute slot reserves 12 minutes for presentation and 3 for questions. Presentation production remains pending.

[Application styles](../frontend/src/styles/) · [Visual references and licenses](references.md#interface-references) · [Browser checks and limitations](testing-plan.md#interface-and-accessibility-verification)
