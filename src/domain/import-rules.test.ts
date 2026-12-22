import { test } from "node:test";
import assert from "node:assert/strict";
import { autoMatch, checkRows, errorRows, IMPORT_TYPES, levenshtein, type ImportContext } from "./import-rules.ts";

const ctx: ImportContext = {
  today: "2026-12-22", booksStart: "2026-07-01", lockedMonths: ["2026-10"],
  properties: [{ id: "p1", name: "Kacyiru Heights", district: "Gasabo" }],
  units: [{ id: "u1", propertyId: "p1", label: "B-07" }, { id: "u2", propertyId: "p1", label: "A-03", occupiedBy: "Eric N." }],
  landlords: [], suppliers: [{ id: "s1", name: "Kigali Supplies", tin: "111222333" }],
  accounts: [{ id: "a1", name: "BK Main", numberMasked: "••4521" }], people: [], skus: [], statementKeys: [],
};

test("autoMatch: aliases (Tel, NID, Indangamuntu, Amazina) exact first, then partial", () => {
  const m = autoMatch(["Amazina", "Tel", "Indangamuntu", "Monthly rent (RWF)", "Notes"], IMPORT_TYPES.tenants.fields);
  assert.deepEqual([m.Amazina!.field, m.Tel!.field, m.Indangamuntu!.field, m["Monthly rent (RWF)"]!.field, m.Notes!.field], ["name", "phone", "nationalId", "rent", undefined]);
  assert.equal(m.Tel!.confidence, 1);
});

test("tenants: unit suggestion, unit already let, in-file duplicate, rent text is a warning", () => {
  const base = { name: "Jean Doe", phone: "0788123456", nationalId: "1 1990 8 0012345 6 01", property: "kacyiru heights" };
  const rows = checkRows("tenants", [
    { ...base, unit: "B-O7", rent: "500,000", leaseStart: "01/02/2026" },
    { ...base, nationalId: "1199080012345602", unit: "A-03", rent: "500000", leaseStart: "1 Feb 2026" },
    { ...base, nationalId: "1199080012345603", unit: "B-07", rent: "1.150.000 Frw", leaseStart: "2026-02-01" },
    { name: "Jean Doe", phone: "0788123456", nationalId: "1199080012345603" },
  ], ctx);
  assert.equal(rows[0]!.issues.unit!.suggestion, "B-07");
  assert.equal(rows[1]!.message, "Unit already let to Eric N.");
  assert.equal(rows[2]!.status, "warning");
  assert.equal(rows[2]!.clean.rent, 1_150_000);
  assert.equal(rows[3]!.status, "duplicate");
  assert.equal(rows[3]!.message, "Duplicate of row 3");
  assert.equal(errorRows("tenants", rows).length, 4, "header + 2 errors + duplicate");
});

test("transactions: closed month and unknown account are errors; opening balances need the books start date", () => {
  const t = checkRows("transactions", [{ date: "15/10/2026", description: "x", amount: "-5,000", account: "BK Main" }, { date: "15/12/2026", description: "y", amount: "5000", account: "Equity" }], ctx);
  assert.equal(t[0]!.issues.date!.code, "closed");
  assert.equal(t[1]!.issues.account!.code, "account-missing");
  const o = checkRows("opening-balances", [{ account: "••4521", balance: "1", asOf: "01/07/2026" }, { account: "BK Main", balance: "1", asOf: "02/07/2026" }], ctx);
  assert.deepEqual(o.map((r) => r.status), ["ready", "error"]);
  assert.equal(levenshtein("b-o7", "b-07"), 1);
});
