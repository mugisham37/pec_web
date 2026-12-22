/**
 * Writes the S60 demo files: public/samples/tenants_kacyiru_2026.csv (248 rows → 231 ready /
 * 12 warnings / 5 errors against the seed) and public/templates/<type>.csv.
 * Run: node scripts/gen-import-samples.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { buildSeed } from "../src/data/seed/index.ts";
import { createRng, FIRST, LAST } from "../src/data/seed/rng.ts";
import { importContext } from "../src/data/selectors/import.ts";
import { IMPORT_TYPES, templateHeaders } from "../src/domain/import-rules.ts";
import { ImportType } from "../src/domain/import.ts";

const db = buildSeed();
const ctx = importContext(db, "2026-12-22");
const rng = createRng(6060);
const props = new Map(db.properties.map((p) => [p.id, p.name]));
const vacant = db.units.filter((u) => !u.hold && !ctx.units.find((x) => x.id === u.id)!.occupiedBy && db.properties.find((p) => p.id === u.propertyId)!.status === "active");
const kacyiru = db.units.filter((u) => props.get(u.propertyId) === "Kacyiru Heights");
const let_ = kacyiru.find((u) => ctx.units.find((x) => x.id === u.id)!.occupiedBy)!;
if (vacant.length < 5) throw new Error(`need 5 vacant units, have ${vacant.length}`);

const header = ["Full names", "Tel", "ID number", "Property", "Unit", "Rent (RWF)", "Lease start", "Email"];
const id = (n: number) => `1 ${2000 + (n % 8)} 7 ${String(1000000 + n * 7919).slice(-7)} 0 ${String(10 + (n % 89)).padStart(2, "0")}`;
const phoneOf = (n: number, prefix = rng.pick(["78", "79", "72", "73"])) => `+250 7${prefix.slice(1)}${n % 10} ${String(100 + ((n * 37) % 900))} ${String(100 + ((n * 53) % 900))}`;
const used = new Set<string>();
const nameOf = () => {
  for (;;) {
    const n = `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
    if (!used.has(n)) { used.add(n); return n; }
  }
};
let v = 0;
const lease = (rent?: string) => {
  const u = vacant[v++]!;
  return [props.get(u.propertyId)!, u.label, rent ?? u.rent.toLocaleString("en-US"), "01/01/2027"];
};
const rows: string[][] = [];
for (let n = 1; n <= 248; n++) {
  const name = nameOf();
  const email = `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@gmail.com`;
  const base = [name, phoneOf(n), id(n)];
  let row: string[] = [...base, "", "", "", "", email];
  switch (n) {
    case 14: row = ["Claudine Uwase", phoneOf(n), id(n), "Kacyiru Heights", "B-O7", "650,000", "01/02/2026", ""]; break; // unit not found → B-07
    case 37: row = ["Jean Paul Nsengiyumva", "0788 33 41", id(n), "", "", "", "", ""]; break; // phone too short
    case 52: row = ["Aline Mukeshimana", phoneOf(n), id(n), props.get(vacant[0]!.propertyId)!, vacant[0]!.label, "2,400,000", "31 Feb 2026", ""]; break; // date doesn't exist
    case 88: row = ["Eric Ndayisaba", phoneOf(n), "", "", "", "", "", ""]; break; // national ID required
    case 200: row = ["Didier Habimana", phoneOf(n), id(n), "Kacyiru Heights", let_.label, "520,000", "01/01/2027", ""]; break; // unit already let
    case 141: row = ["Grace Ingabire", phoneOf(n), id(n), ...lease("1.150.000 Frw"), ""]; break; // rent text (warning, fix all)
    case 150: row = [name, phoneOf(n), id(n), ...lease("650 000 Frw"), email]; break;
    case 170: row = [name, phoneOf(n), id(n), ...lease("480,000 RWF"), email]; break;
    case 21: case 63: case 99: case 177: case 230: row = [name.toUpperCase(), ...row.slice(1)]; break; // changed case
    case 9: case 120: case 188: case 241: row = [name, phoneOf(n, "75"), ...row.slice(2)]; break; // not MTN/Airtel
    case 5: case 66: row = [...base, ...lease(), email]; break; // ready with a lease
  }
  rows.push(row);
}
const csv = (r: string[][]) => r.map((x) => x.map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";
mkdirSync("public/samples", { recursive: true });
writeFileSync("public/samples/tenants_kacyiru_2026.csv", csv([header, ...rows]));
mkdirSync("public/templates", { recursive: true });
for (const t of ImportType.options) writeFileSync(`public/templates/${t}.csv`, csv([templateHeaders(t)]));
console.log("ok", rows.length, "rows; vacant used", v, Object.keys(IMPORT_TYPES).length, "templates");
