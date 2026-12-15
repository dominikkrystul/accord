import type { Address, AgreementRecord, Digest, Write } from "../types/accord";
import { simulateWrite } from "./ledger";

export const wallets: Address[] = [
  "0xb5F6d4D3bFa358F622B301604b9958A3496E921F",
  "0x9eB1E65Ac89Ff355263dAa846d285563108108E8",
  "0xEb0026df582e7A8BeB465212e4ac31bFdDbc6262",
  "0x2583112866215B8f821F50243006f13d3572eC1a",
  "0x06c7069AA7A6191e4b02Eb548238236e621536cF",
  "0x690bc0D50faB0Df5174d310dbcD67D5779B31653",
  "0x6de292dC67a66Fb9A5D3a294A366Ecd923Ac5961",
  "0x9382028628456A31CeC8Eff863Ba8Ee015d886b2",
  "0x0000000000000000000000000000000000000851",
];

const at = (time: string) => BigInt(Date.parse("2026-12-" + time + "Z") / 1000);
export const startTime = at("15T11:00");

// Deterministic identifiers for display only. No file content or cryptography is involved.
export function sampleHash(code: bigint): Digest {
  const word = (code * 2654435761n).toString(16).padStart(16, "0");
  return `0x${word.repeat(4)}`;
}

const examples = [
  // ID, title, amount in hundredths of test ETH, parties, status, creation, delivery, submission, dispute, resolution, reason, withdrawal
  [128, "Supplier onboarding", 165n, [3, 0, 2], "Created", "15T09:20", "22T16:00"],
  [127, "Billing system upgrade", 240n, [0, 4, 5], "Accepted", "14T10:10", "21T12:00"],
  [126, "Warehouse API integration", 320n, [0, 1, 2], "Submitted", "12T08:15", "18T17:00", "14T14:30"],
  [125, "Inventory migration", 430n, [4, 0, 5], "Funded", "11T10:50", "17T16:00"],
  [
    124,
    "Payroll reconciliation",
    125n,
    [1, 3, 0],
    "Disputed",
    "10T10:10",
    "15T17:00",
    "13T09:10",
    "14T10:00",
  ],
  [
    123,
    "Accessibility audit",
    84n,
    [6, 0, 7],
    "Completed",
    "09T09:55",
    "15T12:00",
    "14T11:40",
    null,
    "15T08:45",
    "Client approval",
  ],
  [
    122,
    "Retail data export",
    55n,
    [0, 3, 2],
    "Refunded",
    "08T13:00",
    "13T12:00",
    null,
    null,
    "13T14:15",
    "Delivery timeout",
    true,
  ],
  [
    121,
    "Customer portal refresh",
    175n,
    [0, 1, 3],
    "Cancelled",
    "08T08:00",
    "16T15:00",
    null,
    null,
    "09T15:00",
  ],
  [
    120,
    "Order tracking module",
    112n,
    [0, 5, 3],
    "Split",
    "07T11:00",
    "14T10:00",
    "09T15:00",
    "10T09:00",
    "13T11:30",
    "Dispute timeout",
    true,
  ],
  [
    119,
    "Booking form localisation",
    65n,
    [5, 0, 1],
    "Completed",
    "06T12:00",
    "12T12:00",
    "08T09:00",
    null,
    "10T10:00",
    "Review timeout",
    true,
  ],
  [
    118,
    "CRM field mapping",
    96n,
    [6, 5, 0],
    "Refunded",
    "05T11:00",
    "12T13:00",
    "08T10:00",
    "09T10:00",
    "11T12:00",
    "Arbiter awarded client",
    true,
  ],
  [
    117,
    "Subscription renewal flow",
    132n,
    [3, 4, 0],
    "Completed",
    "04T08:00",
    "12T13:00",
    "08T08:00",
    "08T14:00",
    "10T11:00",
    "Arbiter awarded provider",
    true,
  ],
  [116, "Catalogue cleanup", 75n, [2, 4, 3], "Funded", "03T09:00", "10T12:00"],
  [115, "Batch invoicing", 49n, [5, 4, 2], "Submitted", "02T09:00", "14T11:00", "12T10:00"],
  [114, "Returns workflow", 105n, [3, 5, 2], "Disputed", "01T10:00", "13T12:00", "10T14:00", "11T09:30"],
] as const;

export function fixtures(): AgreementRecord[] {
  return examples.map(
    ([number, title, units, people, status, start, due, sent, raised, end, reason, paid]) => {
      const id = BigInt(number);
      const [client, provider, arbiter] = people.map((index) => wallets[index]);
      const termsHash = sampleHash(id * 2n);
      const terms = {
        title,
        provider,
        arbiter,
        amount: units * 10n ** 16n,
        termsHash,
        deliveryDeadline: at(due),
      };
      const created = at(start);
      let record = simulateWrite(
        undefined,
        id,
        { method: "createAgreement", terms },
        client,
        created,
        sampleHash(id * 100n),
      );
      function apply(write: Write, account: Address, time: bigint) {
        record = simulateWrite(
          record,
          id,
          write,
          account,
          time,
          sampleHash(id * 100n + BigInt(record.history.length)),
        );
      }
      if (status !== "Created" && status !== "Cancelled")
        apply(
          { method: "acceptAgreement", id, expectedTermsHash: termsHash },
          provider,
          id === 127n ? at("15T10:05") : created + 3600n,
        );
      if (status !== "Created" && status !== "Accepted" && status !== "Cancelled")
        apply({ method: "fundAgreement", id, value: terms.amount }, client, created + 7200n);
      if (sent)
        apply(
          { method: "submitDeliverable", id, deliverableHash: sampleHash(id * 2n + 1n) },
          provider,
          at(sent),
        );
      if (raised) apply({ method: "raiseDispute", id }, client, at(raised));
      if (end) {
        const time = at(end);
        switch (reason) {
          case "Client approval":
            apply({ method: "approveDeliverable", id }, client, time);
            break;
          case "Arbiter awarded client":
          case "Arbiter awarded provider":
            apply(
              { method: "resolveDispute", id, outcome: reason === "Arbiter awarded client" ? 0 : 1 },
              arbiter,
              time,
            );
            break;
          case "Delivery timeout":
            apply({ method: "claimDeliveryRefund", id }, wallets[7], time);
            break;
          case "Review timeout":
            apply({ method: "claimReviewTimeout", id }, wallets[7], time);
            break;
          case "Dispute timeout":
            apply({ method: "settleExpiredDispute", id }, wallets[7], time);
            break;
          default:
            apply({ method: "cancelAgreement", id }, client, time);
        }
        if (paid && record.balances.client.claimable)
          apply({ method: "withdraw", id }, client, time + 3600n);
        if (paid && record.balances.provider.claimable)
          apply({ method: "withdraw", id }, provider, time + 7200n);
      }
      if (record.status !== status) throw Error("Incorrect fixture for #" + id);
      return record;
    },
  );
}
