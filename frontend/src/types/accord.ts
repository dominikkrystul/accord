export const statuses = [
  "Created",
  "Accepted",
  "Funded",
  "Submitted",
  "Disputed",
  "Completed",
  "Refunded",
  "Cancelled",
  "Split",
] as const;
export type Status = (typeof statuses)[number];
export const roles = ["client", "provider", "arbiter"] as const;
export type Role = (typeof roles)[number] | "observer";
export type Address = `0x${string}`;
export type Digest = `0x${string}`;
export type Outcome = 0 | 1;
export type TimeoutReason = 0 | 1 | 2;

export interface Terms {
  title: string;
  provider: Address;
  arbiter: Address;
  amount: bigint;
  termsHash: Digest;
  deliveryDeadline: bigint;
}

export interface Agreement extends Terms {
  id: bigint;
  client: Address;
  deliverableHash: Digest;
  reviewDeadline: bigint;
  disputeDeadline: bigint;
  status: Status;
}

export interface Escrow {
  deposited: bigint;
  locked: bigint;
}

export interface RecipientBalance {
  claimable: bigint;
  withdrawn: bigint;
}

export interface Allocation {
  clientAmount: bigint;
  providerAmount: bigint;
}

export type ContractEvent = { id: bigint } & (
  | { name: "AgreementCreated"; client: Address; provider: Address; arbiter: Address }
  | { name: "AgreementAccepted"; provider: Address }
  | { name: "AgreementCancelled"; client: Address }
  | { name: "AgreementFunded"; client: Address; amount: bigint }
  | { name: "DeliverableSubmitted"; deliverableHash: Digest; reviewDeadline: bigint }
  | { name: "DisputeRaised"; disputeDeadline: bigint }
  | { name: "DisputeResolved"; outcome: Outcome }
  | ({ name: "TimeoutSettled"; reason: TimeoutReason } & Allocation)
  | ({ name: "AgreementSettled"; status: "Completed" | "Refunded" | "Split" } & Allocation)
  | { name: "FundsWithdrawn"; recipient: Address; amount: bigint }
);

export interface Receipt {
  hash: Digest;
  sender: Address;
  timestamp: bigint;
  block?: bigint;
  index?: bigint;
  complete: boolean;
  events: ContractEvent[];
}

export interface AgreementRecord extends Agreement {
  escrow: Escrow;
  balances: Record<"client" | "provider", RecipientBalance>;
  history: Receipt[];
}

export type Action = { id: bigint } & (
  | { method: "acceptAgreement"; expectedTermsHash: Digest }
  | { method: "fundAgreement"; value: bigint }
  | { method: "submitDeliverable"; deliverableHash: Digest }
  | { method: "resolveDispute"; outcome: Outcome }
  | {
      method:
        | "cancelAgreement"
        | "approveDeliverable"
        | "raiseDispute"
        | "claimDeliveryRefund"
        | "claimReviewTimeout"
        | "settleExpiredDispute"
        | "withdraw";
    }
);
export type Write = { method: "createAgreement"; terms: Terms } | Action;

export type Transaction =
  | { state: "pending"; hash?: Digest }
  | { state: "confirmed"; receipt: Receipt }
  | { state: "rejected" | "reverted" | "failed" | "unknown"; detail?: string; hash?: Digest };

export type Connection =
  "missing" | "disconnected" | "wrongNetwork" | "networkError" | "deploymentError" | "loading" | "connected";
export interface Workspace {
  state: "connected";
  chainId: bigint;
  account: Address;
  now: bigint;
  records: readonly AgreementRecord[];
  balance?: bigint;
  count?: bigint;
  liabilities?: bigint;
  discoveryIncomplete?: boolean;
  activityIssue?: string;
  target?: bigint;
}
export type Wallet = (Workspace | { state: Exclude<Connection, "connected">; detail?: string }) & { transaction?: Transaction };

export interface DocumentInfo {
  name: string;
  size: number;
  digest: string;
  error?: string;
  sample?: boolean;
  busy?: boolean;
}

export interface Simulation {
  accounts: Address[];
  account: Address;
  setWallet: (state: Connection, account: Address) => void;
  advanceDay: () => void;
  examples: (record?: AgreementRecord, delivery?: boolean) => DocumentInfo[];
  draft: () => { title: string; provider: Address; arbiter: Address; amount: string; deadline: string };
  outcome: Exclude<Transaction["state"], "pending">;
}

export interface AccordAdapter {
  subscribe: (listener: () => void) => () => void;
  snapshot: () => Wallet;
  connect: () => void;
  retry?: () => void;
  switchNetwork?: () => void;
  select?: (id: bigint | undefined, activity: boolean) => void;
  reconcile?: (hash: string) => Promise<string | undefined>;
  send: (
    sender: Address,
    write: Write,
    pending: (hash: Digest) => void,
  ) => Promise<Exclude<Transaction, { state: "pending" }>>;
  simulation?: Simulation;
}
