// A fixed illustration of the account on 15 December 2026 at 11:00 UTC.
// Every identifier, timestamp, digest and amount here is fictional.
export const wallets = [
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
export const me = wallets[0];
export const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-4);
export const roles = ["Client", "Service provider", "Arbiter"];
export const states = [
  "Created",
  "Accepted",
  "Funded",
  "Submitted",
  "Disputed",
  "Completed",
  "Refunded",
  "Cancelled",
  "Split",
];
export const now = Date.parse("2026-12-15T11:00Z");
const day = 86400000;
const at = (time: string) => Date.parse("2026-12-" + time + "Z");
export function date(time: number, format: "day" | "time" | "full" = "day") {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...(format === "time" ? {} : { day: "numeric", month: "short" }),
    ...(format === "day" ? {} : { hour: "2-digit", minute: "2-digit" }),
    ...(format === "full" ? { year: "numeric" } : {}),
  }).format(time);
}
const weiPerUnit = 10n ** 18n;
export function money(wei: bigint) {
  const fraction = (wei % weiPerUnit).toString().padStart(18, "0").replace(/0+$/, "").padEnd(2, "0");
  return (wei / weiPerUnit).toLocaleString("en-GB") + "." + fraction;
}
export const sampleHash = (code: number) =>
  "0x" +
  ((code * 2654435761) % 2 ** 32).toString(16).padStart(8, "0") +
  "b97ed17ace83a00b386dac54fe585d2e61385dac881d2be" +
  code.toString(16).padStart(9, "0");
export const files = ["Service-terms.pdf", "Delivery.zip", "Revised-copy.pdf"];

const examples = [
  // ID, title, amount in hundredths of test ETH, parties, status, creation, delivery, submission, dispute, resolution, reason, withdrawal
  [128, "Supplier onboarding", 165, [3, 0, 2], "Created", "15T09:20", "22T16:00"],
  [127, "Billing system upgrade", 240, [0, 4, 5], "Accepted", "14T10:10", "21T12:00"],
  [126, "Warehouse API integration", 320, [0, 1, 2], "Submitted", "12T08:15", "18T17:00", "14T14:30"],
  [125, "Inventory migration", 430, [4, 0, 5], "Funded", "11T10:50", "17T16:00"],
  [
    124,
    "Payroll reconciliation",
    125,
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
    84,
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
    55,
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
    175,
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
    112,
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
    65,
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
    96,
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
    132,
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
  [116, "Catalogue cleanup", 75, [2, 4, 3], "Funded", "03T09:00", "10T12:00"],
  [115, "Batch invoicing", 49, [5, 4, 2], "Submitted", "02T09:00", "14T11:00", "12T10:00"],
  [114, "Returns workflow", 105, [3, 5, 2], "Disputed", "01T10:00", "13T12:00", "10T14:00", "11T09:30"],
] as const;

export const records = examples.map(
  ([id, title, units, people, status, start, due, sent, raised, end, reason, paid]) => {
    const parties = people.map((index) => wallets[index]);
    const role = roles[parties.indexOf(me)] ?? "Observer";
    const amount = (BigInt(units) * weiPerUnit) / 100n;
    const created = at(start),
      delivery = at(due);
    const submitted = sent ? at(sent) : 0,
      disputed = raised ? at(raised) : 0;
    const review = submitted ? submitted + 2 * day : 0,
      decision = disputed ? disputed + 3 * day : 0;
    const deadline = decision || review || delivery;
    const terminal = !!end,
      expired = !end && now >= deadline;
    const deposited = ["Created", "Accepted", "Cancelled"].includes(status) ? 0n : amount;
    const locked = terminal ? 0n : deposited;
    const client = status === "Refunded" ? amount : status === "Split" ? amount / 2n : 0n;
    const provider = deposited - locked - client;
    const shares = [client, provider].map((sum) => ({
      claim: paid ? 0n : sum,
      withdrawn: paid ? sum : 0n,
    }));
    const mine = shares[parties.indexOf(me)]?.claim ?? 0n;
    const actions: string[] = [];
    if (mine) actions.push("Withdraw");
    if (!terminal) {
      if (status === "Created" && role === "Service provider" && !expired) actions.push("Accept terms");
      if (status === "Accepted" && role === "Client" && !expired) actions.push("Fund escrow");
      if (["Created", "Accepted"].includes(status) && role === "Client") actions.push("Cancel agreement");
      if (status === "Funded") {
        if (expired) actions.push("Trigger refund");
        else if (role === "Service provider") actions.push("Submit delivery");
      }
      if (status === "Submitted") {
        if (expired) actions.push("Settle review");
        else if (role === "Client") actions.push("Approve delivery", "Raise dispute");
      }
      if (status === "Disputed") {
        if (expired) actions.push("Settle split");
        else if (role === "Arbiter") actions.push("Award client", "Award provider");
      }
    }
    const history: { id: number; title: string; when: number; event: string; actor: string; tx: string }[] =
      [];
    function event(when: number, label: string, actor: number) {
      history.push({
        id,
        title,
        when,
        event: label,
        actor: parties[actor] ?? wallets[7],
        tx: sampleHash(id * 1000 + history.length),
      });
    }
    event(created, "Agreement created", 0);
    if (!["Created", "Cancelled"].includes(status))
      event(id === 127 ? at("15T10:05") : created + 3600000, "Terms accepted", 1);
    if (deposited) event(created + 7200000, "Escrow funded", 0);
    if (submitted) event(submitted, "Delivery registered", 1);
    if (disputed) event(disputed, "Dispute raised", 0);
    if (end)
      event(
        at(end),
        reason ? "Settled · " + reason : "Agreement cancelled",
        !reason || reason === "Client approval" ? 0 : reason.startsWith("Arbiter") ? 2 : 3,
      );
    if (end && paid)
      shares.forEach((share, i) => {
        if (share.withdrawn)
          event(at(end) + (i + 1) * 3600000, roles[i] + " withdrew " + money(share.withdrawn) + " ETH", i);
      });
    const task =
      actions[0] === "Approve delivery"
        ? "Review delivery"
        : actions[0] === "Award client"
          ? "Resolve dispute"
          : actions[0] || "View record";
    return {
      id,
      title,
      role,
      parties,
      amount,
      status,
      delivery,
      review,
      decision,
      deadline,
      terminal,
      expired,
      reason,
      deposited,
      locked,
      shares,
      mine,
      actions,
      history,
      task,
      terms: sampleHash(id * 2),
      deliverable: submitted ? sampleHash(id * 2 + 1) : "",
    };
  },
);
export type Agreement = (typeof records)[number];
export const mine = records.filter((a) => a.role !== "Observer");
export const upcoming = mine
  .filter((a) => !a.terminal && a.actions.length)
  .sort((a, b) => a.deadline - b.deadline);
export const activity = mine.flatMap((a) => a.history).sort((a, b) => b.when - a.when);
export const locked = mine.reduce((sum, a) => sum + a.locked, 0n);
export const claimable = mine.reduce((sum, a) => sum + a.mine, 0n);
