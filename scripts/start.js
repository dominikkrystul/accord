const { fork, spawn } = require("node:child_process");
const { once } = require("node:events");
const { resolve } = require("node:path");
const { rpcUrl, startNetwork } = require("./local-network");
const { readArtifact, findDeployment, synchronizeDeployment } = require("./export-deployment");

const chainOnly = process.argv.includes("--chain-only");
let network;
let frontend;
let stopping = false;

function requestStop() {
  if (stopping) return;
  stopping = true;
  void startup.then(shutdown, shutdown).catch(reportError);
}

function reportError(error) {
  console.error(`Accord startup: ${error.message}`);
  process.exitCode = 1;
}

async function shutdown() {
  try {
    if (frontend?.connected) {
      const exited = once(frontend, "exit");
      frontend.send("close");
      await exited;
    }
  } finally {
    await network?.close?.();
  }
}

function frontendMessage() {
  return new Promise((resolve, reject) => {
    const onExit = () => finish(new Error("Vite stopped during startup."));
    const onMessage = (message) => finish(message.error ? new Error(message.error) : null, message);
    function finish(error, message) {
      frontend.off("exit", onExit);
      frontend.off("error", finish);
      frontend.off("message", onMessage);
      if (error) reject(error);
      else resolve(message);
    }
    frontend.once("exit", onExit);
    frontend.once("error", finish);
    frontend.once("message", onMessage);
  });
}

async function truffle(...args) {
  const child = spawn(process.execPath, [require.resolve("truffle/build/cli.bundled.js"), ...args], {
    detached: true,
    stdio: "inherit",
  });
  const [code, signal] = await once(child, "exit");
  if (code !== 0 && !stopping) throw new Error(`Truffle ${args[0]} failed (${signal ?? code}).`);
}

async function start() {
  if (!chainOnly) {
    // Vite and its asset workers receive shutdown from this launcher, outside the terminal's signal group.
    frontend = fork(resolve("scripts/local-frontend.js"), { detached: true });
    await frontendMessage();
  }
  if (stopping) return;
  network = await startNetwork();
  console.log(`Ganache ${network.owned ? "started with persistent storage" : "reused"} at ${rpcUrl} (chain and network 1337).`);
  if (network.walletFile) console.log(`Disposable wallet export: ${network.walletFile}`);
  if (chainOnly || stopping) return;

  let artifact = readArtifact();
  if (!artifact) {
    await truffle("compile");
    if (stopping) return;
    artifact = readArtifact();
    if (!artifact) throw new Error("Truffle did not produce the Accord artifact.");
  }
  let deployment = await findDeployment(artifact, network);
  const reused = Boolean(deployment);
  if (!deployment && !stopping) {
    await truffle("migrate", "--reset", "--compile-none", "--network", "development");
    if (stopping) return;
    deployment = await findDeployment(readArtifact(), network);
    if (!deployment) throw new Error("Truffle did not produce a verified Accord deployment.");
  }
  if (stopping) return;
  synchronizeDeployment(deployment, network);
  const ready = frontendMessage();
  frontend.send("start");
  const { url } = await ready;
  frontend.once("exit", () => {
    if (stopping) return;
    reportError(new Error("The Vite frontend stopped unexpectedly."));
    requestStop();
  });
  console.log(`Accord ${reused ? "reused" : "deployed"} at ${deployment.address} (block ${deployment.blockNumber}).`);
  console.log(`Open ${url} · Ctrl+C to stop.`);
}

process.on("SIGINT", requestStop);
process.on("SIGTERM", requestStop);
const startup = start();
startup.catch((error) => {
  reportError(error);
  if (!stopping) void shutdown().catch(reportError);
});
