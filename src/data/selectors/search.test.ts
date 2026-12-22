import { test } from "node:test";
import assert from "node:assert/strict";
import type { PermissionUser } from "../../domain/permissions.ts";
import { buildSeed } from "../seed/index.ts";
import { buildSearchIndex, scoreDoc, searchDocs, type SearchDoc } from "./search.ts";

const db = buildSeed();
const docs = buildSearchIndex(db);
const u = (id: string, role: PermissionUser["role"], extra: Partial<PermissionUser> = {}): PermissionUser => ({ id, role, status: "active", ...extra });
const ceo = u("usr-patrick-nshuti", "ceo");
const evStaff = u("usr-aline-mukamana", "department-staff", { department: "events" });

const doc = (over: Partial<SearchDoc>): SearchDoc => ({ id: "d", kind: "supplier", module: "invoices", title: "x", subtitle: "", href: "/", keywords: [], ...over });

test("ranking: exact ref/TIN > title prefix > word prefix > substring > keyword", () => {
  const q = "kigali stage";
  assert.equal(scoreDoc(doc({ title: "Kigali Stage Hire" }), q), 60);
  assert.equal(scoreDoc(doc({ title: "Hire of Kigali Stage" }), q), 40);
  assert.equal(scoreDoc(doc({ title: "Kig Sta" }), "kig sta"), 60);
  assert.equal(scoreDoc(doc({ title: "Rent for Kigalistage" }), "galist"), 20);
  assert.equal(scoreDoc(doc({ title: "Bill", keywords: ["Kigali Stage Ltd"] }), q), 10);
  assert.equal(scoreDoc(doc({ title: "a", ids: ["109887214"] }), "109 887 214"), 100);
  assert.equal(scoreDoc(doc({ title: "a", ref: "REQ-2026-0066" }), "req-2026-0066"), 100);
  assert.equal(scoreDoc(doc({ title: "Kigali", open: true, date: "2026-12-20" }), "kig", "2026-12-21"), 75);
  assert.equal(scoreDoc(doc({ title: "Nothing" }), "zzz"), 0);
  assert.equal(scoreDoc(doc({ title: "Accents Aimée" }), "aimee"), 40);
});

test("exact supplier TIN is the top result", () => {
  const s = db.suppliers[0];
  const r = searchDocs(docs, ceo, s.tin);
  assert.equal(r.top?.id, s.id);
});

test("permission filter runs before counting", () => {
  const re = searchDocs(docs, ceo, "a");
  const staff = searchDocs(docs, evStaff, "a");
  assert.ok(re.hits.some((h) => h.module === "real-estate"));
  assert.ok(!staff.hits.some((h) => h.module === "real-estate" || h.module === "invoices"));
  assert.equal(staff.counts.all, staff.hits.length);
  assert.ok(staff.counts.all < re.counts.all);
  assert.equal(staff.counts.money, staff.hits.filter((h) => ["requisition", "bill", "invoice", "supplier"].includes(h.kind)).length);
  // Staff see a light people directory.
  assert.ok(searchDocs(docs, evStaff, "Diane").hits.some((h) => h.kind === "person"));
  // Own requisitions only.
  assert.ok(staff.hits.filter((h) => h.kind === "requisition").every((h) => h.ownerId === evStaff.id));
});

test("scope counts add up", () => {
  const r = searchDocs(docs, ceo, "e");
  assert.equal(r.counts.money + r.counts.records + r.counts.people, r.counts.all);
  assert.equal(searchDocs(docs, ceo, "e", "money").hits.length, r.counts.money);
});

test("batch-2 pages are navigation results, guarded", async () => {
  const { pageDocs } = await import("./search.ts");
  const ceoPages = pageDocs(ceo, [], "2026-12-22");
  const staffPages = pageDocs(evStaff, [], "2026-12-22");
  for (const t of ["Company profile", "Import data", "Audit log", "PAYE return 2026-12", "My profile"])
    assert.ok(searchDocs(ceoPages, ceo, t).hits.some((h) => h.kind === "page" && h.title === t), t);
  assert.ok(staffPages.some((p) => p.href === "/profile"));
  assert.ok(!staffPages.some((p) => p.href === "/settings/taxes" || p.href === "/settings/import"));
  const r = searchDocs([...docs, ...ceoPages], ceo, "paye");
  assert.equal(r.counts.actions, r.hits.filter((h) => h.kind === "page" || h.kind === "action").length);
  assert.equal(r.counts.money + r.counts.records + r.counts.people + r.counts.actions, r.counts.all);
});
