const fs = require("node:fs");
const path = require("node:path");
const { keccak256 } = require("web3").utils;
const { chainId, stateDir, rpc, verifyNetwork, writeJson, privateDirectory } = require("./local-network");

const artifactFile = path.resolve("build/contracts/Accord.json");
const frontendFile = path.resolve("frontend/public/accord-deployment.json");

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function readArtifact() {
  return readJson(artifactFile);
}

function indexFile(network) {
  return path.join(stateDir, "deployments", network.genesisHash + ".json");
}

async function verifyDeployment(artifact, candidate) {
  const address = candidate?.address?.toLowerCase();
  const hash = candidate?.transactionHash?.toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(address) || !/^0x[0-9a-f]{64}$/.test(hash)) return;
  const receipt = await rpc("eth_getTransactionReceipt", [hash]);
  if (!receipt || receipt.status !== "0x1" || receipt.contractAddress?.toLowerCase() !== address) return;
  const [runtime, block] = await Promise.all([
    rpc("eth_getCode", [address, "latest"]),
    rpc("eth_getBlockByNumber", [receipt.blockNumber, false]),
  ]);
  if (runtime !== artifact.deployedBytecode || !block || block.hash !== receipt.blockHash) {
    throw new Error("The recorded Accord deployment failed its runtime or block check. Inspect the chain before deploying.");
  }
  return {
    address,
    abi: artifact.abi,
    chainId,
    networkId: chainId,
    blockNumber: Number(BigInt(receipt.blockNumber)),
    blockHash: block.hash,
    transactionHash: hash,
    runtimeHash: keccak256(runtime),
  };
}

async function findDeployment(artifact, network) {
  const candidates = [artifact.networks?.[chainId], readJson(indexFile(network)), readJson(frontendFile)];
  for (const candidate of candidates) {
    const deployment = await verifyDeployment(artifact, candidate);
    if (deployment) return deployment;
  }
}

function synchronizeDeployment(deployment, network) {
  privateDirectory();
  fs.mkdirSync(path.dirname(indexFile(network)), { recursive: true, mode: 0o700 });
  writeJson(indexFile(network), deployment);
  writeJson(frontendFile, deployment);
}

async function main() {
  const network = await verifyNetwork();
  const artifact = readArtifact();
  if (!artifact) throw new Error("Compile Accord before exporting its deployment.");
  const deployment = await verifyDeployment(artifact, artifact.networks?.[chainId]);
  if (!deployment) throw new Error("Truffle has no verified Accord deployment on the current chain.");
  synchronizeDeployment(deployment, network);
  console.log(`Exported Accord ${deployment.address} at block ${deployment.blockNumber}.`);
}

if (require.main === module) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { readArtifact, findDeployment, synchronizeDeployment };
