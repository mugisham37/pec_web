import { test } from "node:test";
import assert from "node:assert/strict";
import { flush, type Queued, type Store } from "./outbox.ts";

test("sent items leave, rejected ones stay marked, a network error stops the run", async () => {
  const items = new Map<string, Queued>(["a", "b", "c", "d"].map((id) => [id, { id, url: "/x", body: null }]));
  const store: Store = { all: async () => [...items.values()], put: async (i) => items.set(i.id, i), remove: async (id) => items.delete(id) };
  const sent: string[] = [];
  await flush(store, async ({ id }) => {
    sent.push(id);
    if (id === "b") throw Object.assign(new Error("Already scanned"), { code: "conflict" });
    if (id === "c") throw Object.assign(new Error("offline"), { code: "network" });
  });
  assert.deepEqual(sent, ["a", "b", "c"]);
  assert.deepEqual([...items.keys()], ["b", "c", "d"]);
  assert.equal(items.get("b")!.error, "Already scanned");
});
