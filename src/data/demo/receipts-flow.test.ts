import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    key: () => null,
    get length() {
      return mem.size;
    },
  },
});

async function setup() {
  const { userId } = await import("../seed/people.ts");
  const as = (name: string) => mem.set("pec:session", JSON.stringify({ userId: userId(name), expiresAt: Date.now() + 3_600_000 }));
  const api = await import("./receipts.ts");
  const { getDb } = await import("../db.ts");
  const { reconcileView } = await import("../selectors/requisitions.ts");
  return { as, api, getDb, reconcileView };
}
const req = (getDb: () => { requisitions: { title: string; ref: string }[] }, title: string) => getDb().requisitions.find((r) => r.title === title)!;

test("S64 scan → validate → save → undo → return cash → send to Finance → visible in S35 reconcile", async () => {
  const { as, api, getDb, reconcileView } = await setup();
  const posters = req(getDb, "Jazz Night posters");
  as("Moses Iradukunda");
  const v0 = await api.getReceipts(posters.ref);
  assert.equal(v0.paid, 300_000);
  const date = v0.paidAt!;
  const base = { line: 0, vendor: "Twiga Print", date, source: "scan" as const };

  await assert.rejects(api.saveReceipt(posters.ref, { ...base, amount: 280_000, tin: "12345" }), /TIN must be 9 digits/);
  await assert.rejects(api.saveReceipt(posters.ref, { ...base, amount: 400_000 }), /5% above/);
  await assert.rejects(api.sendReceiptsToFinance(posters.ref), /first/);

  const saved = await api.saveReceipt(posters.ref, { ...base, amount: 280_000, ebm: "SDC-0042-118734", tin: "109887214", vat: 42_712, proofKind: "ebm" });
  assert.equal(saved.proofKind, "ebm");
  assert.equal(getDb().requisitions.find((r) => r.ref === posters.ref)!.status, "paid", "saving doesn't send");
  // undo
  await api.removeReceipt(posters.ref, saved.id);
  assert.equal((await api.getReceipts(posters.ref)).covered, 0);
  await api.saveReceipt(posters.ref, { ...base, amount: 280_000, ebm: "SDC-0042-118734", vat: 42_712 });

  // duplicate EBM on another request is blocked and names it
  const gen = req(getDb, "Generator purchase – Kacyiru Heights");
  as("Jean Bosco Habimana");
  const gd = (await api.getReceipts(gen.ref)).paidAt!;
  await assert.rejects(api.saveReceipt(gen.ref, { line: 1, vendor: "PowerGen", date: gd, amount: 400_000, ebm: "SDC-0042-118734", source: "upload" }), new RegExp(`already on ${posters.ref}`));
  // someone else can't add receipts to Moses's request
  await assert.rejects(api.saveReceipt(posters.ref, { ...base, amount: 1_000 }), /requester or Finance/);

  as("Moses Iradukunda");
  const v1 = await api.getReceipts(posters.ref);
  assert.equal(v1.coverage.remaining, 20_000);
  assert.match(v1.hint!, /return 20,000 RWF/);
  await assert.rejects(api.declareCashReturn(posters.ref, { amount: 30_000, reference: "MP1234" }), /Only 20,000/);
  await api.declareCashReturn(posters.ref, { amount: 20_000, reference: "MP261222.1430" });
  const sent = await api.sendReceiptsToFinance(posters.ref);
  assert.ok(sent.to);
  const r = getDb().requisitions.find((x) => x.ref === posters.ref)!;
  assert.equal(r.status, "receipts-submitted");
  // S35 reads the same receipts
  const rv = reconcileView(getDb(), r as never);
  assert.equal(rv.lines[0]!.receipt?.ebmNumber, "SDC-0042-118734");
  assert.ok(getDb().notifications.some((n) => n.title === `Receipts to check · ${posters.ref}`));
  await assert.rejects(api.saveReceipt(posters.ref, { ...base, amount: 1_000 }), /already with Finance/);
});

test("merged receipt reminder: Finance only, custom message, links to the receipts page", async () => {
  const { as, api, getDb } = await setup();
  const gen = req(getDb, "Generator purchase – Kacyiru Heights");
  as("Jean Bosco Habimana");
  await assert.rejects(api.sendReceiptReminder(gen.ref), /Only Finance/);
  as("Diane Kamanzi");
  await api.sendReceiptReminder(gen.ref, "Please send the generator receipts today.");
  const n = getDb().notifications.at(-1)!;
  assert.equal(n.body, "Please send the generator receipts today.");
  assert.equal(n.href, `/requisitions/${gen.ref}/receipts`);
});

test("offline queue: success leaves, network errors retry 3× then fail, validation fails at once, Retry resends one", async () => {
  const q = await import("../../lib/receipt-queue.ts");
  const { ApiError } = await import("./client.ts");
  const f = { line: 0, vendor: "X", amount: 1, date: "2026-12-01", source: "scan" as const };
  await q.enqueueReceipt("REQ-A", f);
  await q.enqueueReceipt("REQ-B", f);
  await q.enqueueReceipt("REQ-C", f);
  const calls = new Map<string, number>();
  const res = await q.flushQueue(
    async (item) => {
      calls.set(item.reqRef, (calls.get(item.reqRef) ?? 0) + 1);
      if (item.reqRef === "REQ-B") throw new ApiError("offline", "network");
      if (item.reqRef === "REQ-C") throw new ApiError("TIN must be 9 digits", "invalid");
    },
    { backoffMs: 1 },
  );
  assert.deepEqual(res, { sent: 1, failed: 2 });
  assert.equal(calls.get("REQ-B"), 3);
  assert.equal(calls.get("REQ-C"), 1);
  const left = await q.loadQueue();
  assert.deepEqual(left.map((x) => [x.reqRef, x.state]), [["REQ-B", "failed"], ["REQ-C", "failed"]]);
  const b = left[0]!;
  assert.deepEqual(await q.flushQueue(async () => {}, { only: b.id, backoffMs: 1 }), { sent: 1, failed: 0 });
  assert.deepEqual((await q.loadQueue()).map((x) => x.reqRef), ["REQ-C"]);
});
