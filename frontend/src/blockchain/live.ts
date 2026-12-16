import { keccak256 } from "web3-utils";
import type { AccordAdapter, Address, Digest, Transaction, Wallet, Write } from "../types/accord";
import { createContract, expectedEvents, transactionDetail } from "./contract";
import { decodeBlock, DeploymentError, readDeployment, verifyDeployment, type Deployment } from "./deployment";
import { loadPending, storePending, type Pending } from "./pending";
import { accounts, chainId, errorCode, hash, hex, localRpc, quantity, rpc, rpcUrl, type Provider } from "./rpc";

type Result = Exclude<Transaction, { state: "pending" }>;
type Head = Awaited<ReturnType<ReturnType<typeof createContract>["getBlock"]>>;

export function createLive(): AccordAdapter {
  let wallet: Wallet = { state: "loading" };
  let result: Transaction | undefined;
  let provider: Provider | undefined;
  let config: Deployment | undefined;
  let target: bigint | undefined;
  let activity = false;
  let generation = 0;
  let reading = false;
  let signing = false;
  let connecting = false;
  let knownHead: Digest | undefined;
  let stopProvider: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();

  function publish(next: Wallet = wallet) {
    wallet = { ...next, transaction: result };
    listeners.forEach((listener) => listener());
  }

  function setTransaction(transaction: Transaction) {
    result = transaction;
    publish();
  }

  function invalidate() {
    generation++;
    knownHead = undefined;
    publish({ state: "loading" });
  }

  async function confirm(entry: Pending, deployment: Deployment, candidate = entry.hash): Promise<Result | undefined> {
    if (!candidate || entry.deployment !== deployment.blockHash) return;
    const mined = await createContract(deployment).receipt(candidate);
    if (!mined) return;
    if (mined.receipt.sender !== entry.sender || mined.inputHash !== entry.inputHash ||
        mined.value !== BigInt(entry.value)) throw new Error("This hash does not match the saved wallet request.");
    if (!mined.success) return {
      state: "reverted", hash: candidate,
      detail: entry.method === "withdraw"
        ? "The withdrawal reverted. Check the existing claim and try again if it is still available."
        : "The transaction reverted on Ganache. Review the current agreement state and deadline.",
    };
    if (!mined.receipt.events.some((event) =>
      event.name === expectedEvents[entry.method] && (entry.id === undefined || event.id === BigInt(entry.id)),
    )) throw new Error("The mined transaction did not contain the expected Accord event.");
    return { state: "confirmed", receipt: mined.receipt };
  }

  async function reconcile(candidate?: Digest) {
    const deployment = config;
    if (signing || !deployment) return "Restore the local deployment and wait for any open wallet confirmation.";
    if (!navigator.locks) return "The browser transaction lock is unavailable.";
    return navigator.locks.request("accord.wallet-signing", { ifAvailable: true }, async (lock) => {
      if (!lock) return "A wallet request is open in another tab.";
      try {
        const entry = loadPending(deployment.blockHash);
        if (!entry) return "No unresolved transaction is saved.";
        if (entry.deployment !== deployment.blockHash) return "The saved request belongs to a different deployment.";
      const actual = await confirm(entry, deployment, candidate);
        if (!actual) {
          setTransaction({ state: "unknown", hash: entry.hash, detail: "Ganache has not returned a matching receipt. Check MetaMask Activity before any retry." });
          return "No matching receipt is available yet.";
        }
        const current = loadPending(deployment.blockHash);
        if (current?.inputHash !== entry.inputHash || current.deployment !== entry.deployment) return;
        storePending(deployment.blockHash);
        knownHead = undefined;
        setTransaction(actual);
      } catch (error) {
        if (candidate) return transactionDetail(error, deployment);
        setTransaction({ state: "unknown", hash: result && "hash" in result ? result.hash : undefined,
          detail: "Accord could not reconcile the saved request. Check MetaMask Activity and the local network." });
      }
    });
  }

  async function refresh() {
    const selected = provider;
    const ticket = generation;
    if (!selected || !listeners.size || reading) return;
    reading = true;
    try {
      const [chain, permitted] = await Promise.all([
        rpc(selected, "eth_chainId"), rpc(selected, "eth_accounts"),
      ]);
      if (ticket !== generation) return;
      const [account] = accounts(permitted);
      if (!account) return publish({ state: "disconnected" });
      if (quantity(chain) !== chainId) return publish({ state: "wrongNetwork" });
      if (wallet.state === "connected" && wallet.account !== account) invalidate();
      if (ticket !== generation) return;

      const current = config ?? await readDeployment();
      const contract = createContract(current);
      const head = await contract.getBlock();
      if (head.number < current.blockNumber) {
        throw new DeploymentError("Ganache was reset. Run npm run deploy and retry.");
      }
      if (knownHead === head.hash && wallet.state === "connected" && wallet.target === target) {
        if (!signing && result?.state === "unknown") await reconcile();
        return;
      }
      await verifyDeployment(localRpc, current);
      await verifyWalletBlock(selected, current.blockNumber, current.blockHash);
      if (ticket !== generation) return;
      config = current;
      if (!signing) {
        try {
          if (loadPending(current.blockHash)) await reconcile();
          else if (result?.state === "unknown") result = undefined;
        } catch {
          setTransaction({ state: "unknown", detail: "The saved request cannot be read. Check MetaMask Activity before clearing site data." });
        }
      }
      const readingTarget = target;
      const data = await contract.snapshot(account, readingTarget, activity, head);
      if (ticket !== generation) return;
      knownHead = head.hash;
      publish({ state: "connected", account, chainId, now: head.timestamp, target: readingTarget, ...data });
    } catch (error) {
      if (ticket === generation) {
        knownHead = undefined;
        const state = error instanceof DeploymentError ? "deploymentError" : "networkError";
        publish({ state, detail: transactionDetail(error, config) });
      }
    } finally {
      reading = false;
      if (ticket !== generation) void refresh();
    }
  }

  async function verifyWalletBlock(selected: Provider, number: bigint, expected: Digest) {
    try {
      const block = decodeBlock(await rpc(selected, "eth_getBlockByNumber", [hex(number), false]), number);
      if (block.hash === expected) return;
    } catch {
      // A wallet on an unrelated chain may not have this block.
    }
    throw new DeploymentError("MetaMask is connected to a different chain instance. Select the local Ganache network and retry.");
  }

  function useProvider(next: Provider) {
    if (next === provider) return;
    stopProvider?.();
    provider = next;
    const changes = () => {
      invalidate();
      void refresh();
    };
    const disconnect = () => {
      generation++;
      knownHead = undefined;
      publish({ state: "disconnected", detail: "MetaMask lost its network connection. Check the network, then retry." });
    };
    const events = ["accountsChanged", "chainChanged", "connect"];
    events.forEach((event) => next.on?.(event, changes));
    next.on?.("disconnect", disconnect);
    stopProvider = () => {
      events.forEach((event) => next.removeListener?.(event, changes));
      next.removeListener?.("disconnect", disconnect);
    };
    changes();
  }

  function start() {
    if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)) {
      publish({ state: "networkError", detail: "Open Accord from its local loopback URL." });
      return;
    }
    const injected = window as Window & { ethereum?: Provider };
    const announcement = (event: Event) => {
      const info = (event as CustomEvent<{ info?: { rdns?: string }; provider?: Provider }>).detail;
      if (info?.info?.rdns === "io.metamask" && typeof info.provider?.request === "function") {
        useProvider(info.provider);
      }
    };
    window.addEventListener("eip6963:announceProvider", announcement);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    if (!provider && injected.ethereum?.isMetaMask && typeof injected.ethereum.request === "function") useProvider(injected.ethereum);
    if (!provider) publish({ state: "missing" });
    timer = setInterval(() => void refresh(), 5000);
    return () => window.removeEventListener("eip6963:announceProvider", announcement);
  }
  let stopDiscovery: (() => void) | undefined;

  async function walletAction(switching: boolean) {
    const selected = provider;
    if (!selected || connecting) return;
    connecting = true;
    try {
      if (switching) {
        const chain = { chainId: hex(chainId) };
        try {
          await selected.request({ method: "wallet_switchEthereumChain", params: [chain] });
        } catch (error) {
          if (errorCode(error) !== 4902) throw error;
          await selected.request({ method: "wallet_addEthereumChain", params: [{
            ...chain, chainName: "Accord Local Ganache", rpcUrls: [rpcUrl],
            nativeCurrency: { name: "Test Ether", symbol: "ETH", decimals: 18 },
          }] });
          if (quantity(await rpc(selected, "eth_chainId")) !== chainId) {
            await selected.request({ method: "wallet_switchEthereumChain", params: [chain] });
          }
        }
      } else {
        await selected.request({ method: "eth_requestAccounts" });
      }
      invalidate();
      await refresh();
    } catch (error) {
      if (provider !== selected) return;
      const detail = errorCode(error) === 4001
        ? "MetaMask request declined. You can try again when ready."
        : switching
          ? "Add or select chain 1337 with RPC 127.0.0.1:8545 in MetaMask, then retry."
          : "Open MetaMask, unlock it and approve the connection.";
      publish({ state: switching ? "wrongNetwork" : "disconnected", detail });
    } finally {
      connecting = false;
    }
  }

  async function send(sender: Address, write: Write, onPending: (digest: Digest) => void): Promise<Result> {
    const selected = provider;
    const deployment = config;
    const ticket = generation;
    let entry: Pending | undefined;
    if (!selected || !deployment || wallet.state !== "connected" || signing || !navigator.locks) {
      return { state: "failed", detail: "The local wallet or browser transaction lock is unavailable." };
    }
    signing = true;
    try {
      return await navigator.locks.request("accord.wallet-signing", { ifAvailable: true }, async (lock): Promise<Result> => {
        if (!lock || loadPending(deployment.blockHash)) return { state: "failed", detail: "Resolve the previous wallet request before sending another." };
        const contract = createContract(deployment);
        const head = await contract.getBlock();
        const check = async (reference: Head) => {
          const [chain, list] = await Promise.all([rpc(selected, "eth_chainId"), rpc(selected, "eth_accounts")]);
          if (quantity(chain) !== chainId || accounts(list)[0] !== sender || ticket !== generation) {
            throw new Error("The MetaMask account or network changed. Review the action again.");
          }
          await verifyWalletBlock(selected, reference.number, reference.hash);
          if (ticket !== generation) throw new Error("The MetaMask account or network changed. Review the action again.");
        };
        await verifyDeployment(localRpc, deployment);
        await check(head);
        const tx = await contract.prepare(sender, write, head);
        await check(head);
        const request: Pending = {
          deployment: deployment.blockHash, sender, inputHash: hash(keccak256(tx.data)), method: write.method,
          value: String(BigInt(tx.value)), id: write.method === "createAgreement" ? undefined : String(write.id),
        };
        storePending(deployment.blockHash, request);
        entry = request;
        setTransaction({ state: "pending" });
        let raw: unknown;
        try {
          raw = await selected.request({ method: "eth_sendTransaction", params: [tx] });
        } catch (error) {
          if (errorCode(error) === 4001 || errorCode(error) === 4100) {
            storePending(deployment.blockHash);
            entry = undefined;
            const denied: Result = errorCode(error) === 4001 ? { state: "rejected" }
              : { state: "failed", detail: "Connect the selected account in MetaMask." };
            setTransaction(denied);
            return denied;
          }
          throw error;
        }
        const digest = hash(raw);
        entry = { ...entry, hash: digest };
        storePending(deployment.blockHash, entry);
        setTransaction({ state: "pending", hash: digest });
        onPending(digest);
        for (let attempt = 0; attempt < 5; attempt++) {
          const final = await confirm(entry, deployment);
          if (final) {
            storePending(deployment.blockHash);
            setTransaction(final);
            return final;
          }
          if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 1200));
        }
        throw new Error("The transaction was submitted and the receipt has not arrived.");
      });
    } catch (error) {
      const detail = transactionDetail(error, deployment);
      const failure: Result = entry
        ? { state: "unknown", hash: entry.hash, detail }
        : { state: "failed", detail };
      setTransaction(failure);
      return failure;
    } finally {
      signing = false;
      knownHead = undefined;
      void refresh();
    }
  }

  return {
    snapshot: () => wallet,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        stopDiscovery = start();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        generation++;
        knownHead = undefined;
        clearInterval(timer);
        stopDiscovery?.();
        stopProvider?.();
        provider = undefined;
      };
    },
    connect: () => { void walletAction(false); },
    switchNetwork: () => { void walletAction(true); },
    retry() {
      config = undefined;
      if (!provider) return location.reload();
      invalidate();
      void refresh();
    },
    select(id, showActivity) {
      if (target === id && activity === showActivity) return;
      target = id;
      activity = showActivity;
      generation++;
      knownHead = undefined;
      void refresh();
    },
    async reconcile(input) {
      try {
        const issue = await reconcile(hash(input.trim()));
        if (!issue) void refresh();
        return issue;
      } catch {
        return "Enter a transaction hash with 0x and 64 hexadecimal digits.";
      }
    },
    send,
  };
}
