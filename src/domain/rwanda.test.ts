import assert from "node:assert/strict";
import { test } from "node:test";
import { RWANDA, districtsOf, formatLocation, provinceOf, sectorsOf } from "./rwanda.ts";

test("Rwanda has 5 provinces and 30 unique districts", () => {
  assert.equal(RWANDA.length, 5);
  const districts = RWANDA.flatMap((p) => p.districts.map((d) => d.name));
  assert.equal(districts.length, 30);
  assert.equal(new Set(districts).size, 30);
});

test("Kigali districts carry their real sectors", () => {
  assert.deepEqual(districtsOf("Kigali City").map((d) => d.name), ["Gasabo", "Kicukiro", "Nyarugenge"]);
  assert.equal(sectorsOf("Kigali City", "Gasabo").length, 15);
  assert.equal(sectorsOf("Kigali City", "Kicukiro").length, 10);
  assert.equal(sectorsOf("Kigali City", "Nyarugenge").length, 10);
  for (const s of ["Kacyiru", "Kimihurura", "Remera"]) assert.ok(sectorsOf("Kigali City", "Gasabo").includes(s));
});

test("sector lists have no duplicates inside a district", () => {
  for (const p of RWANDA) for (const d of p.districts) assert.equal(new Set(d.sectors).size, d.sectors.length, d.name);
});

test("lookups and formatting", () => {
  assert.equal(provinceOf("Kicukiro"), "Kigali City");
  assert.equal(provinceOf("Nowhere"), undefined);
  assert.deepEqual(sectorsOf("Kigali City", "Nowhere"), []);
  assert.equal(formatLocation({ sector: "Kacyiru", district: "Gasabo", province: "Kigali City" }), "Kacyiru, Gasabo, Kigali City");
});
