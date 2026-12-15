import type { Address, AgreementRecord, Digest, Receipt, Write } from "../types/accord";
import {
  allocation,
  eligible,
  roleOf,
  same,
  validDigest,
  validateTerms,
  zeroHash,
} from "../utils/agreements";

export function simulateWrite(
  previous: AgreementRecord | undefined,
  id: bigint,
  write: Write,
  sender: Address,
  timestamp: bigint,
  hash: Digest,
): AgreementRecord {
  const receipt: Receipt = { hash, sender, timestamp, complete: true, events: [] };
  const events = receipt.events;
  if (write.method === "createAgreement") {
    const terms = write.terms;
    if (previous || Object.keys(validateTerms(terms, sender, timestamp)).length)
      throw Error("Invalid agreement terms");
    events.push({
      name: "AgreementCreated",
      id,
      client: sender,
      provider: terms.provider,
      arbiter: terms.arbiter,
    });
    return {
      ...terms,
      id,
      client: sender,
      status: "Created",
      deliverableHash: zeroHash,
      reviewDeadline: 0n,
      disputeDeadline: 0n,
      escrow: { deposited: 0n, locked: 0n },
      balances: { client: { claimable: 0n, withdrawn: 0n }, provider: { claimable: 0n, withdrawn: 0n } },
      history: [receipt],
    };
  }
  if (!previous || previous.id !== id || id !== write.id) throw Error("AgreementNotFound");
  const role = roleOf(previous, sender);
  if (!eligible(previous, role, timestamp).includes(write.method))
    throw Error("Action no longer available");

  const a: AgreementRecord = {
    ...previous,
    balances: { ...previous.balances },
    history: [...previous.history, receipt],
  };
  switch (write.method) {
    case "acceptAgreement":
      if (!same(write.expectedTermsHash, a.termsHash)) throw Error("TermsHashMismatch");
      a.status = "Accepted";
      events.push({ name: "AgreementAccepted", id, provider: sender });
      break;
    case "cancelAgreement":
      a.status = "Cancelled";
      events.push({ name: "AgreementCancelled", id, client: sender });
      break;
    case "fundAgreement":
      if (write.value !== a.amount) throw Error("InvalidFundingAmount");
      a.status = "Funded";
      a.escrow = { deposited: write.value, locked: write.value };
      events.push({ name: "AgreementFunded", id, client: sender, amount: a.amount });
      break;
    case "submitDeliverable":
      if (!validDigest(write.deliverableHash)) throw Error("ZeroDeliverableHash");
      a.status = "Submitted";
      a.deliverableHash = write.deliverableHash;
      a.reviewDeadline = timestamp + 172800n;
      events.push({
        name: "DeliverableSubmitted",
        id,
        deliverableHash: a.deliverableHash,
        reviewDeadline: a.reviewDeadline,
      });
      break;
    case "raiseDispute":
      a.status = "Disputed";
      a.disputeDeadline = timestamp + 259200n;
      events.push({ name: "DisputeRaised", id, disputeDeadline: a.disputeDeadline });
      break;
    case "withdraw": {
      if (role !== "client" && role !== "provider") throw Error("NothingToWithdraw");
      const balance = a.balances[role];
      a.balances[role] = { claimable: 0n, withdrawn: balance.withdrawn + balance.claimable };
      events.push({ name: "FundsWithdrawn", id, recipient: sender, amount: balance.claimable });
      break;
    }
    default: {
      if (write.method === "resolveDispute" && write.outcome !== 0 && write.outcome !== 1)
        throw Error("Invalid dispute outcome");
      const payout = allocation(a.escrow.locked, write);
      if (!payout || !a.escrow.locked) throw Error("InvalidSettlement");
      a.status =
        write.method === "settleExpiredDispute"
          ? "Split"
          : payout.clientAmount
            ? "Refunded"
            : "Completed";
      a.escrow = { ...a.escrow, locked: 0n };
      a.balances.client = { claimable: payout.clientAmount, withdrawn: 0n };
      a.balances.provider = { claimable: payout.providerAmount, withdrawn: 0n };
      events.push({ name: "AgreementSettled", id, status: a.status, ...payout });
      if (write.method === "resolveDispute")
        events.push({ name: "DisputeResolved", id, outcome: write.outcome });
      else if (write.method !== "approveDeliverable") {
        const reasons = {
          claimDeliveryRefund: 0,
          claimReviewTimeout: 1,
          settleExpiredDispute: 2,
        } as const;
        events.push({ name: "TimeoutSettled", id, reason: reasons[write.method], ...payout });
      }
    }
  }
  return a;
}
