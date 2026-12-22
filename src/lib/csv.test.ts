import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toCsv } from "./csv.ts";

test("parseCsv: quotes, commas, CRLF, BOM, embedded newlines", () => {
  assert.deepEqual(parseCsv('\ufeffName,Amount\r\n"Uwase, Aimée","1,150,000"\r\n"She said ""hi""",5\r\n'), [
    ["Name", "Amount"],
    ["Uwase, Aimée", "1,150,000"],
    ['She said "hi"', "5"],
  ]);
  assert.deepEqual(parseCsv('a,b\n"line\nbreak",\n'), [["a", "b"], ["line\nbreak", ""]]);
  assert.deepEqual(parseCsv("a,b\rc,d"), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(parseCsv("a,b\n\n\n"), [["a", "b"]]);
  assert.deepEqual(parseCsv(""), []);
});

test("parseCsv sniffs ; (French Excel) and round-trips toCsv", () => {
  assert.deepEqual(parseCsv("Nom;Montant\nAline;1 150 000"), [["Nom", "Montant"], ["Aline", "1 150 000"]]);
  const rows = [{ n: 'A "quoted", name', v: 12 }];
  const csv = toCsv(rows, [{ header: "Name", value: (r) => r.n }, { header: "Value", value: (r) => r.v }]);
  assert.deepEqual(parseCsv(csv), [["Name", "Value"], ['A "quoted", name', "12"]]);
});
