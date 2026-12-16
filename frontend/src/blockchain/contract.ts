import { decodeLog, decodeParameters, encodeEventSignature, encodeFunctionCall, encodeFunctionSignature } from "web3-eth-abi";
import type { types } from "web3";
import { keccak256 } from "web3-utils";
import {
  statuses, type Address, type Agreement, type AgreementRecord, type ContractEvent,
  type Digest, type Outcome, type Receipt, type TimeoutReason, type Write,
} from "../types/accord";
import { eligible, maxTitleBytes, roleOf, same, validDigest, validateTerms } from "../utils/agreements";
import { decodeBlock, type Deployment } from "./deployment";
import {
  address, bytes, errorCode, hash, hex, invalid, localRpc, mapBounded, object, quantity, rpc, time, uint,
} from "./rpc";

export const discoveryLimit = 32;
const historyWindow = 2048n;
const historyPage = 256n;
const historyLimit = 64;
export const expectedEvents = {
  createAgreement: "AgreementCreated",
  acceptAgreement: "AgreementAccepted",
  cancelAgreement: "AgreementCancelled",
  fundAgreement: "AgreementFunded",
  submitDeliverable: "DeliverableSubmitted",
  approveDeliverable: "AgreementSettled",
  raiseDispute: "DisputeRaised",
  resolveDispute: "DisputeResolved",
  claimDeliveryRefund: "TimeoutSettled",
  claimReviewTimeout: "TimeoutSettled",
  settleExpiredDispute: "TimeoutSettled",
  withdraw: "FundsWithdrawn",
} satisfies Record<Write["method"], ContractEvent["name"]>;

const errorMessages: Record<string, string> = {
  AgreementNotFound: "No agreement exists at that ID.",
  InvalidStatus: "The agreement changed state. Open it again to review the available actions.",
  OnlyClient: "Select the client’s wallet in MetaMask.",
  OnlyProvider: "Select the provider’s wallet in MetaMask.",
  OnlyArbiter: "Select the arbiter’s wallet in MetaMask.",
  DeliveryDeadlineReached: "The delivery deadline has passed. Review the available timeout action.",
  ReviewDeadlineReached: "The review deadline has passed. Review the available timeout action.",
  DisputeDeadlineReached: "The decision deadline has passed. Review the available timeout action.",
  DeadlineNotReached: "The deadline has not passed on Ganache yet.",
  InvalidFundingAmount: "Send exactly the agreed amount in wei.",
  TermsHashMismatch: "Choose the terms file that matches the registered digest.",
  NothingToWithdraw: "This wallet has no claim left to withdraw.",
  WithdrawalFailed: "The recipient rejected the ETH transfer. The claim remains available.",
};

function revertSelector(value: unknown, depth = 0): string | undefined {
  if (typeof value === "string" && /^0x[a-f\d]{8}$/i.test(value)) return value.toLowerCase();
  if (!value || typeof value !== "object" || depth === 4) return;
  const record = value as Record<string, unknown>;
  for (const key of ["data", "result", "originalError", "cause", "error"]) {
    const result = revertSelector(record[key], depth + 1);
    if (result) return result;
  }
}

export function transactionDetail(error: unknown, config?: Deployment) {
  const selector = revertSelector(error);
  if (selector) {
    const entry = config?.abi.find((item) =>
      item.type === "error" && "name" in item && encodeFunctionSignature(item.name + "()") === selector);
    if (entry && "name" in entry) return errorMessages[entry.name] ?? "Contract rejected the action (" + entry.name + ").";
  }
  const message = error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message.slice(0, 2048) : "";
  if (/insufficient funds|insufficient balance/i.test(message)) return "This wallet needs more test ETH for the value and gas.";
  if (error instanceof Error) return error.message.slice(0, 240);
  if (errorCode(error) === 4100) return "Connect the selected account in MetaMask.";
  return "The local RPC request failed. Check Ganache and the selected network.";
}

export function decodeEvent(event: types.AbiEventFragment, topics: Digest[], data: unknown): ContractEvent {
  const inputs = event.inputs ?? [];
  const indexed = inputs.filter((input) => input.indexed).length;
  if (topics.length !== indexed + 1) invalid();
  const size = (inputs.length - indexed) * 32;
  const value = decodeLog(inputs, bytes(data, size, size), topics.slice(1));
  const id = uint(value.id);
  if (id === 0n) invalid();
  const amount = () => uint(value.amount);
  const allocation = () => ({ clientAmount: uint(value.clientAmount), providerAmount: uint(value.providerAmount) });
  const name = event.name;
  switch (name) {
    case "AgreementCreated":
      return { name, id, client: address(value.client), provider: address(value.provider), arbiter: address(value.arbiter) };
    case "AgreementAccepted":
      return { name, id, provider: address(value.provider) };
    case "AgreementCancelled":
      return { name, id, client: address(value.client) };
    case "AgreementFunded":
      return { name, id, client: address(value.client), amount: amount() };
    case "DeliverableSubmitted":
      return { name, id, deliverableHash: hash(value.deliverableHash), reviewDeadline: time(value.reviewDeadline) };
    case "DisputeRaised":
      return { name, id, disputeDeadline: time(value.disputeDeadline) };
    case "DisputeResolved":
      return { name, id, outcome: Number(uint(value.outcome, 1n)) as Outcome };
    case "TimeoutSettled":
      return { name, id, reason: Number(uint(value.reason, 2n)) as TimeoutReason, ...allocation() };
    case "AgreementSettled": {
      const status = statuses[Number(uint(value.status, 8n))];
      if (status !== "Completed" && status !== "Refunded" && status !== "Split") invalid();
      return { name, id, status, ...allocation() };
    }
    case "FundsWithdrawn":
      return { name, id, recipient: address(value.recipient), amount: amount() };
    default:
      return invalid();
  }
}

function decodeAgreement(raw: Record<string, unknown>, id: bigint): Agreement {
  if (uint(raw.id) !== id || typeof raw.title !== "string" || !raw.title.length ||
      new TextEncoder().encode(raw.title).length > maxTitleBytes) invalid();
  const client = address(raw.client);
  const provider = address(raw.provider);
  const arbiter = address(raw.arbiter);
  const termsHash = hash(raw.termsHash);
  const amount = uint(raw.amount);
  if (new Set([client, provider, arbiter]).size !== 3 || !validDigest(termsHash) || amount === 0n) invalid();
  return {
    id, title: raw.title, client, provider, arbiter, amount, termsHash,
    deliverableHash: hash(raw.deliverableHash),
    deliveryDeadline: uint(raw.deliveryDeadline),
    reviewDeadline: time(raw.reviewDeadline),
    disputeDeadline: time(raw.disputeDeadline),
    status: statuses[Number(uint(raw.status, 8n))],
  };
}

export function createContract(config: Deployment) {
  const callRpc = (method: string, params: unknown[]) => rpc(localRpc, method, params);
  const methods = new Map(config.abi.filter((item): item is types.AbiFunctionFragment => item.type === "function")
    .map((item) => [item.name, item]));
  const events = new Map(config.abi.filter((item): item is types.AbiEventFragment => item.type === "event")
    .map((item) => [encodeEventSignature(item).toLowerCase(), item]));

  async function read(name: string, args: unknown[], at: bigint) {
    const method = methods.get(name)!;
    const data = encodeFunctionCall(method, args);
    const result = await callRpc("eth_call", [{ to: config.address, data }, hex(at)]);
    const size = (method.outputs?.length ?? 0) * 32;
    if (name !== "getAgreement") return decodeParameters(method.outputs ?? [], bytes(result, size, size));
    // One dynamic tuple with twelve fields, one title and no arrays.
    const encoded = bytes(result, 448 + maxTitleBytes);
    const word = (index: number) => BigInt("0x" + encoded.slice(2 + index * 64, 2 + (index + 1) * 64));
    if (encoded.length < 898 || word(0) !== 32n || word(2) !== 384n) invalid();
    const titleSize = uint(word(13), BigInt(maxTitleBytes));
    if (encoded.length !== 2 + Number(448n + (titleSize + 31n) / 32n * 32n) * 2) invalid();
    return decodeParameters(method.outputs ?? [], encoded);
  }

  async function getAgreement(id: bigint, at: bigint) {
    return decodeAgreement(object((await read("getAgreement", [id], at))[0]), id);
  }

  async function accounting(agreement: Agreement, at: bigint): Promise<AgreementRecord> {
    const { id, client, provider } = agreement;
    const [escrow, c, p] = await Promise.all([
      read("getEscrow", [id], at),
      read("getRecipientBalance", [id, client], at),
      read("getRecipientBalance", [id, provider], at),
    ]);
    const deposited = uint(escrow[0]);
    const locked = uint(escrow[1]);
    const balance = (value: typeof c) => ({ claimable: uint(value[0]), withdrawn: uint(value[1]) });
    const balances = { client: balance(c), provider: balance(p) };
    if ((deposited !== 0n && deposited !== agreement.amount) ||
        deposited !== locked + balances.client.claimable + balances.client.withdrawn +
          balances.provider.claimable + balances.provider.withdrawn) invalid();
    return { ...agreement, escrow: { deposited, locked }, balances, history: [] };
  }

  function log(raw: unknown) {
    const value = object(raw);
    if (address(value.address) !== config.address || value.removed === true ||
        !Array.isArray(value.topics) || !value.topics.length || value.topics.length > 4) invalid();
    const topics = value.topics.map(hash);
    const event = events.get(topics[0]);
    if (!event) invalid();
    return { event: decodeEvent(event, topics, value.data), block: quantity(value.blockNumber),
      blockHash: hash(value.blockHash), index: quantity(value.logIndex), hash: hash(value.transactionHash) };
  }

  async function history(ids: bigint[], at: bigint) {
    if (!ids.length) return { entries: [], incomplete: false };
    const from = at >= config.blockNumber + historyWindow ? at - historyWindow + 1n : config.blockNumber;
    const pages = [];
    for (let end = at; end >= from; end -= historyPage) {
      pages.push({ fromBlock: hex(end - historyPage + 1n < from ? from : end - historyPage + 1n), toBlock: hex(end) });
    }
    const selected = new Set(ids);
    const transactions = new Map<Digest, ReturnType<typeof log>[]>();
    let incomplete = from > config.blockNumber;
    for (const page of pages) {
      const logs = await callRpc("eth_getLogs", [{
        ...page, address: config.address, topics: [null, ids.map((id) => "0x" + id.toString(16).padStart(64, "0"))],
      }]);
      if (!Array.isArray(logs) || logs.length > 320) invalid();
      const ordered = logs.map(log).sort((a, b) => a.block === b.block ? (a.index >= b.index ? -1 : 1) : (a.block > b.block ? -1 : 1));
      for (const entry of ordered) {
        if (!selected.has(entry.event.id) || entry.block < BigInt(page.fromBlock) || entry.block > BigInt(page.toBlock)) invalid();
        const group = transactions.get(entry.hash);
        if (group) {
          if (!group.some((previous) => previous.index === entry.index)) group.unshift(entry);
        } else if (transactions.size < historyLimit) transactions.set(entry.hash, [entry]);
        else incomplete = true;
      }
      if (incomplete && transactions.size === historyLimit) break;
    }
    const blocks = new Map<bigint, ReturnType<typeof getBlock>>();
    const entries = await mapBounded([...transactions], async ([digest, logs]): Promise<Receipt> => {
      const first = logs[0];
      if (!blocks.has(first.block)) blocks.set(first.block, getBlock(hex(first.block)));
      const [block, raw] = await Promise.all([blocks.get(first.block)!, callRpc("eth_getTransactionByHash", [digest])]);
      const tx = object(raw);
      if (block.hash !== first.blockHash || hash(tx.hash) !== digest || hash(tx.blockHash) !== block.hash ||
          logs.some((entry) => entry.blockHash !== block.hash)) invalid();
      return {
        hash: digest, sender: address(tx.from), timestamp: block.timestamp, block: block.number,
        index: quantity(tx.transactionIndex), complete: true, events: logs.map((entry) => entry.event),
      };
    }, 3);
    return { entries, incomplete };
  }

  async function getBlock(at = "latest") {
    return decodeBlock(await callRpc("eth_getBlockByNumber", [at, false]), at === "latest" ? undefined : BigInt(at));
  }

  return {
    getBlock,
    async snapshot(account: Address, target: bigint | undefined, activity: boolean, head: Awaited<ReturnType<typeof getBlock>>) {
      const at = head.number;
      const [countResult, liabilitiesResult, balanceResult] = await Promise.all([
        read("agreementCount", [], at), read("totalOutstandingLiabilities", [], at),
        callRpc("eth_getBalance", [account, hex(at)]),
      ]);
      const count = uint(countResult[0]);
      const ids = Array.from({ length: Number(count > BigInt(discoveryLimit) ? BigInt(discoveryLimit) : count) }, (_, i) => count - BigInt(i));
      if (target && target <= count && !ids.includes(target)) ids.push(target);
      const agreements = await mapBounded(ids, (id) => getAgreement(id, at));
      const applicable = agreements.filter((agreement) =>
        agreement.id === target || roleOf(agreement, account) !== "observer");
      const records = await mapBounded(applicable, (agreement) => accounting(agreement, at), 2);
      let activityIssue: string | undefined;
      if (target || activity) {
        try {
          const ids = activity ? records.filter((record) => roleOf(record, account) !== "observer").map((record) => record.id)
            : records.filter((record) => record.id === target).map((record) => record.id);
          const result = await history(ids, at);
          if (result.incomplete) activityIssue = "Showing recent activity. Earlier events exceed the local history limit.";
          for (const record of records) record.history = result.entries.filter((entry) => entry.events.some((event) => event.id === record.id)).reverse();
        } catch {
          activityIssue = "Activity could not be loaded. Agreement data and balances were read separately.";
        }
      }
      return {
        records, count, liabilities: uint(liabilitiesResult[0]), balance: quantity(balanceResult),
        discoveryIncomplete: count > BigInt(discoveryLimit), activityIssue,
      };
    },
    async prepare(sender: Address, write: Write, head: Awaited<ReturnType<typeof getBlock>>) {
      let args: unknown[];
      let value = 0n;
      if (write.method === "createAgreement") {
        const terms = write.terms;
        const issues = Object.values(validateTerms(terms, sender, head.timestamp));
        if (issues.length) throw new Error(issues[0]);
        args = [terms.title, terms.provider, terms.arbiter, terms.amount, terms.termsHash, terms.deliveryDeadline];
      } else {
        const count = uint((await read("agreementCount", [], head.number))[0]);
        if (write.id < 1n || write.id > count) throw new Error("No agreement exists at that ID.");
        const a = await accounting(await getAgreement(write.id, head.number), head.number);
        if (!eligible(a, roleOf(a, sender), head.timestamp).includes(write.method)) {
          throw new Error("This action is no longer available. Check your wallet, the agreement state and the deadline.");
        }
        args = [write.id];
        switch (write.method) {
          case "fundAgreement":
            if (write.value !== a.amount) throw new Error(errorMessages.InvalidFundingAmount);
            value = a.amount;
            break;
          case "acceptAgreement":
            if (!same(write.expectedTermsHash, a.termsHash)) throw new Error(errorMessages.TermsHashMismatch);
            args.push(a.termsHash);
            break;
          case "submitDeliverable":
            if (!validDigest(write.deliverableHash)) throw new Error("Select a deliverable with a valid SHA-256 digest.");
            args.push(write.deliverableHash);
            break;
          case "resolveDispute":
            if (write.outcome !== 0 && write.outcome !== 1) throw new Error("Select an eligible recipient.");
            args.push(write.outcome);
        }
      }
      const tx = { from: sender, to: config.address, data: encodeFunctionCall(methods.get(write.method)!, args), value: hex(value) };
      const [gasResult, priceResult, balanceResult] = await Promise.all([
        callRpc("eth_estimateGas", [tx]), callRpc("eth_gasPrice", []),
        callRpc("eth_getBalance", [sender, "latest"]),
      ]);
      const gas = quantity(gasResult);
      if (quantity(balanceResult) < value + gas * quantity(priceResult)) {
        throw new Error("This wallet needs more test ETH for the value and estimated gas.");
      }
      return { ...tx, gas: hex(gas) };
    },
    async receipt(digest: Digest) {
      const raw = await callRpc("eth_getTransactionReceipt", [digest]);
      if (raw === null) return;
      const receipt = object(raw);
      const at = quantity(receipt.blockNumber);
      const status = quantity(receipt.status);
      if (at < config.blockNumber || status > 1n || hash(receipt.transactionHash) !== digest || address(receipt.to) !== config.address ||
          !Array.isArray(receipt.logs) || receipt.logs.length > 16) invalid();
      const [block, rawTransaction] = await Promise.all([getBlock(hex(at)), callRpc("eth_getTransactionByHash", [digest])]);
      const tx = object(rawTransaction);
      const sender = address(receipt.from);
      if (block.hash !== hash(receipt.blockHash) || hash(tx.hash) !== digest || hash(tx.blockHash) !== block.hash ||
          sender !== address(tx.from) || address(tx.to) !== config.address) invalid();
      const entries = receipt.logs.map(log);
      if (entries.some((entry) => entry.hash !== digest || entry.blockHash !== block.hash)) invalid();
      return {
        inputHash: hash(keccak256(bytes(tx.input, 1024))),
        value: quantity(tx.value), success: status === 1n,
        receipt: { hash: digest, sender, timestamp: block.timestamp, block: at,
          index: quantity(receipt.transactionIndex), complete: true, events: entries.map((entry) => entry.event) },
      };
    },
  };
}
