import type { Bill, Commission, Deal, Landlord, Lease, MaintenanceTicket, Payout, PaymentMethod, Property, RentInvoice, RentPayment, Tenant, Unit } from "../../domain/index.ts";
import { commission, lateFee, payoutFor, rentSchedule } from "../../domain/rules.ts";
import { addDays, addMonths, at, lastPeriods, periodEnd, periodOf, today } from "../clock.ts";
import { ACCOUNT, accountForMethod, LEDGER, type Ledger } from "./ledger.ts";
import { pad, personName, phone, slugify, tin, type Rng } from "./rng.ts";
import { userId } from "./people.ts";

const T0 = "2024-01-15T09:00:00+02:00";
const RE_MGR = userId("Jean Bosco Habimana");

const LANDLORDS: [string, number, string][] = [
  ["Kalisa Holdings Ltd", 1000, "Bank of Kigali"],
  ["Mukamurenzi Vestine", 800, "Equity Bank Rwanda"],
  ["Gakwaya Investments", 1000, "I&M Bank Rwanda"],
  ["Rwigema Family Trust", 1200, "Bank of Kigali"],
  ["Umubano Properties Ltd", 900, "Access Bank Rwanda"],
  ["Nzeyimana Augustin", 1000, "Bank of Kigali"],
];

type P = [name: string, hood: string, district: Property["district"], type: Property["type"], units: number, landlord: number, rent: number, street: string];
const PROPERTIES: P[] = [
  ["Kacyiru Heights", "Kacyiru", "Gasabo", "apartments", 24, 0, 350_000, "KG 7 Ave"],
  ["Nyarutarama Villas", "Nyarutarama", "Gasabo", "houses", 8, 3, 1_200_000, "KG 9 St"],
  ["Kimihurura Offices", "Kimihurura", "Gasabo", "offices", 12, 2, 600_000, "KG 9 Ave"],
  ["Remera Plaza", "Remera", "Gasabo", "commercial", 12, 0, 450_000, "KN 5 Rd"],
  ["Gacuriro Apartments", "Gacuriro", "Gasabo", "apartments", 30, 4, 280_000, "KG 400 St"],
  ["Kicukiro Garden Homes", "Kicukiro", "Kicukiro", "houses", 6, 5, 700_000, "KK 15 Rd"],
  ["Kiyovu Residence", "Kiyovu", "Nyarugenge", "apartments", 10, 1, 650_000, "KN 41 St"],
  ["Kibagabaga Courts", "Kibagabaga", "Gasabo", "apartments", 12, 4, 320_000, "KG 15 Ave"],
  ["Gisozi Shops", "Gisozi", "Gasabo", "commercial", 8, 5, 250_000, "KG 14 Ave"],
  ["Rebero Heights", "Rebero", "Kicukiro", "apartments", 10, 3, 500_000, "KK 31 Ave"],
  ["Kanombe Studios", "Kanombe", "Kicukiro", "apartments", 8, 1, 180_000, "KK 3 Rd"],
  ["Nyamirambo Lofts", "Nyamirambo", "Nyarugenge", "apartments", 0, 2, 220_000, "KN 2 Ave"],
];
/** The design's named arrears cases come first so screens can reference them. */
const NAMED_TENANTS: [string, number][] = [["Claudine Uwase", 2], ["Eric Mugisha", 1], ["Grace Ingabire", 1], ["Patrick Ndayisaba", 1], ["Alice Mukamana", 1]];
const COMPANIES = ["Bright Tech Ltd", "Inzira Consult", "Kigali Hub Ltd", "Ubumwe Pharmacy", "Akagera Logistics", "Sawa Foods", "Isano Studio", "Imena Legal", "Vuba Couriers", "Hinga Agro Ltd", "Kivu Coffee House", "Mahoro Salon", "Nyota Electronics", "Ikaze Travel", "Umurage Bookshop", "Agaciro Clinic", "Indatwa Insurance Brokers", "Zamura Fitness", "Iriba Water Ltd", "Twiga Print"];

export function seedRealEstate(rng: Rng, ledger: Ledger) {
  const landlords: Landlord[] = LANDLORDS.map(([name, bps, bank], i) => ({
    id: `ll-${slugify(name)}`, slug: slugify(name), createdAt: T0, name,
    contact: { phone: phone(rng), email: `${slugify(name).split("-")[0]}@gmail.com` },
    ...(name.includes("Ltd") || name.includes("Investments") || name.includes("Trust") ? { tin: tin(rng) } : {}),
    commissionBps: bps, paymentDay: 10, bank: { name: bank, accountMasked: `••${pad(1000 + i * 1371 % 9000)}` },
  }));

  const properties: Property[] = PROPERTIES.map(([name, hood, district, type, , li, , street], i) => ({
    id: `prop-${slugify(name)}`, slug: slugify(name), createdAt: T0, createdBy: RE_MGR, name, landlordId: landlords[li].id, type,
    neighbourhood: hood, address: `${street}, ${hood}, Kigali`, district, sector: hood === "Kiyovu" ? "Nyarugenge" : hood === "Rebero" ? "Kicukiro" : hood === "Gacuriro" || hood === "Kibagabaga" ? "Kinyinya" : hood === "Nyarutarama" ? "Remera" : hood,
    upi: `1/0${district === "Gasabo" ? 2 : district === "Kicukiro" ? 3 : 1}/0${(i % 9) + 1}/0${(i % 7) + 1}/${1200 + i * 37}`,
    amenities: ["Parking", "Water tank", ...(i % 2 ? ["Generator"] : []), ...(i % 3 === 0 ? ["Security guard", "CCTV"] : [])],
    description: `${type === "houses" ? "Detached family homes" : type === "offices" ? "Serviced office suites" : type === "commercial" ? "Street-front retail units" : "Modern apartments"} in ${hood}, managed by PEC.`,
    photos: [`/images/properties/${slugify(name)}-1.jpg`],
    ...(i === 1 && { salePrice: 450_000_000 }),
    status: i === 11 ? "archived" : "active",
  }));

  const units: Unit[] = [];
  PROPERTIES.forEach(([, , , type, count, , rent], pi) => {
    for (let n = 1; n <= count; n++) {
      const label = type === "houses" ? `H-${n}` : type === "offices" ? `O-${n}` : type === "commercial" ? `Shop ${n}` : `${n <= count / 2 ? "A" : "B"}-${pad(n <= count / 2 ? n : n - Math.floor(count / 2), 2)}`;
      const utype: Unit["type"] = type === "houses" ? "house" : type === "offices" ? "office" : type === "commercial" ? "shop" : rng.weighted([["studio", 1], ["1-bed", 3], ["2-bed", 4], ["3-bed", 2]] as const);
      const factor = utype === "studio" ? 0.7 : utype === "1-bed" ? 0.85 : utype === "3-bed" ? 1.3 : 1;
      units.push({ id: `unit-${properties[pi].slug}-${slugify(label)}`, createdAt: T0, propertyId: properties[pi].id, label, type: utype, floor: type === "houses" ? 0 : Math.floor((n - 1) / 4), sizeSqm: Math.round(40 * factor + rng.int(10, 60)), rent: Math.round((rent * factor) / 10_000) * 10_000 });
    }
  });
  // A few units can't be let right now.
  units[7].hold = "maintenance"; units[40].hold = "maintenance"; units[95].hold = "maintenance"; units[60].hold = "reserved";

  const tenants: Tenant[] = [];
  const leases: Lease[] = [];
  const profiles = new Map<string, "good" | "late" | "arrears">();
  const arrearsMonths = new Map<string, number>();
  const leasable = units.filter((u) => !u.hold);
  // Named overdue tenants live where the designs put them.
  const namedUnits = [units[11], units[26], units[38], units[47], units[76]];
  let graceLeaseId = "";
  let ci = 0;
  for (const unit of leasable) {
    const ni = namedUnits.indexOf(unit);
    if (ni < 0 && rng.chance(0.04)) continue; // vacant
    const company = unit.type === "office" || unit.type === "shop";
    const name = ni >= 0 ? NAMED_TENANTS[ni][0] : company ? COMPANIES[ci++ % COMPANIES.length] + (ci > COMPANIES.length ? ` ${Math.ceil(ci / COMPANIES.length)}` : "") : personName(rng);
    const tslug = `${slugify(name)}-${pad(tenants.length + 1, 3)}`;
    const tenant: Tenant = {
      id: `ten-${tslug}`, slug: tslug, createdAt: T0, createdBy: RE_MGR, name, kind: company && ni < 0 ? "company" : "person",
      contact: { phone: phone(rng), email: `${slugify(name).replace(/-/g, ".")}@gmail.com` },
      ...(company && ni < 0 ? { tin: tin(rng) } : { idNumber: `1 19${rng.int(70, 99)} 8 ${rng.int(1000000, 9999999)} 0 ${rng.int(10, 99)}` }),
    };
    tenants.push(tenant);
    const term = rng.pick([12, 12, 24]);
    let start = `${rng.pick([2024, 2025, 2025, 2026])}-${pad(rng.int(1, 12), 2)}-01`;
    if (start > "2026-11-01") start = "2026-11-01";
    while (addDays(addMonths(start, term), -1) < today()) start = addMonths(start, term);
    const lease: Lease = {
      id: `lse-${pad(leases.length + 1)}`, ref: `LSE-2026-${pad(leases.length + 1)}`, createdAt: at(addDays(start, -10)), createdBy: RE_MGR,
      unitId: unit.id, tenantId: tenant.id, start, end: addDays(addMonths(start, term), -1), rent: unit.rent, frequency: "monthly",
      deposit: unit.rent * 2, dueDay: 5, status: "active",
    };
    leases.push(lease);
    if (ni === 2) graceLeaseId = lease.id;
    if (ni >= 0) { profiles.set(lease.id, "arrears"); arrearsMonths.set(lease.id, NAMED_TENANTS[ni][1]); }
    else profiles.set(lease.id, rng.weighted([["good", 86], ["late", 10], ["arrears", 4]] as const));
  }
  // Terms start on the 1st, so every lease would end on a month end; spread end dates over the month.
  leases.forEach((l, i) => {
    const back = addDays(l.end, -((i * 11) % 26));
    // Near-term ends move later instead, so they never fall in the past.
    l.end = back > addDays(today(), 3) ? back : addDays(l.end, (i * 7) % 24);
  });
  // Leases ending soon so renewal screens have content.
  ["2027-01-08", "2027-01-15", "2027-01-27", "2027-02-01"].forEach((end, i) => (leases[[1, 3, 30, 60][i]].end = end));

  const periods = lastPeriods(6);
  const rentInvoices: RentInvoice[] = [];
  const rentPayments: RentPayment[] = [];
  const unitById = new Map(units.map((u) => [u.id, u]));
  const propById = new Map(properties.map((p) => [p.id, p]));
  const tenantById = new Map(tenants.map((t) => [t.id, t]));
  for (const lease of leases) {
    const profile = profiles.get(lease.id)!;
    const missing = arrearsMonths.get(lease.id) ?? (profile === "arrears" ? rng.int(1, 2) : 0);
    const rows = rentSchedule(lease).filter((r) => periods.includes(r.period));
    rows.forEach((row, ri) => {
      const inv: RentInvoice = { id: `ri-${lease.id}-${row.period}`, ref: `RI-2026-${pad(rentInvoices.length + 1, 5)}`, createdAt: at(addDays(row.dueDate, -7)), leaseId: lease.id, period: row.period, amount: row.amount, dueDate: row.dueDate, kind: "rent" };
      rentInvoices.push(inv);
      const unpaidTail = ri >= rows.length - missing;
      const pay = (amount: number, date: string) => {
        const method: PaymentMethod = rng.weighted([["momo", 55], ["bank", 35], ["cash", 6], ["airtel", 4]] as const);
        const unit = unitById.get(lease.unitId)!;
        const p: RentPayment = { id: `rp-${pad(rentPayments.length + 1, 5)}`, ref: `PAY-2026-${pad(rentPayments.length + 1, 5)}`, createdAt: at(date, "10:15"), createdBy: RE_MGR, leaseId: lease.id, rentInvoiceId: inv.id, amount, method, paidAt: at(date, `${rng.int(8, 17)}:${rng.int(10, 59)}`), reference: method === "momo" ? `MP${rng.int(100000000, 999999999)}` : `FT${rng.int(10000000, 99999999)}` };
        // Cash rent is banked the same day, so it lands in BK rather than petty cash.
        p.transactionId = ledger.add({ date, amount, direction: "in", accountId: method === "cash" ? ACCOUNT.bk : accountForMethod(method), ledgerCode: LEDGER.rent, departmentId: "real-estate", method, description: `Rent ${row.period} – ${propById.get(unit.propertyId)!.name} ${unit.label}`, counterparty: tenantById.get(lease.tenantId)!.name, reference: p.reference, source: { type: "rent-payment", id: p.id } });
        rentPayments.push(p);
      };
      if (row.dueDate > today()) return;
      if (unpaidTail) {
        // Grace Ingabire pays half; other arrears pay nothing for the missing months.
        if (lease.id === graceLeaseId) pay(Math.round(row.amount / 2), addDays(row.dueDate, 2));
        const outstanding = lease.id === graceLeaseId ? row.amount - Math.round(row.amount / 2) : row.amount;
        const fee = lateFee(outstanding, row.dueDate, today());
        if (fee) rentInvoices.push({ id: `${inv.id}-fee`, ref: `RI-2026-${pad(rentInvoices.length + 1, 5)}`, createdAt: at(addDays(row.dueDate, 11)), leaseId: lease.id, period: row.period, amount: fee, dueDate: addDays(row.dueDate, 11), kind: "late-fee" });
        return;
      }
      const date = profile === "late" ? addDays(row.dueDate, rng.int(5, 18)) : addDays(row.dueDate, rng.int(-4, 3));
      if (date <= today()) pay(row.amount, date);
    });
  }

  // Lease history (ended) and a signed lease starting in January, on units that are empty today.
  // Deterministic (no RNG) so the shared random stream for later modules is unchanged.
  const empty = leasable.filter((u) => !leases.some((l) => l.unitId === u.id));
  const HISTORY: [name: string, start: string, end: string, status: Lease["status"]][] = [
    ["Olivier Habineza", "2025-11-01", "2026-10-31", "ended"],
    ["Mutoni Kayitesi", "2025-08-01", "2026-09-30", "ended"],
    ["Ange Kamikazi", "2027-01-01", "2027-12-31", "active"],
  ];
  HISTORY.forEach(([name, start, end, status], i) => {
    const unit = empty[i];
    if (!unit) return;
    const tslug = `${slugify(name)}-${pad(tenants.length + 1, 3)}`;
    const tenant: Tenant = { id: `ten-${tslug}`, slug: tslug, createdAt: at(addDays(start, -14)), createdBy: RE_MGR, name, kind: "person", contact: { phone: `+250 78${i} 55${i} ${339 + i * 7}`, email: `${slugify(name).replace(/-/g, ".")}@gmail.com` } };
    tenants.push(tenant);
    const lease: Lease = { id: `lse-${pad(leases.length + 1)}`, ref: `LSE-2026-${pad(leases.length + 1)}`, createdAt: at(addDays(start, -14)), createdBy: RE_MGR, unitId: unit.id, tenantId: tenant.id, start, end, rent: unit.rent, frequency: "monthly", deposit: unit.rent * 2, dueDay: 5, status, ...(i === 1 && { notice: { givenOn: "2026-08-25", moveOut: end, reason: "Moved to Musanze for work", by: "tenant" as const } }) };
    leases.push(lease);
    let n = rentInvoices.length;
    const inv = (period: string, amount: number, dueDate: string, kind: RentInvoice["kind"]): RentInvoice => ({ id: `ri-${lease.id}-${kind === "deposit" ? "deposit" : period}`, ref: `RI-2026-${pad(++n, 5)}`, createdAt: at(addDays(dueDate, -7)), leaseId: lease.id, period, amount, dueDate, kind });
    if (status === "active") {
      rentInvoices.push(inv(periodOf(start), lease.deposit, start, "deposit"));
      for (const row of rentSchedule(lease)) rentInvoices.push(inv(row.period, row.amount, row.dueDate, "rent"));
      return;
    }
    for (const row of rentSchedule(lease).filter((r) => periods.includes(r.period))) {
      const ri = inv(row.period, row.amount, row.dueDate, "rent");
      rentInvoices.push(ri);
      const p: RentPayment = { id: `rp-${pad(rentPayments.length + 1, 5)}`, ref: `PAY-2026-${pad(rentPayments.length + 1, 5)}`, createdAt: at(row.dueDate, "10:15"), createdBy: RE_MGR, leaseId: lease.id, rentInvoiceId: ri.id, amount: row.amount, method: "bank", paidAt: at(row.dueDate, "11:20"), reference: `FT${70_000_000 + rentPayments.length}` };
      p.transactionId = ledger.add({ date: row.dueDate, amount: row.amount, direction: "in", accountId: ACCOUNT.bk, ledgerCode: LEDGER.rent, departmentId: "real-estate", method: "bank", description: `Rent ${row.period} – ${propById.get(unit.propertyId)!.name} ${unit.label}`, counterparty: name, reference: p.reference, source: { type: "rent-payment", id: p.id } });
      rentPayments.push(p);
    }
  });

  // Maintenance tickets.
  type Cat = NonNullable<MaintenanceTicket["category"]>;
  const TICKETS: [string, MaintenanceTicket["priority"], MaintenanceTicket["status"], number, string, Cat][] = [
    ["Water leak under kitchen sink", "urgent", "in-progress", 11, "AquaFix Plumbing", "plumbing"],
    ["Broken gate motor", "high", "assigned", 26, "Kigali Gates & Doors", "doors"],
    ["Repaint stairwell", "low", "open", 0, "", "painting"],
    ["Replace faulty breaker", "high", "done", 33, "PowerGen Rwanda Ltd", "electrical"],
    ["Blocked drainage", "medium", "done", 50, "AquaFix Plumbing", "plumbing"],
    ["Air conditioning not cooling", "medium", "done", 37, "CoolAir Services", "appliance"],
    ["Cracked window pane", "medium", "done", 60, "Glass Masters Kigali", "structural"],
    ["Roof gutter cleaning", "low", "done", 80, "CleanPro Rwanda", "cleaning"],
    ["Water heater replacement", "high", "done", 22, "SolarTech Rwanda", "appliance"],
    ["Door lock jammed", "medium", "done", 100, "Kigali Gates & Doors", "doors"],
    ["Pest control – cockroaches", "medium", "done", 70, "CleanPro Rwanda", "cleaning"],
    ["Generator service", "high", "done", 2, "PowerGen Rwanda Ltd", "electrical"],
    ["Parking lights out", "low", "done", 45, "PowerGen Rwanda Ltd", "electrical"],
    ["Tiles lifting in corridor", "low", "open", 90, "", "structural"],
    ["CCTV camera offline", "medium", "assigned", 41, "SecureVision Ltd", "security"],
    ["Toilet cistern leaking", "medium", "in-progress", 120, "AquaFix Plumbing", "plumbing"],
    ["Elevator inspection", "high", "done", 5, "OTIS East Africa", "electrical"],
    ["Shop shutter stuck", "medium", "done", 130, "Kigali Gates & Doors", "doors"],
    ["Ceiling stain after rain", "medium", "cancelled", 15, "", "structural"],
    ["Smoke detector beeping", "low", "open", 104, "", "security"],
    ["Electric fence alarm faulty", "urgent", "open", 30, "", "security"],
    ["Bathroom wall damp patch", "high", "open", 64, "", "painting"],
  ];
  /** Days to fix by priority (SLA). */
  const SLA = { urgent: 1, high: 3, medium: 7, low: 14 } as const;
  // A few finished this week so the board's "Done" column has content.
  const RECENT_DONE = new Map([[11, 6], [12, 4], [16, 2]]);
  const maintenance: MaintenanceTicket[] = [];
  const bills: Bill[] = [];
  TICKETS.forEach(([title, priority, status, ui, vendor, category], i) => {
    const unit = units[ui];
    const recent = RECENT_DONE.get(i);
    const reported = recent ? addDays(today(), -recent - 2) : status === "done" ? addDays("2026-07-10", i * 8) : i >= 20 ? addDays(today(), -(i - 19)) : addDays(today(), -rng.int(0, 9));
    const t: MaintenanceTicket = {
      id: `mt-${pad(i + 1, 3)}`, ref: `MT-2026-${pad(i + 1)}`, createdAt: at(reported, "08:40"), createdBy: userId("Theogene Nsengimana"),
      propertyId: unit.propertyId, unitId: unit.id, title, description: `${title} reported by the tenant of ${unit.label}.`, priority, status,
      ...(status !== "open" && status !== "cancelled" && { assigneeId: userId(i % 2 ? "Theogene Nsengimana" : "Jean Bosco Habimana") }),
      ...(vendor && { vendor }), reportedAt: at(reported, "08:40"), category, dueAt: addDays(reported, SLA[priority]),
      ...(i % 3 === 0 && { reportedBy: "Tenant" }),
      ...(status !== "done" && status !== "cancelled" && { estCost: 40_000 + ((i * 37_000) % 340_000) }),
      ...(i === 0 && { estCost: 650_000 }),
    };
    if (status === "done") {
      const cost = rng.money(45_000, 420_000, 5_000);
      const days = rng.int(1, 6); // always drawn so the shared RNG stream stays stable
      const resolved = recent ? addDays(today(), -recent) : addDays(reported, days);
      t.cost = cost; t.resolvedAt = at(resolved, "16:00"); t.chargeTo = "landlord";
      const bill: Bill = { id: `bill-mt-${i + 1}`, ref: `BILL-2026-${pad(100 + i)}`, createdAt: at(resolved), createdBy: RE_MGR, supplierName: vendor, departmentId: "real-estate", ledgerCode: LEDGER.repairs, description: `${title} – ${propById.get(unit.propertyId)!.name} ${unit.label}`, net: cost, vat: 0, withholding: 0, billDate: resolved, dueDate: addDays(resolved, 14), status: "paid", source: { type: "maintenance", id: t.id }, paidAt: addDays(resolved, 7) };
      // Recent jobs: the vendor bill is approved but not paid yet.
      if (bill.paidAt! > today()) { bill.status = "approved"; delete bill.paidAt; t.billId = bill.id; bills.push(bill); maintenance.push(t); return; }
      bill.transactionId = ledger.add({ date: bill.paidAt!, amount: cost, direction: "out", accountId: ACCOUNT.bk, ledgerCode: LEDGER.repairs, departmentId: "real-estate", method: "bank", description: bill.description, counterparty: vendor, source: { type: "bill", id: bill.id } });
      t.billId = bill.id;
      bills.push(bill);
    }
    maintenance.push(t);
  });

  // Commissions and landlord payouts per month (paid on the 10th of the next month).
  const commissions: Commission[] = [];
  const payouts: Payout[] = [];
  const leaseById = new Map(leases.map((l) => [l.id, l]));
  const landlordOf = (leaseId: string) => propById.get(unitById.get(leaseById.get(leaseId)!.unitId)!.propertyId)!.landlordId;
  for (const period of periods) {
    for (const ll of landlords) {
      const pays = rentPayments.filter((p) => periodOf(p.paidAt.slice(0, 10)) === period && landlordOf(p.leaseId) === ll.id);
      const collected = pays.reduce((s, p) => s + p.amount, 0);
      if (!collected) continue;
      const deductions = maintenance.filter((m) => m.cost && m.resolvedAt && periodOf(m.resolvedAt.slice(0, 10)) === period && propById.get(m.propertyId)!.landlordId === ll.id).reduce((s, m) => s + m.cost!, 0);
      const p = payoutFor(collected, ll.commissionBps, deductions);
      const payDate = addDays(periodEnd(period), ll.paymentDay);
      const pending = period === "2026-11" && ll.id === landlords[5].id;
      if (period === periods.at(-1)) continue; // December is still being collected.
      const payout: Payout = { id: `po-${ll.slug}-${period}`, ref: `PAY-2026-${pad(900 + payouts.length)}`, createdAt: at(addDays(periodEnd(period), 3)), createdBy: RE_MGR, landlordId: ll.id, period, ...p, status: pending ? "pending-approval" : "paid" };
      if (!pending) {
        payout.paidAt = at(payDate, "11:00");
        payout.transactionId = ledger.add({ date: payDate, time: "11:00", amount: p.net, direction: "out", accountId: ACCOUNT.bk, ledgerCode: LEDGER.payouts, departmentId: "real-estate", method: "bank", description: `Landlord payout ${period} – ${ll.name}`, counterparty: ll.name, source: { type: "payout", id: payout.id } });
      }
      payouts.push(payout);
    }
  }

  // Sale deals (PEC as agent). Rates follow each listing agreement.
  type D = [title: string, kind: Deal["kind"], location: string, seller: string, stage: Deal["stage"], asking: number, bps: number, extra: Partial<Deal>, daysInStage: number];
  const DEALS: D[] = [
    ["Kiyovu Townhouse", "house", "Kiyovu, Nyarugenge", "Mukamurenzi Vestine", "listed", 68_000_000, 200, { viewings: 4 }, 12],
    ["Kimironko Shop Unit 3", "commercial", "Kimironko, Gasabo", "Umubano Properties Ltd", "listed", 43_000_000, 200, { viewings: 2 }, 5],
    ["Rebero Hillside Plot 204", "plot", "Rebero, Kicukiro", "Nzeyimana Augustin", "listed", 45_000_000, 100, { viewings: 6, sizeSqm: 600 }, 21],
    ["Nyarutarama Villa N-12", "house", "Nyarutarama, Gasabo", "Rwigema Family Trust", "offer", 120_000_000, 200, { viewings: 9, buyer: "Kevin Nsengiyumva", offer: { amount: 112_000_000, expiresOn: "2026-12-23", counter: true } }, 6],
    ["Kagarama Plot 17", "plot", "Kagarama, Kicukiro", "Gakwaya Investments", "offer", 13_000_000, 100, { viewings: 3, sizeSqm: 450, buyer: "Raissa Uwingabire", offer: { amount: 13_000_000, expiresOn: "2026-12-30" } }, 3],
    ["Kicukiro Duplex D2", "house", "Kicukiro, Kicukiro", "Kalisa Holdings Ltd", "under-contract", 95_000_000, 200, { viewings: 7, buyer: "Didier Mugenzi", agreedPrice: 95_000_000, paid: 30_000_000, agreementDocument: "sale-agreement-kicukiro-duplex-d2.pdf" }, 18],
    ["Remera Office Floor 2", "commercial", "Remera, Gasabo", "Umubano Properties Ltd", "under-contract", 16_000_000, 200, { viewings: 5, buyer: "Inzira Consult", agreedPrice: 16_000_000, paid: 8_000_000, agreementDocument: "sale-agreement-remera-office-floor-2.pdf" }, 11],
    ["Gisozi Plot 88", "plot", "Gisozi, Gasabo", "Nzeyimana Augustin", "under-contract", 5_000_000, 100, { viewings: 2, sizeSqm: 300, buyer: "Aline Uwimana", agreedPrice: 5_000_000, paid: 5_000_000, agreementDocument: "sale-agreement-gisozi-plot-88.pdf" }, 9],
    ["Rebero Plot 112", "plot", "Rebero, Kicukiro", "Gakwaya Investments", "completed", 70_000_000, 100, { viewings: 8, sizeSqm: 800, buyer: "Samuel Habimana", agreedPrice: 70_000_000, paid: 70_000_000, agreementDocument: "sale-agreement-rebero-plot-112.pdf", closedAt: "2026-12-18", titleTransferOn: "2026-12-18" }, 4],
    ["Kacyiru Villa K-4", "house", "Kacyiru, Gasabo", "Kalisa Holdings Ltd", "completed", 95_000_000, 200, { viewings: 11, buyer: "Josiane Mukeshimana", agreedPrice: 95_000_000, paid: 95_000_000, agreementDocument: "sale-agreement-kacyiru-villa-k-4.pdf", closedAt: "2026-08-02", titleTransferOn: "2026-08-02" }, 142],
    ["Kibagabaga Duplex", "house", "Kibagabaga, Gasabo", "Rwigema Family Trust", "withdrawn", 130_000_000, 200, { viewings: 3, withdrawnReason: "Seller took it off the market" }, 40],
  ];
  const landlordByName = new Map(landlords.map((l) => [l.name, l]));
  const deals: Deal[] = DEALS.map(([title, kind, location, seller, stage, price, bps, extra, days], i) => {
    const entered = addDays(today(), -days);
    const d: Deal = {
      id: `deal-${pad(i + 1, 3)}`, ref: `SAL-2026-${pad(i + 1)}`, createdAt: at(addDays(entered, -20 - i * 3)), createdBy: RE_MGR,
      title, kind, location, seller, photo: `/stock/properties/properties-${pad(i + 1, 2)}.jpg`, stage, stageEnteredAt: extra.closedAt ?? entered,
      price, commissionBps: bps, paid: 0, viewings: 0, ownerId: i % 3 ? userId("Claudine Ingabire") : RE_MGR,
      expectedCloseDate: extra.closedAt ?? addDays(today(), 20 + i * 9),
      upi: `1/0${i % 3 + 1}/0${(i % 8) + 1}/0${(i % 5) + 1}/${2100 + i * 41}`,
      ...extra,
    };
    // Same RNG draws as the original 10 deals so later seed modules (stock, orders) don't shift.
    if (i < 10) {
      personName(rng);
      const tel = phone(rng);
      if (extra.buyer) d.buyerContact = { phone: tel };
    }
    if (stage === "completed") {
      const basis = d.agreedPrice!;
      const amount = commission(basis, bps);
      const received = d.closedAt! < "2026-12-01";
      const c: Commission = { id: `com-${d.id}`, ref: `COM-2026-${pad(commissions.length + 1)}`, createdAt: at(d.closedAt!), landlordId: landlordByName.get(seller)?.id, source: "sale", sourceId: d.id, period: periodOf(d.closedAt!), basis, rateBps: bps, amount, status: received ? "paid" : "earned" };
      if (received) {
        c.receivedAt = addDays(d.closedAt!, 5);
        c.transactionId = ledger.add({ date: c.receivedAt, amount, direction: "in", accountId: ACCOUNT.bk, ledgerCode: LEDGER.saleCommission, departmentId: "real-estate", method: "bank", description: `Sale commission – ${title}`, counterparty: seller, source: { type: "deal", id: d.id } });
      }
      commissions.push(c);
    }
    return d;
  });

  return { landlords, properties, units, tenants, leases, rentInvoices, rentPayments, commissions, payouts, maintenance, deals, bills };
}
