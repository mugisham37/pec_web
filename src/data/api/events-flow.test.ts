import { test } from "node:test";
import assert from "node:assert/strict";

// Minimal browser globals so the demo store and session work under node.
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

test("percent shares add up to 100 and slugs avoid reserved words", async () => {
  const { percentShares, slugFor } = await import("../selectors/events.ts");
  assert.deepEqual(percentShares([420, 610, 124, 80]), [34, 49, 10, 7]);
  assert.equal(
    percentShares([1, 1, 1]).reduce((a, b) => a + b, 0),
    100,
  );
  assert.equal(slugFor("Sell", []), "sell-event");
  assert.equal(
    slugFor("Kigali Jazz Night", ["kigali-jazz-night"]),
    "kigali-jazz-night-2",
  );
});

test("create → publish → sell (basket) → receipt VAT → check in every verdict → offline sync conflict", async () => {
  const { userId } = await import("../seed/people.ts");
  mem.set(
    "pec:session",
    JSON.stringify({
      userId: userId("Eric Habimana"),
      expiresAt: Date.now() + 3_600_000,
    }),
  );
  const api = await import("./events.ts");
  const { getDb } = await import("../db.ts");
  const { checkInVerdict, doorCounter } =
    await import("../selectors/events.ts");
  const { now } = await import("../clock.ts");

  const ev = await api.createEventDraft({
    name: "Umuganura Night",
    type: "concert",
    venue: "Camp Kigali",
    date: "2026-12-21",
    time: "09:00",
    endTime: "23:00",
    capacity: 300,
  });
  await assert.rejects(
    api.publishEvent(ev.slug),
    /at least one ticket category/,
  );
  await assert.rejects(
    api
      .saveEventSetup(ev.slug, {
        categories: [
          {
            name: "Regular",
            price: 10_000,
            quantity: 400,
            salesStart: "2026-12-01",
            salesEnd: "2026-12-21",
          },
        ],
      })
      .then(() => api.publishEvent(ev.slug)),
    /exceed venue capacity/,
  );
  await api.saveEventSetup(ev.slug, {
    categories: [
      {
        name: "Regular",
        price: 10_000,
        quantity: 250,
        salesStart: "2026-12-01",
        salesEnd: "2026-12-21",
        maxPerOrder: 10,
      },
      {
        name: "VIP",
        price: 40_000,
        quantity: 50,
        salesStart: "2026-12-01",
        salesEnd: "2026-12-21",
        gate: "Gate 2",
        maxPerOrder: 4,
      },
    ],
  });
  await api.publishEvent(ev.slug);
  const [regular, vip] = getDb()
    .ticketTypes.filter((t) => t.eventId === ev.id)
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

  await assert.rejects(
    api.sellOrder({
      eventId: ev.id,
      lines: [{ ticketTypeId: vip!.id, qty: 5 }],
      buyerName: "A",
      method: "cash",
    }),
    /Max 4 per order/,
  );
  const sold = await api.sellOrder({
    eventId: ev.id,
    lines: [
      { ticketTypeId: regular!.id, qty: 2 },
      { ticketTypeId: vip!.id, qty: 1 },
    ],
    buyerName: "Jean Claude Mugabo",
    buyerPhone: "+250 788 104 552",
    method: "momo",
    reference: "MP261221.1452.C55310",
  });
  assert.equal(sold.tickets, 3);
  await assert.rejects(
    api.sellOrder({
      eventId: ev.id,
      lines: [{ ticketTypeId: regular!.id, qty: 1 }],
      buyerName: "B",
      method: "momo",
      reference: "mp261221.1452.c55310",
    }),
    /already used on order/,
  );

  const order = await api.getOrder(sold.orderRef);
  assert.equal(order.total, 60_000);
  assert.equal(order.vat, 9_153); // 60,000 × 18/118
  const [t1, t2] = order.lines[0]!.tickets;
  const vipTicket = order.lines[1]!.tickets[0]!;

  // Event starts 09:00 = now (doors 08:00): open.
  const ok = await api.checkIn(ev.id, t1!.code.toLowerCase(), "Gate 1");
  assert.equal(ok.verdict, "valid");
  assert.equal(
    (await api.checkIn(ev.id, t1!.code, "Gate 1")).verdict,
    "already-used",
  );
  assert.equal(
    (await api.checkIn(ev.id, "NOPE-123", "Gate 1")).verdict,
    "not-found",
  );
  assert.equal(
    (await api.checkIn(ev.id, vipTicket.code, "Gate 1")).verdict,
    "wrong-gate",
  );
  assert.equal(
    (await api.checkIn(ev.id, vipTicket.code, "Gate 1", { allowGate: true }))
      .verdict,
    "valid",
  );
  const other = getDb().tickets.find(
    (t) => t.eventId === "evt-kigali-jazz-night" && t.status === "valid",
  )!;
  assert.equal(
    (await api.checkIn(ev.id, other.code, "Gate 1")).verdict,
    "wrong-event",
  );
  assert.equal(
    (await api.checkIn("evt-kigali-jazz-night", other.code, "Gate 1")).verdict,
    "not-yet-open",
  );
  const pending = getDb().ticketSales.find(
    (s) => s.eventId === "evt-kigali-jazz-night" && s.status === "pending",
  )!;
  const pendingTicket = getDb().tickets.find((t) => t.saleId === pending.id)!;
  assert.equal(
    checkInVerdict(getDb(), {
      eventId: pending.eventId,
      code: pendingTicket.code,
      gate: "Gate 1",
      now: now(),
    }).verdict,
    "unpaid",
  );

  // Refund the remaining regular ticket's order isn't allowed (one ticket used) → refund a fresh order.
  const fresh = await api.sellOrder({
    eventId: ev.id,
    lines: [{ ticketTypeId: regular!.id, qty: 1 }],
    buyerName: "Refund Me",
    method: "cash",
  });
  const freshSale = getDb().ticketSales.find(
    (s) => s.orderRef === fresh.orderRef,
  )!;
  await api.refundSale(freshSale.id, "Changed plans");
  const freshTicket = getDb().tickets.find((t) => t.saleId === freshSale.id)!;
  assert.equal(
    (await api.checkIn(ev.id, freshTicket.code, "Gate 1")).verdict,
    "refunded",
  );

  // Offline: two devices let t2 in; the second sync is a conflict.
  const q = {
    code: t2!.code,
    gate: "Gate 1",
    at: "2026-12-21T09:31:00+02:00",
    deviceId: "phone-a",
    ticketId: t2!.id,
  };
  assert.deepEqual((await api.syncCheckIns(ev.id, [q])).conflicts, []);
  const again = await api.syncCheckIns(ev.id, [
    { ...q, gate: "Gate 2", deviceId: "phone-b" },
  ]);
  assert.equal(again.conflicts.length, 1);
  const counter = doorCounter(getDb(), ev.id);
  assert.equal(counter.sold, 3);
  assert.equal(counter.checkedIn, 3);
});

test("close: blocked by the missing receipt until it is attached; figures lock", async () => {
  const api = await import("./events.ts");
  const report = await api.getEventReport("kigali-food-festival");
  const receipts = report.checklist.find((i) => i.id === "receipts")!;
  assert.equal(receipts.state, "blocked");
  await assert.rejects(
    api.closeEvent("kigali-food-festival"),
    /Couldn't close the event/,
  );
  const missing = report.money.costs.flatMap((c) => c.missingReceipts);
  assert.equal(missing.length, 1);
  await api.attachReceipt(missing[0]!.billId, "generator.pdf", 120_000);
  const after = await api.getEventReport("kigali-food-festival");
  assert.ok(
    after.checklist.every((i) => i.state !== "blocked"),
    JSON.stringify(after.checklist),
  );
  const pct = after.channels.reduce((s, c) => s + c.count, 0);
  assert.equal(pct, after.summary.sold);
  const over = after.money.costs.some((c) => c.actual > c.budget * 1.1);
  if (over)
    await assert.rejects(api.closeEvent("kigali-food-festival"), /Explain/);
  await api.closeEvent(
    "kigali-food-festival",
    "Staffing ran over because of rain delays.",
  );
  await assert.rejects(
    api.saveEventSetup("kigali-food-festival", {
      checkout: { collectPhone: true, showRemaining: true },
    }),
    /locked/,
  );
});
