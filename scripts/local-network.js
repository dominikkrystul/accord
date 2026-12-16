const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const host = "127.0.0.1";
const port = 8545;
const chainId = 1337;
const rpcUrl = `http://${host}:${port}`;
const stateDir = path.resolve(".ganache");
const walletFile = path.join(stateDir, "wallets.json");

function privateDirectory() {
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const state = fs.lstatSync(stateDir);
  if (!state.isDirectory() || state.uid !== process.getuid() || (state.mode & 0o077)) {
    throw new Error("The .ganache directory must be owned by you with permissions 0700.");
  }
}

function readPrivateFile(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077)) {
    throw new Error("Local Ganache wallet files must be owned by you with permissions 0600.");
  }
  return fs.readFileSync(file, "utf8");
}

function writeJson(file, data, mode = 0o644) {
  const tmp = file + ".tmp-" + randomBytes(8).toString("hex");
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode, flag: "wx" });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

async function rpc(method, params = []) {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.jsonrpc !== "2.0" || data.id !== 1 || data.error || !("result" in data)) {
    throw new Error(`Ganache did not return a valid result for ${method}.`);
  }
  return data.result;
}

async function verifyNetwork() {
  const version = await rpc("web3_clientVersion");
  if (typeof version !== "string" || !/^Ganache\/v7\.9\.2\//.test(version)) {
    throw new Error("The service on port 8545 is not Ganache 7.9.2.");
  }
  const [chain, network, genesis] = await Promise.all([
    rpc("eth_chainId"), rpc("net_version"), rpc("eth_getBlockByNumber", ["0x0", false]),
  ]);
  if (chain !== "0x539" || network !== String(chainId) || !/^0x[0-9a-f]{64}$/.test(genesis?.hash)) {
    throw new Error("Ganache must use chain and network ID 1337.");
  }
  // A read-only contract creation call verifies that the network supports Shanghai PUSH0.
  const shanghai = await rpc("eth_call", [{ data: "0x5f60005260206000f3" }, "latest"]);
  if (shanghai !== "0x" + "00".repeat(32)) throw new Error("Ganache must support Shanghai opcodes.");
  return { genesisHash: genesis.hash };
}

async function availableWalletFile() {
  let wallets;
  try {
    wallets = JSON.parse(readPrivateFile(walletFile));
  } catch {
    return;
  }
  const accounts = await rpc("eth_accounts");
  if (wallets && Array.isArray(accounts) && accounts.length > 0 &&
      accounts.every((account) => typeof account === "string" && Object.hasOwn(wallets, account.toLowerCase()))) {
    return walletFile;
  }
}

async function startNetwork() {
  try {
    const network = await verifyNetwork();
    return { ...network, owned: false, walletFile: await availableWalletFile() };
  } catch (error) {
    if (error.cause?.code !== "ECONNREFUSED") {
      throw new Error(`Cannot reuse port ${port}. ${error.message} Existing processes were left running.`);
    }
  }

  privateDirectory();
  const seedFile = path.join(stateDir, "wallet-seed");
  const dbPath = path.join(stateDir, "chain");
  let seed;
  try {
    seed = readPrivateFile(seedFile).trim();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    if (fs.existsSync(dbPath)) throw new Error("Restore the original wallet seed before opening the saved Ganache chain.");
    seed = randomBytes(32).toString("hex");
    fs.writeFileSync(seedFile, seed + "\n", { mode: 0o600, flag: "wx" });
  }
  if (!/^[0-9a-f]{64}$/.test(seed)) throw new Error("The saved Ganache wallet seed is invalid.");

  const ganache = require("ganache");
  const server = ganache.server({
    chain: { chainId, networkId: chainId, hardfork: "shanghai" },
    database: { dbPath },
    wallet: { seed },
    logging: { quiet: true },
  });
  try {
    await server.listen(port, host);
    const network = await verifyNetwork();
    const wallets = Object.fromEntries(Object.entries(server.provider.getInitialAccounts())
      .map(([address, wallet]) => [address, wallet.secretKey]));
    writeJson(walletFile, wallets, 0o600);
    return { ...network, owned: true, walletFile, close: () => server.close() };
  } catch (error) {
    await server.close();
    throw error;
  }
}

module.exports = { host, port, chainId, rpcUrl, stateDir, rpc, verifyNetwork, startNetwork, writeJson, privateDirectory };
