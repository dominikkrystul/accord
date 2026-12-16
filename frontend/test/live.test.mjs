import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createServer } from "vite";
import { encodeEventSignature, encodeFunctionSignature, encodeParameter, encodeParameters } from "web3-eth-abi";

const vite = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { deadlineUtc, maxUint, agreementId } = await vite.ssrLoadModule("/src/utils/agreements.ts");
const { hashDocument, documentSelection, maxDocumentBytes } = await vite.ssrLoadModule("/src/utils/documents.ts");
const { decodeEvent, transactionDetail, createContract } = await vite.ssrLoadModule("/src/blockchain/contract.ts");
const { readDeployment, verifyDeployment } = await vite.ssrLoadModule("/src/blockchain/deployment.ts");
const { accounts, quantity } = await vite.ssrLoadModule("/src/blockchain/rpc.ts");
const { loadPending, storePending } = await vite.ssrLoadModule("/src/blockchain/pending.ts");
const artifact = JSON.parse(await readFile(new URL("../../build/contracts/Accord.json", import.meta.url), "utf8"));
const address = "0x" + "12".repeat(20);
const blockHash = "0x" + "34".repeat(32);
const transactionHash = "0x" + "56".repeat(32);
const config = {
  address, blockHash, transactionHash, chainId: 1337, networkId: 1337, blockNumber: 1,
  abi: artifact.abi, runtimeHash: "0x56b5d5758c0924b7569cf362faf763b07417f3fb36e10b1db63fe6a2c4fe12b0",
};

test("SHA-256 matches known vectors including an empty file", async () => {
  assert.equal(await hashDocument(new File(["abc"], "document.txt")),
    "0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(await hashDocument(new File([], "empty.txt")),
    "0xe3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
});

test("Actual demo bytes match Node crypto and keep name and size independent of the digest", async () => {
  const path = (file) => new URL("../../docs/evidence/demo-documents/" + file, import.meta.url);
  const [original, changed] = await Promise.all([readFile(path("sales-summary.txt")), readFile(path("sales-summary-modified.txt"))]);
  assert.equal(original.length, changed.length);
  assert.equal(original.reduce((difference, byte, index) => difference + Number(byte !== changed[index]), 0), 1);
  const expected = "0x" + createHash("sha256").update(original).digest("hex");
  const file = new File([original], "sales.txt");
  assert.equal(await hashDocument(file), expected);
  assert.equal(await hashDocument(file), expected);
  assert.equal(await hashDocument(new File([original], "renamed.txt")), expected);
  assert.notEqual(await hashDocument(new File([changed], "sales.txt")), expected);
});

test("Oversized files are rejected before allocation and unavailable Web Crypto is reported", async () => {
  await assert.rejects(hashDocument({ size: maxDocumentBytes + 1, arrayBuffer: assert.fail }), /16 MiB/);
  const crypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
  try {
    await assert.rejects(hashDocument({ size: 1, arrayBuffer: assert.fail }), /unavailable/);
  } finally {
    Object.defineProperty(globalThis, "crypto", crypto);
  }
});

test("A newer selection and a cleared selection suppress older hashing results", async () => {
  let finish;
  const slow = { name: "old.txt", size: 1, arrayBuffer: () => new Promise((resolve) => { finish = resolve; }) };
  const update = [];
  const selection = documentSelection();
  const task = selection.hash(slow, (result) => update.push(result));
  await selection.hash(new File(["new"], "new.txt"), (result) => update.push(result));
  assert.equal(update.at(-1).busy, true);
  finish(new Uint8Array([7]).buffer);
  await task;
  assert.equal(update.at(-1).name, "new.txt");
  assert.equal(update.at(-1).busy, undefined);
  const cleared = selection.hash(slow, (result) => update.push(result));
  selection.clear();
  finish(new Uint8Array([8]).buffer);
  await cleared;
  assert.equal(update.at(-1).busy, true);
});

test("Converting datetime-local is UTC across timezone settings and rejects normalized overflow dates", () => {
  for (const zone of ["Pacific/Honolulu", "Europe/Zurich", "Asia/Tokyo"]) {
    assert.equal(execFileSync(process.execPath, ["--input-type=module", "-e",
      `console.log(String((${deadlineUtc.toString()})("2026-12-15T10:30")))`], {
      env: { ...process.env, TZ: zone }, encoding: "utf8",
    }).trim(), String(Date.UTC(2026, 11, 15, 10, 30) / 1000));
  }
  assert.equal(deadlineUtc("2026-02-30T01:00"), 0n);
});

test("Provider account shape, missing IDs and uint256 limits are enforced", () => {
  assert.deepEqual(accounts([address.toUpperCase().replace(/^0X/, "0x")]), [address]);
  assert.deepEqual(accounts([]), []);
  assert.throws(() => accounts(Array(33).fill(address)));
  assert.throws(() => accounts(["0x123"]));
  assert.equal(agreementId("0"), undefined);
  assert.equal(agreementId(String(maxUint + 1n)), undefined);
  assert.equal(agreementId(String(maxUint)), maxUint);
  assert.equal(quantity("0x20000000000001"), 9007199254740993n);
  assert.throws(() => quantity("0x0001"));
});

test("The exporter ABI is accepted and a tampered or oversized configuration is rejected", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json(config);
    assert.equal((await readDeployment()).address, address);
    const compatible = config.abi.map((fragment) => fragment.stateMutability === "view"
      ? { ...fragment, constant: true }
      : fragment.stateMutability === "payable" ? { ...fragment, payable: true } : fragment);
    globalThis.fetch = async () => Response.json({ ...config, abi: compatible });
    assert.equal((await readDeployment()).address, address);
    globalThis.fetch = async () => Response.json({ ...config, abi: config.abi.slice(1) });
    await assert.rejects(readDeployment(), /configuration is missing or invalid/);
    globalThis.fetch = async () => new Response("x".repeat(65537), { headers: { "Content-Type": "application/json" } });
    await assert.rejects(readDeployment(), /configuration is missing or invalid/);
  } finally { globalThis.fetch = original; }
});

test("Chain ID alone cannot validate a reset node, old receipt or wrong runtime", async () => {
  const values = {
    net_version: "1337", web3_clientVersion: "Ganache/v7.9.2/EthereumJS TestRPC/v7.9.2",
    eth_getCode: artifact.deployedBytecode,
    eth_getBlockByNumber: { number: "0x1", hash: blockHash, timestamp: "0x8" },
    eth_getTransactionReceipt: { blockHash, transactionHash, contractAddress: address, status: "0x1" },
  };
  const provider = { request: async ({ method }) => values[method] };
  const deployment = { ...config, blockNumber: 1n };
  await verifyDeployment(provider, deployment);
  values.eth_getTransactionReceipt = null;
  await assert.rejects(verifyDeployment(provider, deployment), /deployment is missing or changed/);
  values.eth_getTransactionReceipt = { blockHash, transactionHash, contractAddress: address, status: "0x1" };
  values.eth_getCode = "0x6000";
  await assert.rejects(verifyDeployment(provider, deployment), /deployment is missing or changed/);
  values.eth_getCode = artifact.deployedBytecode;
  values.eth_getBlockByNumber = null;
  await assert.rejects(verifyDeployment(provider, deployment), /deployment is missing or changed/);
});

test("Event decoding uses indexed ABI fields and preserves the exact split", () => {
  const event = config.abi.find((item) => item.name === "TimeoutSettled");
  const topics = [encodeEventSignature(event), encodeParameter("uint256", 3n), encodeParameter("uint8", 2)];
  const data = encodeParameters(["uint256", "uint256"], [4503599627370496n, 4503599627370497n]);
  assert.deepEqual(decodeEvent(event, topics, data), {
    name: "TimeoutSettled", id: 3n, reason: 2, clientAmount: 4503599627370496n, providerAmount: 4503599627370497n,
  });
  assert.throws(() => decodeEvent(event, topics.slice(0, 2), data));
  assert.throws(() => decodeEvent(event, topics, data + "00"));
  const error = config.abi.find((item) => item.name === "WithdrawalFailed");
  assert.match(transactionDetail({ data: { result: encodeFunctionSignature(error.name + "()") } }, config), /claim remains/);
});

test("Missing receipts remain unresolved and oversized receipt collections are rejected", async () => {
  const original = globalThis.fetch;
  try {
    const adapter = createContract({ ...config, blockNumber: 1n });
    globalThis.fetch = async () => Response.json({ jsonrpc: "2.0", id: 1, result: null });
    assert.equal(await adapter.receipt(transactionHash), undefined);
    globalThis.fetch = async () => Response.json({ jsonrpc: "2.0", id: 1, result: {
      blockNumber: "0x2", status: "0x1", transactionHash, to: address, logs: Array(17).fill(null),
    } });
    await assert.rejects(adapter.receipt(transactionHash), /invalid data/);
  } finally { globalThis.fetch = original; }
});

test("Pending fingerprints preserve exact amounts, survive rereads and stay scoped to a deployment", () => {
  const values = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: { getItem: (key) => values.get(key) ?? null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) },
    configurable: true,
  });
  try {
    const entry = { deployment: blockHash, sender: address, inputHash: transactionHash,
      method: "fundAgreement", value: "9007199254740993", id: "1", hash: transactionHash };
    storePending(blockHash, entry);
    assert.deepEqual(loadPending(blockHash), entry);
    assert.equal(loadPending("0x" + "00".repeat(32)), undefined);
    storePending(blockHash);
    assert.equal(loadPending(blockHash), undefined);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});
