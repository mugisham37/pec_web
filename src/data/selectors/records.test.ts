import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../seed/index.ts";
import type { Notification } from "../../domain/index.ts";
import {
  dayGroup,
  deleteBlock,
  missingDocuments,
  notificationView,
  retainUntil,
  snoozeUntil,
  uniqueName,
  visibleDocuments,
} from "./records.ts";

const db = buildSeed();
const user = (n: string) => db.users.find((u) => u.name === n)!;

test("retention: tax files kept 10 years, company files free unless locked", () => {
  assert.equal(
    retainUntil({ folder: "tax", uploadedAt: "2026-12-12T10:00:00Z" }),
    "2036-12-12",
  );
  assert.match(
    deleteBlock(
      { folder: "tax", uploadedAt: "2026-12-12T10:00:00Z", locked: false },
      "2026-12-21",
    )!,
    /Kept until 2036/,
  );
  assert.equal(
    deleteBlock(
      { folder: "tax", uploadedAt: "2015-01-01T10:00:00Z", locked: false },
      "2026-12-21",
    ),
    undefined,
  );
  assert.equal(
    deleteBlock({
      folder: "company",
      uploadedAt: "2026-01-01T10:00:00Z",
      locked: false,
    }),
    undefined,
  );
  assert.match(
    deleteBlock({
      folder: "company",
      uploadedAt: "2026-01-01T10:00:00Z",
      locked: true,
    })!,
    /locked/,
  );
});

test("visibleDocuments: CEO sees everything, a department manager only their department and own uploads", () => {
  assert.equal(
    visibleDocuments(db, user("Patrick Nshuti")).length,
    db.documents.length,
  );
  const jb = user("Jean Bosco Habimana");
  const mine = visibleDocuments(db, jb);
  assert.ok(mine.length > 0 && mine.length < db.documents.length);
  assert.ok(!mine.some((d) => d.folder === "tax"));
});

test("missingDocuments points at real records", () => {
  for (const m of missingDocuments(db)) assert.ok(m.href.startsWith("/"));
});

test("uniqueName appends a counter", () => {
  assert.equal(uniqueName("a.pdf", []), "a.pdf");
  assert.equal(uniqueName("a.pdf", ["a.pdf", "a (2).pdf"]), "a (3).pdf");
});

const n = (p: Partial<Notification>): Notification => ({
  id: Math.random().toString(36),
  createdAt: "2026-12-21T07:00:00Z",
  userId: "u",
  type: "approval",
  module: "operations",
  title: "t",
  body: "b",
  href: "/",
  ...p,
});

test("notificationView: tabs, type counts, snoozed and muted are hidden", () => {
  const list = [
    n({}),
    n({ type: "mention" }),
    n({ type: "payment", readAt: "2026-12-21T08:00:00Z" }),
    n({ snoozedUntil: "2026-12-22T06:00:00Z" }),
    n({ doneAt: "2026-12-21T08:00:00Z" }),
    n({ type: "stock" }),
  ];
  const v = notificationView(list, {
    tab: "unread",
    type: "all",
    nowIso: "2026-12-21T09:00:00Z",
    muted: ["alerts"],
  });
  assert.deepEqual(v.tabCounts, { unread: 2, all: 3, mentions: 1, done: 1 });
  assert.equal(v.typeCounts.approvals, 1);
  assert.equal(v.snoozed.length, 1);
  assert.equal(v.mutedHidden, 1);
  assert.equal(
    notificationView(list, {
      tab: "all",
      type: "money",
      nowIso: "2026-12-21T09:00:00Z",
    }).items.length,
    1,
  );
});

test("snooze presets and day groups use Kigali days", () => {
  const mon = new Date("2026-12-21T07:30:00Z"); // Monday 09:30 Kigali
  assert.equal(snoozeUntil("tomorrow", mon), "2026-12-22T06:00:00.000Z");
  assert.equal(snoozeUntil("monday", mon), "2026-12-28T06:00:00.000Z");
  assert.equal(dayGroup("2026-12-20T10:00:00Z", "2026-12-21"), "yesterday");
});

test("contracts are Expiring in their last 90 days (design rule)", async () => {
  const { contractState } = await import("./compliance.ts");
  const c = { ...buildSeed().contracts.find((x) => x.status === "active")!, end: "2027-03-20" };
  assert.equal(contractState(c, "2026-12-21"), "expiring"); // 89 days out
  assert.equal(contractState(c, "2026-12-01"), "active"); // 109 days out
  assert.equal(contractState(c, "2027-03-21"), "expired");
});
