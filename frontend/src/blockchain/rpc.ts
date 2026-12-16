import type { Address, Digest } from "../types/accord";
import { maxUint, validAddress } from "../utils/agreements";

export const rpcUrl = "http://127.0.0.1:8545";
export const chainId = 1337n;

export interface Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, listener: () => void): void;
  removeListener?(event: string, listener: () => void): void;
  isMetaMask?: boolean;
}

export function invalid(): never {
  throw new Error("Ganache returned invalid data. Check the local network and redeploy if needed.");
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

export function bytes(value: unknown, max: number, exact?: number): Digest {
  if (typeof value !== "string" || value.length > 2 + max * 2 ||
      (exact !== undefined && value.length !== 2 + exact * 2) ||
      !/^0x(?:[a-f\d]{2})*$/i.test(value)) invalid();
  return value.toLowerCase() as Digest;
}

export const hash = (value: unknown) => bytes(value, 32, 32);
export const hex = (value: bigint) => "0x" + value.toString(16);

export function uint(value: unknown, max = maxUint): bigint {
  if (typeof value !== "bigint" || value < 0n || value > max) invalid();
  return value;
}

export function quantity(value: unknown): bigint {
  if (typeof value !== "string" || value.length > 66 || !/^0x(?:0|[1-9a-f][a-f\d]*)$/i.test(value)) invalid();
  return BigInt(value);
}

export function address(value: unknown): Address {
  if (typeof value !== "string" || !validAddress(value)) invalid();
  return value.toLowerCase() as Address;
}

export function accounts(value: unknown): Address[] {
  if (!Array.isArray(value) || value.length > 32) invalid();
  return value.map(address);
}

export function time(value: unknown): bigint {
  return uint(value, 8640000000000n);
}

export function errorCode(error: unknown): unknown {
  return error && typeof error === "object" && "code" in error ? error.code : undefined;
}

export function rpc(provider: Provider, method: string, params?: unknown[]) {
  return new Promise<unknown>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("The local RPC request timed out. Check Ganache and the wallet connection.")),
      8000,
    );
    Promise.resolve().then(() => provider.request({ method, params })).then(resolve, reject)
      .finally(() => clearTimeout(timeout));
  });
}

export async function mapBounded<T, R>(
  list: readonly T[],
  work: (item: T) => Promise<R>,
  concurrency = 4,
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < list.length; i += concurrency) {
    results.push(...await Promise.all(list.slice(i, i + concurrency).map(work)));
  }
  return results;
}

export async function limitedText(response: Response, limit: number): Promise<string> {
  if (!response.ok || !response.body) throw new Error("The local endpoint did not respond successfully.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let result = "";
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return result + decoder.decode();
      size += value.byteLength;
      if (size > limit) throw new Error("The local endpoint returned too much data.");
      result += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

export const localRpc: Provider = {
  async request({ method, params }) {
    let response: Response;
    try {
      response = await fetch(rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params ?? [] }),
        signal: AbortSignal.timeout(7000),
        redirect: "error",
      });
    } catch {
      throw new Error("Could not reach Ganache at 127.0.0.1:8545. Start it and retry.");
    }
    const message = object(JSON.parse(await limitedText(response, 196608)));
    if (message.id !== 1 || message.jsonrpc !== "2.0") invalid();
    if (message.error) throw message.error;
    if (!("result" in message)) invalid();
    return message.result;
  },
};
