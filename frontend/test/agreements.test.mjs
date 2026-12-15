import { after, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const vite = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const {
  fixtures,
  wallets,
  sampleHash,
  startTime: now,
} = await vite.ssrLoadModule("/src/blockchain/fixtures.ts");
const { simulateWrite } = await vite.ssrLoadModule("/src/blockchain/ledger.ts");
const { statuses } = await vite.ssrLoadModule("/src/types/accord.ts");
const {
  actionNames,
  allocation,
  eligible,
  claim,
  cutoff,
  maxUint,
  money,
  parseAmount,
  roleOf,
  settlementReason,
  summarize,
  validateTerms,
  zeroHash,
} = await vite.ssrLoadModule("/src/utils/agreements.ts");

const records = fixtures();
const get = (id) => records.find((a) => a.id === id);
const [account] = wallets;
function reconcile(a) {
  const { deposited, locked } = a.escrow;
  const { client, provider } = a.balances;
  assert.equal(
    deposited,
    locked + client.claimable + client.withdrawn + provider.claimable + provider.withdrawn,
  );
}
function write(a, method, sender, at = now, params = {}) {
  const result = simulateWrite(a, a.id, { method, id: a.id, ...params }, sender, at, sampleHash(800n));
  reconcile(result);
  return result;
}

test("Exact ETH conversion includes 1 wei, unsafe integers and the uint256 limit", () => {
  for (const value of [1n, 101n, 9007199254740993n, 10n ** 18n, maxUint]) {
    assert.equal(parseAmount(money(value).replaceAll(",", "")), value);
  }
  assert.equal(money(3200000000000000000n), "3.20");
  for (const malformed of [
    "",
    "-1",
    "1e2",
    "0",
    "1.0000000000000000001",
    "0x10",
    money(maxUint + 1n).replaceAll(",", ""),
  ]) {
    assert.equal(parseAmount(malformed), 0n);
  }
});

test("The initial snapshot covers every state, all events and six distinct settlement reasons", () => {
  assert.deepEqual(new Set(records.map((a) => a.status)), new Set(statuses));
  const reasons = new Set(),
    events = new Set();
  for (const a of records) {
    reconcile(a);
    assert.equal(new Set([a.client, a.provider, a.arbiter]).size, 3);
    for (const tx of a.history)
      for (const event of tx.events) {
        assert.equal(event.id, a.id);
        events.add(event.name);
        if (event.name === "AgreementSettled") reasons.add(settlementReason(tx, a.id));
      }
  }
  assert.equal(events.size, 10);
  assert.equal(reasons.size, 6);
  assert.ok(!reasons.has("Reason unavailable"));
  assert.equal(
    settlementReason({ ...get(123n).history.at(-1), complete: false }, 123n),
    "Reason unavailable",
  );
});

test("Assigned custody and wallet claims use different ledgers", () => {
  const summary = summarize({ records, account, now });
  assert.equal(summary.custody, 8750000000000000000n);
  assert.equal(summary.available, 840000000000000000n);
  assert.deepEqual(
    summary.attention.map((a) => a.id),
    [126n, 124n, 125n, 127n, 128n],
  );
  assert.equal(summarize({ records, account: wallets[8], now }).assigned.length, 0);
  assert.equal(claim(get(120n), "client"), 0n);
  assert.equal(get(120n).balances.client.withdrawn, 560000000000000000n);
});

test("Every active state enforces caller and exact deadline, including permissionless timeouts", () => {
  const cases = [
    [128n, { provider: ["acceptAgreement"], client: ["cancelAgreement"] }],
    [127n, { client: ["fundAgreement", "cancelAgreement"] }],
    [125n, { provider: ["submitDeliverable"] }, "claimDeliveryRefund"],
    [126n, { client: ["approveDeliverable", "raiseDispute"] }, "claimReviewTimeout"],
    [124n, { arbiter: ["resolveDispute"] }, "settleExpiredDispute"],
  ];
  const seen = new Set(["withdraw"]);
  for (const [id, allowed, timeout] of cases) {
    const a = get(id);
    const end = cutoff(a).at;
    for (const role of ["client", "provider", "arbiter", "observer"]) {
      const active = eligible(a, role, end - 1n);
      assert.deepEqual(active, allowed[role] ?? []);
      const expired = timeout ? [timeout] : role === "client" ? ["cancelAgreement"] : [];
      for (const at of [end, end + 1n]) assert.deepEqual(eligible(a, role, at), expired);
      for (const action of [...active, ...expired]) seen.add(action);
    }
  }
  assert.deepEqual(seen, new Set(Object.keys(actionNames)));
  for (const a of records.filter((a) => !cutoff(a))) {
    for (const role of ["client", "provider", "arbiter", "observer"])
      assert.deepEqual(eligible(a, role, now), a.id === 123n && role === "provider" ? ["withdraw"] : []);
  }
});

test("Creation rejects missing fields, repeated addresses, zero values and past deadlines", () => {
  const a = get(126n);
  assert.deepEqual(validateTerms(a, a.client, now), {});
  for (const [key, value] of Object.entries({
    title: " ",
    amount: 0n,
    provider: "0x" + "0".repeat(40),
    arbiter: "0x123",
    deliveryDeadline: now,
    termsHash: zeroHash,
  })) {
    assert.ok(validateTerms({ ...a, [key]: value }, a.client, now)[key]);
  }
  assert.ok(validateTerms({ ...a, arbiter: a.provider.toLowerCase() }, a.client, now).arbiter);
  assert.ok(validateTerms({ ...a, provider: a.client.toLowerCase() }, a.client, now).provider);
});

test("Invalid writes leave the original snapshot untouched", () => {
  const before = structuredClone(records);
  assert.throws(() => write(get(128n), "acceptAgreement", account, now, { expectedTermsHash: zeroHash }));
  assert.throws(() => write(get(127n), "fundAgreement", account, now, { value: 1n }));
  assert.throws(() => write(get(125n), "submitDeliverable", account, now, { deliverableHash: zeroHash }));
  assert.throws(() => write(get(124n), "resolveDispute", account, now, { outcome: 2 }));
  assert.throws(() => write(get(123n), "withdraw", wallets[8]));
  assert.deepEqual(records, before);
});

test("Approval, arbitration and public timeouts settle once, with independent withdrawals", () => {
  for (const [id, method, sender, params, status] of [
    [126n, "approveDeliverable", account, {}, "Completed"],
    [124n, "resolveDispute", account, { outcome: 0 }, "Refunded"],
    [124n, "resolveDispute", account, { outcome: 1 }, "Completed"],
    [116n, "claimDeliveryRefund", account, {}, "Refunded"],
    [115n, "claimReviewTimeout", account, {}, "Completed"],
    [114n, "settleExpiredDispute", account, {}, "Split"],
  ]) {
    let a = write(get(id), method, sender, now, params);
    assert.equal(a.status, status);
    assert.equal(a.escrow.locked, 0n);
    assert.throws(() => write(a, method, sender, now, params));
    for (const recipient of [a.provider, a.client]) {
      const role = roleOf(a, recipient);
      const expected =
        status === "Split"
          ? a.amount / 2n
          : (status === "Refunded") === (role === "client")
            ? a.amount
            : 0n;
      assert.equal(claim(a, role), expected);
      if (expected) {
        a = write(a, "withdraw", recipient);
        assert.equal(a.status, status);
        assert.equal(a.balances[role].withdrawn, expected);
        assert.throws(() => write(a, "withdraw", recipient));
      }
    }
  }
});

test("Split allocates every odd wei to the provider, including a one-wei deposit", () => {
  for (const lock of [1n, 100n, 101n, 9007199254740993n, maxUint]) {
    const split = allocation(lock, { id: 1n, method: "settleExpiredDispute" });
    assert.equal(split.clientAmount, lock / 2n);
    assert.equal(split.providerAmount, (lock + 1n) / 2n);
  }
});

test("Document samples are independent of the registered value", async () => {
  const { createSimulation } = await vite.ssrLoadModule("/src/blockchain/simulation.ts");
  const simulation = createSimulation().simulation;
  const a = get(126n);
  const [original, revision] = simulation.examples(a);
  assert.equal(original.digest, a.termsHash);
  assert.notEqual(original.digest, revision.digest);
  assert.equal(simulation.examples({ ...a, termsHash: revision.digest })[0].digest, original.digest);
  assert.notEqual(simulation.examples(a, true)[0].digest, original.digest);
});
