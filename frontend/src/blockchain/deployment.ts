import type { types } from "web3";
import { keccak256 } from "web3-utils";
import { sha256 } from "../utils/documents";
import { address, bytes, chainId, hash, hex, invalid, limitedText, object, quantity, rpc, time, type Provider } from "./rpc";

const runtimeHash = "0x56b5d5758c0924b7569cf362faf763b07417f3fb36e10b1db63fe6a2c4fe12b0";
const abiHash = "0xf8865bc43b6730a6ed1c6b057fee94cb8648540381c6f49805e695f2a8af8b96";

export class DeploymentError extends Error {}

export async function readDeployment() {
  try {
    const response = await fetch("/accord-deployment.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json") || !response.body) {
      throw new Error();
    }
    const data = object(JSON.parse(await limitedText(response, 65536)));
    if (!Array.isArray(data.abi)) throw new Error();
    // Truffle can emit legacy aliases for the stateMutability field.
    const abi = data.abi.map((fragment: unknown) => {
      const entry = object(fragment);
      const { constant, payable } = entry;
      if (constant !== undefined && (constant !== true || !["view", "pure"].includes(String(entry.stateMutability)))) {
        throw new Error();
      }
      if (payable !== undefined && (payable !== true || entry.stateMutability !== "payable")) throw new Error();
      const canonical = { ...entry };
      delete canonical.constant;
      delete canonical.payable;
      return canonical;
    });
    if (data.chainId !== Number(chainId) || data.networkId !== Number(chainId) ||
        data.runtimeHash !== runtimeHash ||
        (await sha256(new TextEncoder().encode(JSON.stringify(abi)))) !== abiHash ||
        typeof data.blockNumber !== "number" || !Number.isSafeInteger(data.blockNumber) || data.blockNumber < 1) {
      throw new Error();
    }
    return {
      address: address(data.address),
      abi: abi as unknown as types.ContractAbi,
      blockNumber: BigInt(data.blockNumber),
      blockHash: hash(data.blockHash),
      transactionHash: hash(data.transactionHash),
      runtimeHash,
    };
  } catch {
    throw new DeploymentError("Accord’s local deployment configuration is missing or invalid. Run npm run deploy, then retry.");
  }
}

export type Deployment = Awaited<ReturnType<typeof readDeployment>>;

export function decodeBlock(value: unknown, expected?: bigint) {
  const block = object(value);
  const number = quantity(block.number);
  if (expected !== undefined && expected !== number) invalid();
  return { number, timestamp: time(quantity(block.timestamp)), hash: hash(block.hash) };
}

export async function verifyDeployment(provider: Provider, config: Deployment) {
  const [network, version, code, rawBlock, rawReceipt] = await Promise.all([
    rpc(provider, "net_version"),
    rpc(provider, "web3_clientVersion"),
    rpc(provider, "eth_getCode", [config.address, "latest"]),
    rpc(provider, "eth_getBlockByNumber", [hex(config.blockNumber), false]),
    rpc(provider, "eth_getTransactionReceipt", [config.transactionHash]),
  ]);
  if (network !== "1337" || typeof version !== "string" || !version.startsWith("Ganache/v7.9.2/")) {
    throw new DeploymentError("Select Ganache 7.9.2 at 127.0.0.1:8545 with chain and network ID 1337.");
  }
  try {
    const runtime = bytes(code, 24576);
    const block = decodeBlock(rawBlock, config.blockNumber);
    const receipt = object(rawReceipt);
    if (keccak256(runtime) !== config.runtimeHash || block.hash !== config.blockHash ||
        hash(receipt.blockHash) !== config.blockHash || hash(receipt.transactionHash) !== config.transactionHash ||
        address(receipt.contractAddress) !== config.address || quantity(receipt.status) !== 1n) invalid();
  } catch {
    throw new DeploymentError("The expected Accord deployment is missing or changed. If Ganache was reset, run npm run deploy and retry.");
  }
}
