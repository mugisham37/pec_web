/** Offline writes for the field apps: kept in IndexedDB until the server has them. */
/** `photo` is kept as a blob until the connection is back, then uploaded and referenced by the body. */
export type Queued = { id: string; url: string; body: unknown; photo?: Blob; error?: string };
export type Store = { all: () => Promise<Queued[]>; put: (item: Queued) => Promise<unknown>; remove: (id: string) => Promise<unknown> };

/**
 * Sends in order. The item's id is its idempotency key, so a resend is safe. A network failure
 * stops the run; a rejected item stays, marked, so nothing typed offline is ever lost.
 */
export async function flush(store: Store, send: (item: Queued) => Promise<unknown>) {
  for (const item of await store.all()) {
    try {
      await send(item);
      await store.remove(item.id);
    } catch (e) {
      if ((e as { code?: string }).code === "network") break;
      await store.put({ ...item, error: e instanceof Error ? e.message : String(e) });
    }
  }
}

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
let db: Promise<IDBDatabase> | undefined;
async function table(mode: IDBTransactionMode) {
  db ??= new Promise((resolve, reject) => {
    const open = indexedDB.open("pec-field", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("outbox", { keyPath: "id" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  return (await db).transaction("outbox", mode).objectStore("outbox");
}

/** Ids from `newKey()` start with the time, so key order is queue order. */
export const outbox: Store = {
  all: async () => done((await table("readonly")).getAll() as IDBRequest<Queued[]>),
  put: async (item) => done((await table("readwrite")).put(item)),
  remove: async (id) => done((await table("readwrite")).delete(id)),
};
