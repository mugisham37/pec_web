import { test } from "node:test";
import assert from "node:assert/strict";
import { checkNationalId, excelSerialToIso, findDuplicates, normaliseName, normalisePhone, parseAmount, parseDate, personKey } from "./import.ts";

test("phone normaliser", () => {
  for (const raw of ["0788123456", "788123456", "250788123456", "+250 788 123 456", "078-812-3456", "+250788123456"]) assert.equal(normalisePhone(raw).value, "+250 788 123 456", raw);
  assert.equal(normalisePhone("+250 788 123 456").warning, undefined);
  assert.equal(normalisePhone("0722123456").value, "+250 722 123 456");
  assert.equal(normalisePhone("0751234567").warning, "Not an MTN or Airtel number");
  assert.equal(normalisePhone("078812345").error, "Phone is too short");
  assert.equal(normalisePhone("07881234567").error, "Phone is too long");
  assert.ok(normalisePhone("07881234ab").error);
  assert.ok(normalisePhone("0588123456").error);
});

test("national ID: length, year, sex digit", () => {
  assert.equal(checkNationalId("1199080012345678").value, "1199080012345678");
  assert.equal(checkNationalId("1 1990 8 0012345 6 78").warning, "Removed spaces");
  assert.ok(checkNationalId("119908001234567").error); // 15 digits
  assert.ok(checkNationalId("4199080012345678").error); // category
  assert.ok(checkNationalId("1189980012345678").error); // year 1899
  assert.ok(checkNationalId("1201580012345678").error); // born 2015, under 16
  assert.ok(checkNationalId("1199050012345678").error); // sex digit 5
});

test("dates: day-first, names, ISO, Excel serials, impossible", () => {
  assert.equal(parseDate("03/04/2026").value, "2026-04-03");
  assert.equal(parseDate("3/4/2026").value, "2026-04-03");
  assert.equal(parseDate("31-12-2026").value, "2026-12-31");
  assert.equal(parseDate("2026-02-01").value, "2026-02-01");
  assert.equal(parseDate("1 Feb 2026").value, "2026-02-01");
  assert.equal(parseDate("01 févr. 2026").value, "2026-02-01");
  assert.equal(parseDate(46023).value, "2026-01-01");
  assert.equal(parseDate("46023").value, "2026-01-01");
  assert.equal(excelSerialToIso(61), "1900-03-01");
  assert.equal(parseDate("31/02/2026").error, "Date doesn't exist");
  assert.ok(parseDate("next week").error);
});

test("amounts: separators, currency, negatives, decimals", () => {
  assert.deepEqual(parseAmount("1.150.000 Frw"), { value: 1_150_000, warning: "Read “1.150.000 Frw” as 1150000" });
  assert.equal(parseAmount("1,150,000").value, 1_150_000);
  assert.equal(parseAmount("1 150 000 RWF").value, 1_150_000);
  assert.equal(parseAmount("(250,000)").value, -250_000);
  assert.equal(parseAmount("-5000").value, -5_000);
  assert.deepEqual(parseAmount("12,50"), { value: 13, warning: "Rounded to whole francs" });
  assert.deepEqual(parseAmount("450000"), { value: 450_000 });
  assert.equal(parseAmount(12.4).value, 12);
  assert.ok(parseAmount("abc").error);
});

test("names: trim, collapse, all-caps", () => {
  assert.deepEqual(normaliseName("  Claudine   Uwase "), { value: "Claudine Uwase" });
  assert.deepEqual(normaliseName("JEAN-PAUL MUGISHA"), { value: "Jean-Paul Mugisha", warning: "Changed case" });
  assert.ok(normaliseName("  ").error);
});

test("duplicates within the file and against the store", () => {
  const rows = [
    { name: "Claudine Uwase", phone: "0788111222" },
    { name: "Eric Mugabo", phone: "0788333444" },
    { name: "claudine uwase", phone: "+250 788 111 222" },
    { name: "Aline", phone: "0788999000", nationalId: "1199080012345678" },
  ];
  const hits = findDuplicates(rows, personKey, [{ key: personKey({ name: "Aline", nationalId: "1199080012345678" }), id: "tnt-1", label: "Aline Mukamana" }]);
  assert.deepEqual(hits, [
    { row: 3, kind: "file", firstRow: 1 },
    { row: 4, kind: "store", existingId: "tnt-1", label: "Aline Mukamana" },
  ]);
});
