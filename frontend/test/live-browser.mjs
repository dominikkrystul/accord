import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || "playwright");
const app = "http://127.0.0.1:5173/";
const rpcUrl = "http://127.0.0.1:8545";
const transcript = [];
const documentPath = (name) => fileURLToPath(new URL("../../docs/evidence/demo-documents/" + name, import.meta.url));
const terms = documentPath("service-terms.txt");
const delivery = documentPath("sales-summary.txt");
const modified = documentPath("sales-summary-modified.txt");
const digest = async (path) => "0x" + createHash("sha256").update(await readFile(path)).digest("hex");
const config = JSON.parse(await readFile(new URL("../public/accord-deployment.json", import.meta.url), "utf8"));
const screenshots = process.env.ACCORD_SCREENSHOT_DIR;
const { Web3 } = require("web3");
const rpcClient = new Web3(rpcUrl);
const accord = new rpcClient.eth.Contract(config.abi, config.address);

async function rpc(method, params = []) {
  const response = await fetch(rpcUrl, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const { result, error } = await response.json();
  if (error) throw error;
  return result;
}
const credentials = (await rpc("eth_accounts")).slice(0, 5).map((account) => account.toLowerCase());
const [client, provider, arbiter, observer, poor] = credentials;
assert.equal(await rpc("eth_chainId"), "0x539");
assert.match(await rpc("web3_clientVersion"), /^Ganache\/v7\.9\.2\//);
assert.equal(await accord.methods.agreementCount().call(), 0n, "Start from a disposable empty deployment");
const snapshot = await rpc("evm_snapshot");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const missing = await context.newPage();
const get = (page, name) => page.getByRole("heading", { name, exact: true });
const wait = (locator) => locator.waitFor({ timeout: 12000 });
async function check(label, run) {
  await run();
  transcript.push(label);
  console.log("PASS", label);
}
let account = client;
let chain = "0x539";
let permission = false;
let response = "normal";
let submitCalls = 0;
let approvalEnds;
let hiddenHash;
let lostHash;
const captured = [];
const verifiedRoutes = [];
let holdAccountResponse;
let releaseAccountResponse;
const page = await context.newPage();
const crashes = [];
page.on("pageerror", (error) => crashes.push(error.message));
page.on("request", (request) => {
  if (request.method() === "POST" && !request.url().startsWith(rpcUrl)) captured.push(request.url());
  if (request.url().startsWith(rpcUrl) && request.postData()?.match(/North Pier Studio|4e6f7274682050696572|4c616b65736964652053746174696f6e657279/i)) {
    captured.push("Document bytes in RPC request");
  }
});
await page.exposeFunction("accordWalletBridge", async (method, params) => {
  try {
    switch (method) {
      case "eth_chainId": return { value: chain };
      case "eth_accounts": {
        const value = permission ? [account] : [];
        if (holdAccountResponse) {
          holdAccountResponse = false;
          await new Promise((resolve) => { releaseAccountResponse = resolve; });
        }
        return { value };
      }
      case "eth_requestAccounts":
        permission = true;
        return { value: [account] };
      case "wallet_switchEthereumChain":
        chain = params[0].chainId;
        return { value: null };
      case "eth_getBlockByNumber":
        return { value: await rpc(method, params) };
      case "eth_sendTransaction": {
        submitCalls++;
        if (response === "reject") return { error: { code: 4001 } };
        if (response === "delay") await new Promise((resolve) => { approvalEnds = resolve; });
        assert.equal(params[0].from, account);
        // This browser fixture forwards to Ganache's unlocked disposable accounts.
        // The app itself only requests authorization through the injected provider.
        const tx = { ...params[0] };
        if (response === "revert") await rpc(method, [tx]);
        const transaction = await rpc(method, [tx]);
        if (response === "hideReceipt") hiddenHash = transaction;
        if (response === "unknown") {
          lostHash = transaction;
          return { error: { code: -32603 } };
        }
        return { value: transaction };
      }
      default: throw new Error("Unexpected wallet RPC " + method);
    }
  } catch (error) {
    return { error: { code: error.code ?? -32603, message: error.message } };
  }
});
await page.addInitScript(() => {
  const listeners = new Map();
  const provider = {
    isMetaMask: true,
    async request({ method, params = [] }) {
      const { value, error } = await window.accordWalletBridge(method, params);
      if (error) throw error;
      return value;
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(listener);
    },
    removeListener(event, listener) { listeners.get(event)?.delete(listener); },
  };
  window.ethereum = provider;
  window.emitWallet = (event) => listeners.get(event)?.forEach((listener) => listener());
});
async function navigate(view = "overview", id, fields = "") {
  await page.goto(app + "?view=" + view + (id ? "&id=" + id : "") + fields, { waitUntil: "domcontentloaded" });
}
async function setWallet(address, event = "accountsChanged") {
  account = address;
  await page.evaluate((event) => window.emitWallet(event), event);
  await wait(page.getByRole("button", { name: new RegExp(address.slice(0, 6) + ".*" + address.slice(-4)) }));
}
async function chooseFile(path) {
  await page.getByLabel(/^(Choose|Replace) file$/).setInputFiles(path);
  await page.getByText("Computing SHA-256…").waitFor({ state: "hidden" });
}
async function screenshot(name, mobile = false) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: screenshots + "/" + name + ".png", fullPage: true, animations: "disabled" });
  if (mobile) await page.setViewportSize({ width: 1440, height: 900 });
}
async function transact(button, next = "Done", outcome = "Transaction confirmed") {
  await page.getByRole("button", { name: button, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirm transaction", exact: true }).click();
  await wait(dialog.getByRole("heading", { name: outcome, exact: true }));
  await dialog.getByRole("button", { name: next, exact: true }).click();
}
async function fillNewAgreement(label, hours = 2) {
  await page.getByLabel("Public agreement title").fill(label);
  await page.getByLabel("Payment (test ETH)").fill("0.009007199254740993");
  const now = Number(BigInt((await rpc("eth_getBlockByNumber", ["latest", false])).timestamp));
  await page.getByLabel("Delivery deadline (UTC)").fill(new Date((now + hours * 3600) * 1000).toISOString().slice(0, 16));
  await page.getByLabel("Service provider wallet").fill(provider);
  await page.getByLabel("Arbiter wallet").fill(arbiter);
  await chooseFile(terms);
}
async function create(label, hours = 2) {
  await setWallet(client);
  await navigate("create");
  await fillNewAgreement(label, hours);
  if (transcript.length === 3) await screenshot("create-desktop");
  await transact("Review agreement", "Open agreement");
  await page.waitForURL(/view=details&id=\d+/);
  const id = new URL(page.url()).searchParams.get("id");
  const a = await accord.methods.getAgreement(id).call();
  assert.equal(a.termsHash, await digest(terms));
  assert.equal(a.amount, 9007199254740993n);
  return id;
}
async function fund() {
  await setWallet(provider);
  await chooseFile(terms);
  await wait(page.getByText("The local file matches the registered terms digest.", { exact: false }));
  await transact("Accept terms");
  await setWallet(client);
  await transact("Fund escrow");
}
async function submit(id) {
  await setWallet(provider);
  await chooseFile(delivery);
  await transact("Submit deliverable");
  assert.equal((await accord.methods.getAgreement(id).call()).deliverableHash, await digest(delivery));
}
async function jumpTo(seconds) {
  const now = BigInt((await rpc("eth_getBlockByNumber", ["latest", false])).timestamp);
  await rpc("evm_increaseTime", [Number(seconds >= now ? seconds - now + 1n : 0n)]);
  await rpc("evm_mine");
}
async function confirmRoute(id, status, clientWei, providerWei, reason) {
  assert.equal((await accord.methods.getAgreement(id).call()).status, status);
  const escrow = await accord.methods.getEscrow(id).call();
  assert.equal(escrow.deposited, clientWei + providerWei);
  assert.equal(escrow.locked, 0n);
  for (const [address, amount] of [[client, clientWei], [provider, providerWei], [observer, 0n]]) {
    assert.equal((await accord.methods.getRecipientBalance(id, address).call()).claimable, amount);
  }
  await page.getByText("Settled · " + reason, { exact: true }).waitFor({ timeout: 12000 });
  for (const [address, amount] of [[client, clientWei], [provider, providerWei]]) {
    if (!amount) continue;
    await setWallet(address);
    await transact("Withdraw funds");
    const balance = await accord.methods.getRecipientBalance(id, address).call();
    assert.equal(balance.claimable, 0n);
    assert.equal(balance.withdrawn, amount);
  }
  assert.equal(await accord.methods.totalOutstandingLiabilities().call(), 0n);
  const logs = await rpc("eth_getLogs", [{ address: config.address, fromBlock: "0x" + config.blockNumber.toString(16),
    toBlock: "latest", topics: [null, "0x" + BigInt(id).toString(16).padStart(64, "0")] }]);
  verifiedRoutes.push({ id, reason, status: String(status), clientWei: String(clientWei),
    providerWei: String(providerWei), transactions: [...new Set(logs.map((log) => log.transactionHash))] });
}

try {
  await check("Missing wallet and no simulation fallback", async () => {
    await missing.goto(app);
    await wait(get(missing, "Wallet unavailable"));
    assert.equal(await missing.getByText("Simulation", { exact: true }).count(), 0);
  });
  await check("Passive check, explicit connect and empty live workspace", async () => {
    await navigate();
    await wait(get(page, "Wallet disconnected"));
    assert.equal(permission, false);
    await page.getByRole("button", { name: "Connect wallet", exact: true }).click();
    await wait(get(page, "No agreements yet"));
    assert.equal(submitCalls, 0);
    await screenshot("empty-desktop");
    const wallet = page.locator(".wallet");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await wallet.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await wait(dialog);
    assert.equal(await dialog.evaluate(node => getComputedStyle(node).animationName), "none");
    assert.equal(await dialog.evaluate(node => getComputedStyle(node, "::backdrop").animationName), "none");
    for (const key of ["Shift+Tab", "Tab", "Tab", "Tab"]) {
      await page.keyboard.press(key);
      assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)));
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.ok(await wallet.evaluate(node => node === document.activeElement));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await navigate("verify");
    await wait(get(page, "No agreements for this wallet"));
    await navigate();
    await wait(get(page, "Overview"));
  });
  await check("Wrong network, stale deployment, and unavailable RPC", async () => {
    chain = "0x1";
    await page.evaluate(() => window.emitWallet("chainChanged"));
    await wait(get(page, "Wrong network"));
    await page.getByRole("button", { name: "Switch to local Ganache", exact: true }).click();
    await wait(get(page, "Overview"));
    await page.route("**/accord-deployment.json", (route) => route.fulfill({ json: { ...config, blockHash: "0x" + "0".repeat(64) } }));
    await navigate();
    await wait(get(page, "Accord deployment unavailable"));
    await page.unroute("**/accord-deployment.json");
    await page.route(rpcUrl + "/", (route) => route.abort());
    await navigate();
    await wait(get(page, "Network unavailable"));
    await page.unroute(rpcUrl + "/");
    await navigate();
    await wait(get(page, "Overview"));
  });
  const payment = 9007199254740993n;
  let approved;
  await check("Approval route, real digest match and one-byte mismatch, provider withdrawal", async () => {
    approved = await create("Lakeside weekly sales summary");
    await setWallet(provider);
    await chooseFile(modified);
    await wait(page.getByText("This digest differs from the agreed terms.", { exact: false }));
    const before = submitCalls;
    await page.getByRole("button", { name: "Accept terms", exact: true }).click();
    assert.equal(submitCalls, before);
    await fund();
    assert.equal((await accord.methods.getEscrow(approved).call()).locked, payment);
    await setWallet(client);
    await navigate();
    await wait(get(page, "Overview"));
    await screenshot("overview-desktop");
    await navigate("agreements");
    await wait(page.getByRole("link", { name: "Lakeside weekly sales summary", exact: false }));
    await screenshot("agreements-desktop");
    await navigate("details", approved);
    await submit(approved);
    await setWallet(client);
    await screenshot("details-desktop");
    await navigate("verify", approved, "&type=delivery");
    await chooseFile(delivery);
    await wait(page.getByText("Document matches", { exact: true }));
    const comparison = page.locator(".comparison");
    const disclosure = comparison.locator("summary");
    await disclosure.focus();
    await page.keyboard.press("Enter");
    await wait(comparison.locator("code").first());
    assert.deepEqual(await comparison.locator("code").allTextContents(), [await digest(delivery), await digest(delivery)]);
    await page.keyboard.press("Enter");
    await screenshot("verify-desktop");
    await screenshot("verify-mobile", true);
    await chooseFile(modified);
    await wait(page.getByText("Document does not match", { exact: true }));
    await screenshot("verify-mismatch");
    await disclosure.click();
    await wait(comparison.locator("code").first());
    assert.deepEqual(await comparison.locator("code").allTextContents(), [await digest(delivery), await digest(modified)]);
    await page.getByLabel("Document type").focus();
    await page.getByLabel("Document type").selectOption("terms");
    assert.equal(await page.locator(".result, .file-summary strong").count(), 0);
    assert.equal(await page.locator("select[name=documentType]").evaluate(el => el === document.activeElement), true);
    await navigate("details", approved);
    await transact("Approve delivery");
    await confirmRoute(approved, 5n, 0n, payment, "Client approval");
    await page.reload();
    await wait(get(page, "Lakeside weekly sales summary"));
    await page.getByText("Provider withdrew", { exact: false }).waitFor({ timeout: 12000 });
  });
  await check("Missed delivery refund from public lookup and client withdrawal", async () => {
    const id = await create("Missed delivery");
    await fund();
    await setWallet(observer);
    await navigate("agreements");
    await page.getByRole("button", { name: "Look up public ID" }).click();
    await page.getByLabel("Agreement ID").fill(id);
    await page.getByRole("button", { name: "Open agreement", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "Submit deliverable", exact: true }).count(), 0);
    const record = await accord.methods.getAgreement(id).call();
    await jumpTo(record.deliveryDeadline);
    assert.equal((await accord.methods.getAgreement(id).call()).status, 2n);
    await transact("Claim delivery refund");
    await confirmRoute(id, 6n, payment, 0n, "Delivery timeout");
  });
  await check("Review timeout and provider withdrawal", async () => {
    const id = await create("Review timed out");
    await fund();
    await submit(id);
    await setWallet(observer);
    await jumpTo((await accord.methods.getAgreement(id).call()).reviewDeadline);
    await transact("Claim review timeout");
    await confirmRoute(id, 5n, 0n, payment, "Review timeout");
  });
  for (const awardClient of [true, false]) {
    const recipient = awardClient ? "client" : "provider";
    await check("Arbiter awards " + recipient + " and recipient withdraws", async () => {
      const id = await create("Escalated decision for " + recipient);
      await fund();
      await submit(id);
      await setWallet(client);
      await transact("Raise dispute");
      await setWallet(arbiter);
      await transact("Award " + recipient);
      await confirmRoute(id, awardClient ? 6n : 5n, awardClient ? payment : 0n, awardClient ? 0n : payment, "Arbiter awarded " + recipient);
    });
  }
  await check("Dispute timeout, odd wei assigned to provider and both withdrawals", async () => {
    const id = await create("Dispute timed out");
    await fund();
    await submit(id);
    await setWallet(client);
    await transact("Raise dispute");
    await setWallet(observer);
    await jumpTo((await accord.methods.getAgreement(id).call()).disputeDeadline);
    await transact("Settle expired dispute");
    await confirmRoute(id, 8n, payment / 2n, payment - payment / 2n, "Dispute timeout");
  });
  await check("Cancellation, wallet rejection and prevention of a duplicate submission", async () => {
    const id = await create("Cancelled proposal");
    response = "reject";
    await transact("Cancel agreement", "Done", "Request rejected");
    assert.equal((await accord.methods.getAgreement(id).call()).status, 0n);
    response = "delay";
    await page.getByRole("button", { name: "Cancel agreement", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const callsBefore = submitCalls;
    await dialog.getByRole("button", { name: "Confirm transaction", exact: true }).dblclick();
    await wait(dialog.getByRole("heading", { name: "Awaiting MetaMask approval…" }));
    await page.keyboard.press("Escape");
    assert.ok(await dialog.isVisible());
    assert.equal(await get(dialog, "Transaction confirmed").count(), 0);
    for (let i = 0; !approvalEnds && i < 30; i++) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(submitCalls, callsBefore + 1);
    approvalEnds();
    await wait(dialog.getByRole("heading", { name: "Transaction confirmed" }));
    await dialog.getByRole("button", { name: "Done", exact: true }).click();
    assert.equal((await accord.methods.getAgreement(id).call()).status, 7n);
    response = "normal";
  });
  await check("Mined revert is shown separately from a confirmed action", async () => {
    const id = await create("Concurrent cancellation");
    response = "revert";
    await transact("Cancel agreement", "Done", "Transaction reverted");
    assert.equal((await accord.methods.getAgreement(id).call()).status, 7n);
    response = "normal";
  });
  await check("A missing receipt survives reload and blocks a second request until reconciliation", async () => {
    const id = await create("Delayed receipt");
    const handler = async (route) => {
      const request = route.request().postDataJSON();
      if (hiddenHash && request?.method === "eth_getTransactionReceipt" && request.params[0] === hiddenHash) {
        await route.fulfill({ json: { jsonrpc: "2.0", id: 1, result: null } });
      } else await route.continue();
    };
    await page.route(rpcUrl + "/", handler);
    response = "hideReceipt";
    const delayed = transact("Cancel agreement", "Done", "Transaction outcome unknown");
    await wait(get(page, "Transaction submitted"));
    assert.equal(await get(page, "Transaction confirmed").count(), 0);
    await delayed;
    assert.ok(hiddenHash);
    assert.equal((await accord.methods.getAgreement(id).call()).status, 7n);
    await navigate("create");
    await wait(page.getByText("Check a hash from MetaMask Activity", { exact: true }));
    await fillNewAgreement("Blocked while waiting");
    const before = submitCalls;
    await transact("Review agreement", "Done", "Transaction failed");
    assert.equal(submitCalls, before);
    await page.unroute(rpcUrl + "/", handler);
    await page.getByText("Check a hash from MetaMask Activity", { exact: true }).waitFor({ state: "hidden", timeout: 12000 });
    response = "normal";
  });
  await check("Lost hash requires a matching receipt from MetaMask Activity", async () => {
    const id = await create("Unknown wallet response");
    response = "unknown";
    await transact("Cancel agreement", "Done", "Transaction outcome unknown");
    assert.ok(lostHash);
    await navigate("details", id);
    await page.getByText("Check a hash from MetaMask Activity", { exact: true }).click();
    await page.getByLabel("Transaction hash", { exact: true }).fill(config.transactionHash);
    await page.getByRole("button", { name: "Check receipt", exact: true }).click();
    await wait(page.getByText("Ganache returned invalid data.", { exact: false }));
    await page.getByLabel("Transaction hash", { exact: true }).fill(lostHash);
    await page.getByRole("button", { name: "Check receipt", exact: true }).click();
    await page.getByText("Check a hash from MetaMask Activity", { exact: true }).waitFor({ state: "hidden", timeout: 12000 });
    assert.equal((await accord.methods.getAgreement(id).call()).status, 7n);
    response = "normal";
  });
  await check("Insufficient wallet funds stop signing", async () => {
    await rpc("evm_setAccountBalance", [poor, "0x0"]);
    await setWallet(poor);
    await navigate("create");
    await fillNewAgreement("Insufficient gas");
    const before = submitCalls;
    await transact("Review agreement", "Done", "Transaction failed");
    assert.equal(submitCalls, before);
  });
  await check("Stale account response, provider disconnect and latest account recovery", async () => {
    await setWallet(client);
    holdAccountResponse = true;
    await page.evaluate(() => window.emitWallet("accountsChanged"));
    for (let i = 0; !releaseAccountResponse && i < 30; i++) await new Promise((resolve) => setTimeout(resolve, 100));
    account = observer;
    await page.evaluate(() => window.emitWallet("accountsChanged"));
    releaseAccountResponse();
    await wait(page.getByRole("button", { name: new RegExp(observer.slice(0, 6) + ".*" + observer.slice(-4)) }));
    assert.equal(await page.getByRole("button", { name: new RegExp(client.slice(0, 6) + ".*" + client.slice(-4)) }).count(), 0);
    permission = false;
    await page.evaluate(() => window.emitWallet("disconnect"));
    await wait(get(page, "Wallet disconnected"));
  });
  assert.deepEqual(crashes, []);
  assert.deepEqual(captured, []);
  console.log(JSON.stringify({ provider: "RPC-backed test fixture", routes: verifiedRoutes, passed: transcript.length }, null, 2));
} catch (error) {
  if (screenshots) await screenshot("failure");
  throw error;
} finally {
  await browser.close();
  assert.equal(await rpc("evm_revert", [snapshot]), true);
}
