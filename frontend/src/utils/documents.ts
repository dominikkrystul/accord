import type { Digest, DocumentInfo } from "../types/accord";

export const maxDocumentBytes = 16 * 1024 * 1024;

export async function sha256(data: BufferSource): Promise<Digest> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("SHA-256 is unavailable. Open Accord in a secure browser context on localhost.");
  }
  const digest = await crypto.subtle.digest("SHA-256", data);
  return `0x${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export async function hashDocument(file: Pick<File, "size" | "arrayBuffer">): Promise<Digest> {
  if (file.size > maxDocumentBytes) throw new Error("Choose a file of 16 MiB or less.");
  if (!globalThis.crypto?.subtle) {
    throw new Error("SHA-256 is unavailable. Open Accord in a secure browser context on localhost.");
  }
  return sha256(await file.arrayBuffer());
}

export function documentSelection() {
  let selection = 0;
  let running = false;
  let next: (() => Promise<void>) | undefined;
  return {
    clear() {
      selection++;
      next = undefined;
    },
    async hash(file: File, publish: (result: DocumentInfo) => void) {
      const version = ++selection;
      const info = { name: file.name, size: file.size, digest: "" };
      publish({ ...info, busy: true });
      next = async () => {
        try {
          const digest = await hashDocument(file);
          if (selection === version) publish({ ...info, digest });
        } catch (error) {
          if (selection === version) {
            publish({ ...info, error: error instanceof Error ? error.message : "Unable to read the file." });
          }
        }
      };
      if (running) return;
      running = true;
      try {
        while (next) {
          const read = next;
          next = undefined;
          await read();
        }
      } finally {
        running = false;
      }
    },
  };
}
