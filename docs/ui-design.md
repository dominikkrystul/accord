# Planned UI and wallet behavior

Use a professional business SaaS style with an English interface, responsive layouts and Inter typography. The scaffold uses system fallbacks when Inter is unavailable. The planned palette uses navy `#111C2D`, primary blue `#3975D5`, background `#F5F7FA`, success `#16805D`, warning `#B7791F` and error `#C43D3D`. Use text alongside status colors.

| Page | Planned role |
| --- | --- |
| Dashboard | Summarize the connected user’s agreements and pending actions. |
| Agreements | List independent agreements relevant to the connected account. |
| Create Agreement | Collect participant addresses, amount, deadline and a locally computed terms hash. |
| Agreement Details | Show roles, status, deadlines, escrow and relevant actions. |
| Verify Document | Hash a locally selected file and compare it with a registered terms or deliverable digest. |
| Activity | Show confirmed transition and withdrawal events. |

## Wallet and transaction flow

1. Detect MetaMask and check existing account permissions. Show an install hint if MetaMask is unavailable. Request access only when the user selects **Connect Wallet**.
2. Check chain ID 1337 and contract availability at the deployed address. Show the account address and test ETH balance when connected. On account or chain changes, discard stale data, recheck the network and refresh.
3. In Create Agreement, hash the selected terms file locally and submit the form through `createAgreement`. In Agreement Details, the provider selects **Accept** or **Submit Deliverable**, the client can **Fund**, **Approve** or **Dispute**, and the arbiter chooses either a full client refund or a full provider award. Use the stored role, state and deadlines to show cancellation, the applicable timeout action or withdrawal. A timeout always needs a transaction, and withdrawal requires a positive claim for the connected address. [ABI and event reasons](architecture.md#disputes-refunds-and-timeouts)
4. MetaMask requests a signature for write transactions. Show pending, successful, rejected and failed states and prevent duplicate submissions while awaiting a receipt. Refresh agreement data, activity and balance after confirmation. Read-only calls and local hash comparisons require no transaction.
5. Display the role, lifecycle state, settlement reason and deadlines. Join any reason event to its `AgreementSettled` event by agreement ID and transaction hash. Show the client's and provider's exact claim amounts. Recheck contract state before presenting actions.

The current frontend displays the Accord name and tagline. UI mockups and verified wallet interactions remain pending.
