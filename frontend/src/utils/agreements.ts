import {
  roles,
  type Action,
  type Address,
  type AgreementRecord,
  type Allocation,
  type ContractEvent,
  type Digest,
  type Receipt,
  type Role,
  type Status,
  type Terms,
  type Workspace,
} from "../types/accord";

export const zeroHash: Digest = `0x${"0".repeat(64)}`;
export const maxTitleBytes = 512;
export const maxUint = 2n ** 256n - 1n;
const unit = 10n ** 18n;

export function parseAmount(input: string) {
  if (!/^\d{1,78}(\.\d{1,18})?$/.test(input)) return 0n;
  const [whole, fraction = ""] = input.split(".");
  const result = BigInt(whole) * unit + BigInt(fraction.padEnd(18, "0"));
  return result <= maxUint ? result : 0n;
}

export function money(wei: bigint) {
  const fraction = (wei % unit).toString().padStart(18, "0").replace(/0+$/, "").padEnd(2, "0");
  return (wei / unit).toLocaleString("en-GB") + "." + fraction;
}

export function date(seconds: bigint, style: "full" | "date" | "time" | "day" = "full") {
  if (seconds < 0n || seconds > 8640000000000n) return seconds + " Unix seconds";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...(style !== "time" && { day: "numeric", month: "short" }),
    ...((style === "full" || style === "date") && { year: "numeric" }),
    ...((style === "full" || style === "time") && {
      hour: "2-digit",
      minute: "2-digit",
      ...(seconds % 60n && { second: "2-digit" }),
    }),
  }).format(Number(seconds) * 1000);
}

export const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-4);
export const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const validDigest = (s: string): s is Digest => /^0x[a-f0-9]{64}$/i.test(s) && !same(s, zeroHash);
export const validAddress = (s: string): s is Address =>
  /^0x[a-f0-9]{40}$/i.test(s) && !/^0x0{40}$/i.test(s);

export function deadlineUtc(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return 0n;
  const date = new Date(value + ":00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 16) !== value) return 0n;
  return BigInt(date.getTime() / 1000);
}

export function agreementId(input: string | null) {
  if (!input || !/^[1-9]\d{0,77}$/.test(input)) return;
  const id = BigInt(input);
  if (id <= maxUint) return id;
}

export function validateTerms(terms: Terms, client: Address, now: bigint) {
  const issues: Partial<Record<keyof Terms, string>> = {};
  if (!terms.title.trim()) issues.title = "Enter a public agreement title.";
  else if (new TextEncoder().encode(terms.title).length > maxTitleBytes) issues.title = "Use a title of 512 UTF-8 bytes or less.";
  if (terms.amount <= 0n || terms.amount > maxUint)
    issues.amount = "Enter a positive test ETH amount within the wei limit, using up to 18 decimal places.";
  if (terms.deliveryDeadline <= now || terms.deliveryDeadline > maxUint)
    issues.deliveryDeadline = "Choose a time after " + date(now) + " UTC.";
  for (const key of ["provider", "arbiter"] as const) {
    const address = terms[key];
    if (!validAddress(address)) issues[key] = "Enter a nonzero wallet address starting with 0x followed by 40 hex digits.";
    else if (same(address, client) || same(terms.provider, terms.arbiter))
      issues[key] = "Each participant needs a different wallet.";
  }
  if (!validDigest(terms.termsHash)) issues.termsHash = "Choose the agreed terms file with a valid SHA-256 digest.";
  return issues;
}

export const roleNames = {
  client: "Client",
  provider: "Service provider",
  arbiter: "Arbiter",
  observer: "Observer",
};
export const roleOf = (a: Pick<AgreementRecord, "client" | "provider" | "arbiter">, account: Address): Role =>
  roles.find((role) => same(a[role], account)) ?? "observer";

export function claim(a: AgreementRecord, role: Role) {
  return role === "client" || role === "provider" ? a.balances[role].claimable : 0n;
}

export function cutoff(a: AgreementRecord) {
  switch (a.status) {
    case "Created":
    case "Accepted":
    case "Funded":
      return { name: "Delivery", at: a.deliveryDeadline };
    case "Submitted":
      return { name: "Review", at: a.reviewDeadline };
    case "Disputed":
      return { name: "Decision", at: a.disputeDeadline };
    default:
      return null;
  }
}

export function eligible(a: AgreementRecord, role: Role, now: bigint): Action["method"][] {
  switch (a.status) {
    case "Created":
      if (role === "client") return ["cancelAgreement"];
      return role === "provider" && now < a.deliveryDeadline ? ["acceptAgreement"] : [];
    case "Accepted":
      if (role !== "client") return [];
      return now < a.deliveryDeadline ? ["fundAgreement", "cancelAgreement"] : ["cancelAgreement"];
    case "Funded":
      if (now >= a.deliveryDeadline) return ["claimDeliveryRefund"];
      return role === "provider" ? ["submitDeliverable"] : [];
    case "Submitted":
      if (now >= a.reviewDeadline) return ["claimReviewTimeout"];
      return role === "client" ? ["approveDeliverable", "raiseDispute"] : [];
    case "Disputed":
      if (now >= a.disputeDeadline) return ["settleExpiredDispute"];
      return role === "arbiter" ? ["resolveDispute"] : [];
    default:
      return claim(a, role) > 0n ? ["withdraw"] : [];
  }
}

export function allocation(lock: bigint, action: Action): Allocation | null {
  let clientAmount: bigint;
  switch (action.method) {
    case "claimDeliveryRefund":
      clientAmount = lock;
      break;
    case "approveDeliverable":
    case "claimReviewTimeout":
      clientAmount = 0n;
      break;
    case "resolveDispute":
      clientAmount = action.outcome === 0 ? lock : 0n;
      break;
    case "settleExpiredDispute":
      clientAmount = lock / 2n;
      break;
    default:
      return null;
  }
  return { clientAmount, providerAmount: lock - clientAmount };
}

export function summarize({ records, account, now }: Workspace) {
  const assigned = records.filter((a) => roleOf(a, account) !== "observer");
  const locked = assigned.filter((a) => a.escrow.locked > 0n);
  const claims = assigned.filter((a) => claim(a, roleOf(a, account)) > 0n);
  const attention = assigned
    .filter((a) => cutoff(a) && eligible(a, roleOf(a, account), now).length)
    .sort((a, b) => (cutoff(a)!.at < cutoff(b)!.at ? -1 : cutoff(a)!.at > cutoff(b)!.at ? 1 : 0));
  return {
    assigned,
    locked,
    claims,
    attention,
    custody: locked.reduce((sum, a) => sum + a.escrow.locked, 0n),
    available: claims.reduce((sum, a) => sum + claim(a, roleOf(a, account)), 0n),
    withdrawn: assigned.reduce((sum, a) => {
      const role = roleOf(a, account);
      return sum + (role === "client" || role === "provider" ? a.balances[role].withdrawn : 0n);
    }, 0n),
  };
}

export function settlementReason(receipt: Receipt, id: bigint) {
  const events = receipt.events.filter((event) => event.id === id);
  const timeout = events.find((event) => event.name === "TimeoutSettled");
  if (timeout) return ["Delivery timeout", "Review timeout", "Dispute timeout"][timeout.reason];
  const decision = events.find((event) => event.name === "DisputeResolved");
  if (decision) return decision.outcome === 0 ? "Arbiter awarded client" : "Arbiter awarded provider";
  if (
    receipt.complete &&
    events.some((event) => event.name === "AgreementSettled" && event.status === "Completed")
  )
    return "Client approval";
  return "Reason unavailable";
}

export function milestone(event: ContractEvent): Status | undefined {
  switch (event.name) {
    case "AgreementCreated":
      return "Created";
    case "AgreementAccepted":
      return "Accepted";
    case "AgreementFunded":
      return "Funded";
    case "DeliverableSubmitted":
      return "Submitted";
    case "DisputeRaised":
      return "Disputed";
    case "AgreementCancelled":
      return "Cancelled";
    case "AgreementSettled":
      return event.status;
  }
}

export const actionNames: Record<Action["method"], string> = {
  acceptAgreement: "Accept terms",
  cancelAgreement: "Cancel agreement",
  fundAgreement: "Fund escrow",
  submitDeliverable: "Submit deliverable",
  approveDeliverable: "Approve delivery",
  raiseDispute: "Raise dispute",
  resolveDispute: "Resolve dispute",
  claimDeliveryRefund: "Claim delivery refund",
  claimReviewTimeout: "Claim review timeout",
  settleExpiredDispute: "Settle expired dispute",
  withdraw: "Withdraw funds",
};
