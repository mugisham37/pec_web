/**
 * Seed v11 (Q0): audit log over 30 days with a hash chain, sessions, preferences, numbering,
 * import history and the company profile. Uses its own RNG so earlier seed data is unchanged.
 */
import { chainAll } from "../../domain/audit.ts";
import type {
  AuditEvent,
  Company,
  Department,
  ImportJob,
  Session,
  User,
  UserPreferences,
} from "../../domain/index.ts";
import { defaultPreferences, SETUP_STEPS } from "../../domain/settings.ts";
import { addDays, at, nowIso, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { OPENING_DATE } from "./ledger.ts";
import { userId } from "./people.ts";
import { pad, type Rng } from "./rng.ts";

const SYSTEM = "system";
const DEVICES = [
  ["Chrome on Windows", "Chrome", "Windows"],
  ["Safari on iPhone", "Safari", "iOS"],
  ["Chrome on Android", "Chrome", "Android"],
  ["Edge on Windows", "Edge", "Windows"],
] as const;
const CITIES = ["Kigali", "Kigali", "Kigali", "Huye", "Musanze", "Rubavu"];

export function companyProfile(base: Company): Company {
  return {
    ...base,
    legalName: "PEC Ltd",
    tradingName: "PEC",
    rdbCode: "102 118 734",
    vatRegistered: true,
    vatSince: "2024-02-01",
    email: "info@pec.rw",
    phone: "+250 788 300 100",
    booksStart: OPENING_DATE,
    setup: {
      completedAt: "2024-01-15T11:00:00+02:00",
      steps: Object.fromEntries(SETUP_STEPS.map((s) => [s, "done"])),
    },
  };
}

const DEPT_EXTRA: Record<
  Department["id"],
  Pick<Department, "code" | "colour">
> = {
  "real-estate": { code: "RE", colour: "chart-1" },
  events: { code: "EV", colour: "chart-2" },
  ecommerce: { code: "EC", colour: "chart-3" },
  finance: { code: "FIN", colour: "chart-4" },
  admin: { code: "ADM", colour: "chart-5" },
};
export const withDepartmentExtras = (ds: readonly Department[]): Department[] =>
  ds.map((d) => ({ ...d, ...DEPT_EXTRA[d.id], archived: false }));

export function seedSessions(rng: Rng, users: readonly User[]): Session[] {
  const diane = userId("Diane Kamanzi");
  const out: Session[] = [
    {
      id: "ses-diane-1",
      userId: diane,
      device: "Chrome on Windows",
      browser: "Chrome",
      os: "Windows",
      place: "Kigali",
      ip: "41.186.78.20",
      startedAt: at(today(), "07:52"),
      lastSeenAt: nowIso(),
      trusted: true,
      current: true,
    },
    {
      id: "ses-diane-2",
      userId: diane,
      device: "Safari on iPhone",
      browser: "Safari",
      os: "iOS",
      place: "Kigali",
      ip: "105.178.32.9",
      startedAt: at(addDays(today(), -1), "18:10"),
      lastSeenAt: at(today(), "07:30"),
      trusted: true,
    },
    {
      id: "ses-diane-3",
      userId: diane,
      device: "Edge on Windows",
      browser: "Edge",
      os: "Windows",
      place: "Huye",
      ip: "41.138.80.14",
      startedAt: at(addDays(today(), -9), "10:05"),
      lastSeenAt: at(addDays(today(), -9), "16:40"),
      trusted: false,
    },
  ];
  for (const u of users) {
    if (u.id === diane || !u.lastLoginAt) continue;
    const [device, browser, os] = rng.pick(DEVICES);
    out.push({
      id: `ses-${u.slug}`,
      userId: u.id,
      device,
      browser,
      os,
      place: rng.pick(CITIES),
      ip: `41.186.${rng.int(1, 254)}.${rng.int(1, 254)}`,
      startedAt: u.lastLoginAt,
      lastSeenAt: u.lastLoginAt,
      trusted: rng.chance(0.7),
    });
  }
  return out;
}

export function seedPreferences(
  users: readonly User[],
  delegations: DB["delegations"],
): UserPreferences[] {
  return users.map((u) => {
    const p = defaultPreferences(u, "2024-01-15T09:00:00+02:00");
    const d = delegations.find((x) => x.fromId === u.id);
    return d
      ? {
          ...p,
          outOfOffice: {
            from: d.start,
            to: d.end,
            delegateId: d.toId,
            notifyRequesters: true,
            message: "Out of office for the holidays.",
          },
        }
      : p;
  });
}

type AuditDb = Pick<
  DB,
  | "transactions"
  | "requisitions"
  | "taxReturns"
  | "users"
  | "bills"
  | "documents"
  | "accounts"
>;
const TARGET = 300;

/** ~300 events from the last 30 days of real activity plus sign-ins, exports and views, then chained. */
export function seedAuditLog(
  rng: Rng,
  existing: readonly AuditEvent[],
  db: AuditDb,
  sessions: readonly Session[],
): AuditEvent[] {
  const from = at(addDays(today(), -30), "00:00");
  const out: AuditEvent[] = [];
  const ses = new Map(sessions.map((s) => [s.userId, s]));
  const ctx = (actorId: string) => {
    const s = ses.get(actorId);
    return s
      ? { ip: s.ip, device: s.device, city: s.place, sessionId: s.id }
      : { ip: "10.0.0.1", device: "PEC server", city: "Kigali" };
  };
  const add = (e: Omit<AuditEvent, "id" | "createdAt" | "ip">) =>
    out.push({
      id: `aud-q${pad(out.length + 1, 4)}`,
      createdAt: e.at,
      ...ctx(e.actorId),
      ...e,
    });
  const time = (date: string) =>
    at(
      date,
      `${String(rng.int(7, 18)).padStart(2, "0")}:${String(rng.int(0, 59)).padStart(2, "0")}`,
    );
  const day = () => addDays(today(), -rng.int(0, 29));

  for (const e of existing)
    if (e.at >= from && e.at <= nowIso())
      out.push({ ...e, ...ctx(e.actorId), ip: e.ip });

  const diane = userId("Diane Kamanzi");
  const eric = userId("Eric Mugabo");
  const claudine = userId("Claudine Kamikazi");
  for (const t of db.transactions.filter(
    (x) =>
      x.transferId &&
      x.direction === "out" &&
      x.createdAt >= from &&
      x.createdAt <= nowIso(),
  ))
    add({
      actorId: diane,
      action: "transfer",
      entity: { type: "transfer", id: t.transferId! },
      entityRef: t.ref,
      summary: `Moved ${t.amount.toLocaleString("en-US")} RWF – ${t.description}`,
      at: t.createdAt,
    });
  for (const r of db.requisitions.filter(
    (x) => x.createdAt >= from && x.createdAt <= nowIso(),
  ))
    add({
      actorId: r.requesterId,
      action: "create",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Raised ${r.ref} – ${r.title}`,
      at: r.createdAt,
    });
  for (const r of db.taxReturns.filter(
    (x) => x.filedAt && at(x.filedAt, "10:00") >= from,
  ))
    add({
      actorId: diane,
      action: "file",
      entity: { type: "tax-return", id: r.id },
      entityRef: r.ref,
      summary: `Filed ${r.type.toUpperCase()} ${r.period} with RRA`,
      at: at(r.filedAt!, "10:00"),
    });
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today(), -i);
    add({
      actorId: SYSTEM,
      action: "import",
      entity: { type: "account", id: "acc-bk-main" },
      entityRef: "BK Main",
      summary: "Bank feed synced · Bank of Kigali – Main",
      at: at(d, "06:00"),
      module: "reconciliation",
    });
  }
  for (const m of ["08:01", "08:02", "08:04"])
    add({
      actorId: claudine,
      action: "sign-in-failed",
      entity: { type: "user", id: claudine },
      entityRef: "claudine-kamikazi",
      summary: "Failed sign-in attempt (wrong password)",
      at: at(addDays(today(), -1), m),
    });
  const affects = [
    userId("Jean Bosco Habimana"),
    userId("Eric Habimana"),
    userId("Olivier Mugenzi"),
  ];
  add({
    actorId: eric,
    action: "permission-change",
    entity: { type: "role", id: "department-manager" },
    entityRef: "Department manager",
    at: at(addDays(today(), -5), "14:20"),
    summary: "Changed Department manager access to Contracts",
    reason: "Managers renew their own supplier contracts (CEO request).",
    affects,
    diff: { contracts: ["view", "department"] },
    before: { contracts: "view" },
    after: { contracts: "department" },
  });
  add({
    actorId: diane,
    action: "export",
    entity: { type: "payroll", id: "2026-11" },
    entityRef: "PAYE 2026-11",
    summary: "Exported PAYE worksheet 2026-11",
    at: at(addDays(today(), -14), "11:05"),
  });

  const people = db.users.filter((u) => u.status === "active");
  while (out.length < TARGET) {
    const u = rng.pick(people);
    const r = rng.next();
    if (r < 0.35)
      add({
        actorId: u.id,
        action: "login",
        entity: { type: "user", id: u.id },
        entityRef: u.slug,
        summary: "Signed in",
        at: time(day()),
      });
    else if (r < 0.75) {
      const doc = rng.pick(db.documents);
      add({
        actorId: u.id,
        action: "view",
        entity: { type: "document", id: doc.id },
        entityRef: doc.name,
        summary: `Opened ${doc.name}`,
        at: time(day()),
      });
    } else if (r < 0.9) {
      const b = rng.pick(db.bills);
      add({
        actorId: u.id,
        action: "view",
        entity: { type: "bill", id: b.id },
        entityRef: b.ref,
        summary: `Viewed ${b.ref}`,
        at: time(day()),
      });
    } else
      add({
        actorId: u.id,
        action: "export",
        entity: { type: "report", id: "pnl" },
        entityRef: "Profit & loss",
        summary: "Exported Profit & loss (CSV)",
        at: time(day()),
        module: "reports",
      });
  }
  return chainAll(
    out
      .filter((e) => e.at <= nowIso())
      .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)),
  );
}

export function seedImportJobs(tenants: DB["tenants"]): ImportJob[] {
  const by = userId("Claudine Ingabire");
  const t1 = at(addDays(today(), -3), "10:12");
  const t2 = at(addDays(today(), -6), "15:40");
  const plus24 = (iso: string) =>
    new Date(Date.parse(iso) + 86_400_000)
      .toISOString()
      .replace(/\.\d{3}Z$/, "Z");
  return [
    {
      id: "imp-0001",
      type: "tenants",
      fileName: "tenants-kacyiru-heights.xlsx",
      rowCount: 14,
      byId: by,
      at: t1,
      undoUntil: plus24(t1),
      status: "done",
      mapping: {
        "Full name": "name",
        Phone: "phone",
        "National ID": "nationalId",
        Property: "property",
        Unit: "unit",
        Rent: "rent",
        "Lease start": "start",
      },
      results: { created: 3, updated: 0, skipped: 11, errors: 0 },
      created: tenants.slice(0, 3).map((t) => ({ type: "tenant", id: t.id })),
    },
    {
      id: "imp-0002",
      type: "products",
      fileName: "new-stock-december.csv",
      rowCount: 22,
      byId: userId("Olivier Mugenzi"),
      at: t2,
      undoUntil: plus24(t2),
      status: "undone",
      undoneAt: at(addDays(today(), -6), "16:05"),
      mapping: {
        SKU: "sku",
        Name: "name",
        Category: "category",
        Price: "unitPrice",
      },
      results: { created: 20, updated: 0, skipped: 2, errors: 0 },
      created: [],
    },
  ];
}
