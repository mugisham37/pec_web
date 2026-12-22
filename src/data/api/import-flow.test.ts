import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: () => null, get length() { return mem.size; } },
});

async function setup() {
  const { userId } = await import("../seed/people.ts");
  const as = (name: string) => mem.set("pec:session", JSON.stringify({ userId: userId(name), expiresAt: Date.now() + 3_600_000 }));
  const imports = await import("./imports.ts");
  const db = await import("../db.ts");
  const rules = await import("../../domain/import-rules.ts");
  const { importContext } = await import("../selectors/import.ts");
  const { parseCsv } = await import("../../lib/csv.ts");
  const { trialBalance } = await import("../selectors/statements.ts");
  return { as, imports, ...db, ...rules, importContext, parseCsv, trialBalance };
}

const sampleRows = async () => {
  const { parseCsv, autoMatch, IMPORT_TYPES } = await setup();
  const [h, ...data] = parseCsv(readFileSync(new URL("../../../public/samples/tenants_kacyiru_2026.csv", import.meta.url), "utf8"));
  const m = autoMatch(h!, IMPORT_TYPES.tenants.fields);
  assert.ok(h!.every((x) => m[x]!.field), "every sample column auto-matches");
  return data.map((r) => Object.fromEntries(h!.map((x, i) => [m[x]!.field!, r[i] ?? ""])));
};

test("sample tenants file: 231 ready / 12 warnings / 5 errors; fix-all; import + undo", async () => {
  const { as, imports, getDb, resetDemoData, checkRows, importCounts, importContext, fixAll, update } = await setup();
  resetDemoData();
  as("Eric Mugabo");
  let rows = await sampleRows();
  assert.equal(rows.length, 248);
  let checked = checkRows("tenants", rows, importContext(getDb()));
  assert.deepEqual(importCounts(checked), { ready: 231, warnings: 12, errors: 5, duplicates: 0 });
  const r14 = checked[13]!;
  assert.equal(r14.issues.unit?.message, "Unit not found");
  assert.equal(r14.issues.unit?.suggestion, "B-07");
  assert.match(checked[199]!.message!, /Unit already let to/);
  // "Fix all like this (3)" turns the rent-as-text warnings into ready rows.
  rows = fixAll(rows, checked, "rent", "amount-text");
  checked = checkRows("tenants", rows, importContext(getDb()));
  assert.deepEqual(importCounts(checked), { ready: 234, warnings: 9, errors: 5, duplicates: 0 });

  const ok = checked.filter((c) => c.status === "ready" || c.status === "warning").map((c) => rows[c.row - 1]!);
  const tenants = getDb().tenants.length;
  let job = await imports.runImport({ type: "tenants", fileName: "tenants_kacyiru_2026.csv", rows: ok.slice(0, 50), fileRows: 248 });
  job = await imports.runImport({ type: "tenants", fileName: "tenants_kacyiru_2026.csv", rows: ok.slice(50), jobId: job.id });
  assert.equal(getDb().tenants.length, tenants + 243);
  assert.equal(job.results.created, 243);
  assert.equal(job.results.skipped, 5);
  const leases = job.created.filter((l) => l.type === "lease");
  assert.equal(leases.length, 5, "rows with a vacant unit also get a lease");
  // A second check: leased rows now clash on their unit, the rest are already in PEC.
  assert.deepEqual(importCounts(checkRows("tenants", rows, importContext(getDb()))), { ready: 0, warnings: 0, errors: 10, duplicates: 238 });

  // One lease gets a payment → its tenant and lease are kept on undo.
  const paid = leases[0]!.id;
  const { insert } = await import("../db.ts");
  insert("rentPayments", { ...getDb().rentPayments[0]!, id: "rp-test", leaseId: paid });
  const r = await imports.undoImport(job.id);
  assert.equal(r.kept.length, 2);
  assert.equal(getDb().tenants.length, tenants + 1);
  assert.ok(getDb().leases.some((l) => l.id === paid));
  assert.equal(getDb().importJobs.find((j) => j.id === job.id)!.status, "undone");
  void update;
});

test("properties, products, customers, suppliers import and undo; staff get 403; expired undo rejected", async () => {
  const { as, imports, getDb, resetDemoData, checkRows, importContext, importCounts } = await setup();
  resetDemoData();
  as("Eric Mugabo");
  const props = [
    { property: "Kimironko Terrace", landlord: getDb().landlords[0]!.name, propertyType: "apartments", district: "Gasabo", unit: "A-01", rent: "300,000" },
    { property: "Kimironko Terrace", landlord: getDb().landlords[0]!.name, propertyType: "Apartments", district: "gasabo", unit: "A-02", rent: "320000" },
    { property: "Kacyiru Heights", landlord: getDb().landlords[0]!.name, propertyType: "apartments", district: "Gasabo", unit: "A-01", rent: "1" },
  ];
  assert.deepEqual(importCounts(checkRows("properties", props, importContext(getDb()))), { ready: 2, warnings: 0, errors: 1, duplicates: 0 });
  const pj = await imports.runImport({ type: "properties", fileName: "p.csv", rows: props });
  assert.equal(pj.created.filter((l) => l.type === "property").length, 1);
  assert.equal(pj.created.filter((l) => l.type === "unit").length, 2);

  const sup = getDb().suppliers[0]!;
  const products = [{ sku: "zz-001", name: "Test kettle", category: "home-kitchen", supplier: sup.name, price: "25,000", cost: "18000", stock: "12" }, { sku: getDb().products[0]!.sku, name: "Dup", category: "beauty", supplier: sup.name, price: "1", cost: "1", stock: "0" }];
  const c = checkRows("products", products, importContext(getDb()));
  assert.equal(c[1]!.status, "duplicate");
  const prj = await imports.runImport({ type: "products", fileName: "pr.csv", rows: products });
  assert.equal(prj.results.created, 1);
  const p = getDb().products.find((x) => x.sku === "ZZ-001")!;
  assert.ok(getDb().stockMovements.some((m) => m.reason === "opening" && getDb().variants.find((v) => v.id === m.variantId)?.productId === p.id));
  await imports.undoImport(prj.id);
  assert.ok(!getDb().products.some((x) => x.sku === "ZZ-001"));
  assert.ok(!getDb().variants.some((v) => v.productId === p.id));

  const cj = await imports.runImport({ type: "customers", fileName: "c.csv", rows: [{ name: "Test Customer", phone: "0788 123 456" }, { name: "No contact" }] });
  assert.equal(cj.results.created, 1);
  const sj = await imports.runImport({ type: "suppliers", fileName: "s.csv", rows: [{ name: "Kivu Packaging", tin: "123 456 789", terms: "30" }, { name: "No TIN" }] });
  assert.equal(sj.results.created, 1);
  assert.equal(getDb().suppliers.at(-1)!.tin, "123456789");

  as("Aline Mukamana");
  await assert.rejects(imports.runImport({ type: "tenants", fileName: "x.csv", rows: [] }), /access/);
  as("Eric Mugabo");
  await assert.rejects(imports.undoImport("imp-0001"), /24 hours/);
});

test("opening balances via runImport post against Opening balance equity and undo reverses them", async () => {
  const { as, imports, getDb, resetDemoData, setCompany, trialBalance } = await setup();
  resetDemoData();
  as("Diane Kamanzi");
  setCompany((c) => ({ ...c, booksStart: "2026-12-01" }));
  const acc = getDb().accounts[0]!;
  const rows = [{ account: acc.name, balance: "1 000 000 RWF", asOf: "01/12/2026" }, { account: acc.name, balance: "5", asOf: "02/12/2026" }];
  const job = await imports.runImport({ type: "opening-balances", fileName: "ob.csv", rows });
  assert.equal(job.results.created, 1, "wrong as-of date is an error");
  assert.equal(getDb().accounts[0]!.openingBalance, 1_000_000);
  const tb = trialBalance(getDb(), "2026-12-31");
  assert.ok(tb.balanced);
  assert.ok(tb.rows.some((r) => r.code === "3000"));
  await imports.undoImport(job.id);
  assert.equal(getDb().accounts[0]!.openingBalance, acc.openingBalance);
});
