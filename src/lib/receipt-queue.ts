/**
 * Offline queue for captured receipts (IndexedDB, no library). Falls back to memory when IndexedDB is missing (tests).
 * shortcut: the demo API is in-memory, so flushing just replays saves into it.
 */
import type { ReceiptFields } from "../data/api/receipts.ts";

export type QueuedReceipt = {
  id: string;
  reqRef: string;
  fields: ReceiptFields;
  photo?: Blob;
  state: "queued" | "uploading" | "failed";
  attempts: number;
  error?: string;
  createdAt: string;
};

const DB_NAME = "pec-offline";
const STORE = "receiptQueue";
const EVT = "pec:receipt-queue";
const mem = new Map<string, QueuedReceipt>();
let cache: QueuedReceipt[] = [];

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((res) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => res(req.result);
    req.onerror = () => res(null);
  });
}
async function tx<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((res, rej) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function refresh() {
  const all = (await tx<QueuedReceipt[]>("readonly", (s) => s.getAll())) ?? [
    ...mem.values(),
  ];
  cache = all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(EVT));
  return cache;
}
async function put(item: QueuedReceipt) {
  if ((await tx("readwrite", (s) => s.put(item))) === undefined)
    mem.set(item.id, item);
  await refresh();
}
async function drop(id: string) {
  if ((await tx("readwrite", (s) => s.delete(id))) === undefined)
    mem.delete(id);
  await refresh();
}

export const queuedReceipts = () => cache;
export const loadQueue = refresh;
export function subscribeQueue(cb: () => void) {
  window.addEventListener(EVT, cb);
  return () => window.removeEventListener(EVT, cb);
}

export async function enqueueReceipt(
  reqRef: string,
  fields: ReceiptFields,
  photo?: Blob,
) {
  const item: QueuedReceipt = {
    id: `q-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    reqRef,
    fields,
    photo,
    state: "queued",
    attempts: 0,
    createdAt: new Date().toISOString(),
  };
  await put(item);
  return item;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Errors that retrying won't fix (validation, duplicates, permissions). */
const final = (e: unknown) =>
  typeof e === "object" &&
  e !== null &&
  "code" in e &&
  ["invalid", "conflict", "forbidden", "not-found"].includes(
    String((e as { code: string }).code),
  );

let running: Promise<{ sent: number; failed: number }> | null = null;
/**
 * Send queued receipts one by one, up to 3 tries with backoff; then "failed" (Retry puts it back).
 * `only` retries one item. Uploaded ones leave the queue.
 */
export function flushQueue(
  send: (q: QueuedReceipt) => Promise<unknown>,
  opts: { only?: string; backoffMs?: number } = {},
) {
  running ??= (async () => {
    let sent = 0;
    let failed = 0;
    for (const q of [...(await refresh())]) {
      if (opts.only ? q.id !== opts.only : q.state === "failed") continue;
      let item: QueuedReceipt = { ...q, state: "uploading", error: undefined };
      await put(item);
      for (;;) {
        try {
          await send(item);
          await drop(item.id);
          sent++;
          break;
        } catch (e) {
          item = {
            ...item,
            attempts: item.attempts + 1,
            error: e instanceof Error ? e.message : "Upload failed",
          };
          if (final(e) || item.attempts % 3 === 0) {
            await put({ ...item, state: "failed" });
            failed++;
            break;
          }
          await sleep((opts.backoffMs ?? 800) * 2 ** ((item.attempts % 3) - 1));
        }
      }
    }
    return { sent, failed };
  })().finally(() => (running = null));
  return running;
}
