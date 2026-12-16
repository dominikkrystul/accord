import type { Address, Digest, Write } from "../types/accord";
import { expectedEvents } from "./contract";
import { address, hash, object, quantity } from "./rpc";

const key = (deployment: Digest) => "accord.pending.v1." + deployment;

export interface Pending {
  deployment: Digest;
  sender: Address;
  inputHash: Digest;
  method: Write["method"];
  value: string;
  id?: string;
  hash?: Digest;
}

export function loadPending(deployment: Digest): Pending | undefined {
  const input = localStorage.getItem(key(deployment));
  if (input === null) return;
  if (input.length > 1024) throw new Error("The saved transaction cannot be read. Check MetaMask Activity before clearing site data.");
  const data = object(JSON.parse(input));
  const method = data.method;
  if (typeof method !== "string" || !Object.hasOwn(expectedEvents, method)) {
    throw new Error("The saved transaction cannot be read. Check MetaMask Activity before clearing site data.");
  }
  const id = data.id === undefined ? undefined : quantity(data.id).toString();
  if ((method === "createAgreement") !== (id === undefined)) throw new Error("Invalid saved agreement ID.");
  return {
    deployment: hash(data.deployment), sender: address(data.sender), inputHash: hash(data.inputHash),
    method: method as Write["method"], value: quantity(data.value).toString(),
    id, hash: data.hash === undefined ? undefined : hash(data.hash),
  };
}

export function storePending(deployment: Digest, entry?: Pending) {
  if (!entry) localStorage.removeItem(key(deployment));
  else {
    localStorage.setItem(key(deployment), JSON.stringify({
      ...entry, value: "0x" + BigInt(entry.value).toString(16),
      id: entry.id === undefined ? undefined : "0x" + BigInt(entry.id).toString(16),
    }));
  }
}
