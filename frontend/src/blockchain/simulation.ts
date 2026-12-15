import type { AccordAdapter, Address, Connection, Simulation, Wallet } from "../types/accord";
import { same } from "../utils/agreements";
import { fixtures, sampleHash, startTime, wallets } from "./fixtures";
import { simulateWrite } from "./ledger";

export function createSimulation(): AccordAdapter {
  let now = startTime;
  let records = fixtures();
  let wallet: Wallet = { state: "loading" };
  let pending = false;
  let sequence = 100000n;
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout>;

  function publish(state: Connection) {
    wallet =
      state === "connected"
        ? { state, chainId: 1337n, now, records, account: simulation.account }
        : { state };
    listeners.forEach((listener) => listener());
  }
  function setWallet(state: Connection, account: Address) {
    if (pending) return;
    clearTimeout(timer);
    simulation.account = account;
    if (state !== "connected") return publish(state);
    publish("loading");
    timer = setTimeout(() => publish("connected"), 240);
  }

  const simulation: Simulation = {
    accounts: [...wallets],
    account: wallets[0],
    setWallet,
    outcome: "confirmed",
    advanceDay() {
      if (!pending && wallet.state === "connected") {
        now += 86400n;
        publish("connected");
      }
    },
    draft() {
      const [provider, arbiter] = [wallets[3], wallets[2], wallets[4]].filter(
        (a) => !same(a, simulation.account),
      );
      return {
        title: "Customer reporting portal",
        provider,
        arbiter,
        amount: "2.75",
        deadline: new Date(Number(now + 28n * 86400n) * 1000).toISOString().slice(0, 16),
      };
    },
    examples(record, delivery = false) {
      const code = (record?.id ?? records[0].id + 1n) * 2n + (delivery ? 1n : 0n);
      const digest = sampleHash(code);
      return [
        {
          name: delivery ? "Delivery.zip" : "Service-terms.pdf",
          size: delivery ? 2478160 : 188410,
          digest,
          sample: true,
        },
        { name: "Revised-copy.pdf", size: 194510, digest: sampleHash(code + 50000n), sample: true },
        {
          name: "Unreadable.pdf",
          size: 0,
          digest: "",
          sample: true,
          error: "This sample cannot be read. Select another document.",
        },
      ];
    },
  };
  setWallet("connected", simulation.account);
  return {
    simulation,
    snapshot: () => wallet,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    connect: () => setWallet("connected", simulation.account),
    async send(sender, write, onPending) {
      if (pending || wallet.state !== "connected" || !same(sender, wallet.account))
        return { state: "failed", detail: "Wallet unavailable or another request is pending." };
      const outcome = simulation.outcome;
      simulation.outcome = "confirmed";
      if (outcome === "rejected") return { state: "rejected" };
      pending = true;
      const hash = sampleHash(++sequence);
      try {
        onPending(hash);
        await new Promise((resolve) => setTimeout(resolve, 1050));
        if (outcome === "failed") return { state: "failed", detail: "Simulated network failure." };
        if (outcome === "reverted")
          return {
            state: "reverted",
            hash,
            detail: write.method === "withdraw" ? "WithdrawalFailed" : "InvalidStatus",
          };
        const id = write.method === "createAgreement" ? records[0].id + 1n : write.id;
        const previous = records.find((a) => a.id === id);
        const next = simulateWrite(previous, id, write, sender, now, hash);
        if (write.method === "createAgreement") {
          for (const address of [next.provider, next.arbiter]) {
            if (!simulation.accounts.some((a) => same(a, address))) simulation.accounts.push(address);
          }
        }
        records = previous ? records.map((a) => (a.id === id ? next : a)) : [next, ...records];
        publish("connected");
        return { state: "confirmed", receipt: next.history[next.history.length - 1] };
      } catch (e) {
        return { state: "reverted", hash, detail: e instanceof Error ? e.message : undefined };
      } finally {
        pending = false;
      }
    },
  };
}
