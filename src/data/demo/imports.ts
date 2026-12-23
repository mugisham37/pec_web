/**
 * S60 import jobs. Validation runs on the client with domain/import.ts normalisers; these calls
 * write the result, record an ImportJob and allow undo for 24 h.
 */
import type { BankStatementLine, Customer, EntityLink, ImportJob, ImportType, Lease, Product, Property, StockMovement, Supplier, Tenant, Unit, Variant } from "../../domain/index.ts";
import { checkRows, importable } from "../../domain/import-rules.ts";
import { importContext } from "../selectors/import.ts";
import type { PageParams } from "../http/client.ts";
import { pageOf } from "./paging.ts";
import { canImport, UNDO_WINDOW_MS } from "../../domain/import.ts";
import { addDays, addMonths, nowIso } from "../clock.ts";
import { getDb, insert, mutate, nextRefs, update, type Collection, type DB } from "../db.ts";
import { isLocked } from "../selectors/finance-views.ts";
import { actor, ApiError, audit, newId, notFound, request } from "./client.ts";

function guard(type: ImportType) {
  const user = actor();
  if (!canImport(user, type)) throw new ApiError("You don't have access to import this.", "forbidden");
  return user;
}
const plus24h = (iso: string) => new Date(Date.parse(iso) + UNDO_WINDOW_MS).toISOString().replace(/\.\d{3}Z$/, "Z");

function record(type: ImportType, fileName: string, rows: number, created: EntityLink[], extra: Partial<ImportJob> = {}): ImportJob {
  const at = nowIso();
  const job: ImportJob = {
    id: newId("imp"), type, fileName, rowCount: rows, mapping: {}, byId: actor().id, at, undoUntil: plus24h(at), status: "done",
    results: { created: created.length, updated: 0, skipped: rows - created.length, errors: 0 }, created, ...extra,
  };
  insert("importJobs", job);
  audit({ action: "import", entity: { type: "import", id: job.id }, entityRef: fileName, summary: `Imported ${created.length} ${type} from ${fileName}` });
  return job;
}

export const listImportJobs = () => request(() => [...getDb().importJobs].sort((a, b) => b.at.localeCompare(a.at)));

export type ImportJobRow = ImportJob & { byName: string };
const withName = (j: ImportJob): ImportJobRow => ({ ...j, byName: getDb().users.find((u) => u.id === j.byId)?.name ?? "Someone" });
export const listImportJobsPage = async (p: PageParams) =>
  pageOf((await listImportJobs()).map(withName), p, { fileName: (j) => j.fileName, at: (j) => j.at, rowCount: (j) => j.rowCount });

export type ImportRecord = { link: EntityLink; rec?: { label: string; href?: string } };
/** Name + link for a created record, when it still exists. */
function recordOf(db: DB, l: EntityLink): ImportRecord["rec"] {
  switch (l.type) {
    case "tenant": {
      const t = db.tenants.find((x) => x.id === l.id);
      return t && { label: t.name, href: `/real-estate/tenants/${t.slug}` };
    }
    case "lease": {
      const x = db.leases.find((y) => y.id === l.id);
      return x && { label: `Lease ${x.ref}`, href: `/real-estate/leases/${x.ref}` };
    }
    case "property": {
      const p = db.properties.find((x) => x.id === l.id);
      return p && { label: p.name, href: `/real-estate/properties/${p.slug}` };
    }
    case "unit": {
      const u = db.units.find((x) => x.id === l.id);
      return u && { label: `Unit ${u.label}` };
    }
    case "product": {
      const p = db.products.find((x) => x.id === l.id);
      return p && { label: `${p.name} · ${p.sku}`, href: `/ecommerce/products/${p.sku}` };
    }
    case "customer": {
      const c = db.customers.find((x) => x.id === l.id);
      return c && { label: c.name, href: `/ecommerce/customers/${c.slug}` };
    }
    case "supplier": {
      const s = db.suppliers.find((x) => x.id === l.id);
      return s && { label: s.name, href: `/ecommerce/suppliers/${s.slug}` };
    }
    case "account": {
      const a = db.accounts.find((x) => x.id === l.id);
      return a && { label: a.name, href: `/finance/accounts?account=${a.slug}` };
    }
    case "statement-line": {
      const s = db.statementLines.find((x) => x.id === l.id);
      return s && { label: `${s.date} · ${s.description}` };
    }
  }
}

/** The job page: the job, who ran it and what it created. */
export const getImportDetail = async (id: string) => {
  const job = withName(await getImportJob(id));
  return { job, records: job.created.map((link): ImportRecord => ({ link, rec: recordOf(getDb(), link) })) };
};

/** Lookups for the row check the browser runs before importing. */
export const getImportContext = (type: ImportType) => request(() => (void type, importContext(getDb())));

/** Any other type: the caller created the records; this logs the job so it can be undone. */
export const recordImportJob = (type: ImportType, fileName: string, rows: number, created: EntityLink[], mapping: Record<string, string> = {}) =>
  request(() => {
    guard(type);
    return record(type, fileName, rows, created, { mapping });
  });

export type OpeningBalanceRow = { accountId: string; balance: number };
/** Sets each account's opening balance on the books start date. Blocked in a closed (locked) month. */
export const importOpeningBalances = (rows: OpeningBalanceRow[], fileName: string) =>
  request(() => {
    guard("opening-balances");
    const db = getDb();
    const asOf = db.company.booksStart;
    if (!asOf) throw new ApiError("Set the books start date in Company profile first.", "invalid");
    if (isLocked(db, asOf)) throw new ApiError(`${asOf.slice(0, 7)} is closed. Reopen it to change opening balances.`, "conflict");
    const previous: NonNullable<ImportJob["previous"]> = {};
    for (const r of rows) {
      const a = db.accounts.find((x) => x.id === r.accountId) ?? notFound("Account");
      previous[a.id] = { openingBalance: a.openingBalance, openingDate: a.openingDate };
    }
    mutate((d) => ({ accounts: d.accounts.map((a) => { const r = rows.find((x) => x.accountId === a.id); return r ? { ...a, openingBalance: r.balance, openingDate: asOf } : a; }) }));
    return record("opening-balances", fileName, rows.length, rows.map((r) => ({ type: "account", id: r.accountId })), { previous });
  });

export type TransactionRow = { accountId: string; date: string; amount: number; description: string };
/** Bank lines go to the reconciliation inbox as unmatched statement lines, never posted directly. */
export const importTransactions = (rows: TransactionRow[], fileName: string) =>
  request(() => {
    guard("transactions");
    const db = getDb();
    const closed = rows.find((r) => isLocked(db, r.date));
    if (closed) throw new ApiError(`${closed.date} is in a closed month. Remove those rows or reopen the month.`, "conflict");
    const lines: BankStatementLine[] = rows.map((r) => ({ id: newId("stl"), accountId: r.accountId, date: r.date, amount: r.amount, description: r.description }));
    mutate((d) => ({ statementLines: [...d.statementLines, ...lines] }));
    return record("transactions", fileName, rows.length, lines.map((l) => ({ type: "statement-line", id: l.id })));
  });

/** Records that can't be removed on undo because something outside this import now depends on them. */
function hasDependants(link: EntityLink, own: Set<string>): boolean {
  const db = getDb();
  const paid = (leaseId: string) => db.rentPayments.some((p) => p.leaseId === leaseId);
  switch (link.type) {
    case "statement-line": return !!db.statementLines.find((l) => l.id === link.id)?.matchedTransactionId;
    case "lease": return paid(link.id);
    case "tenant": return db.leases.some((l) => l.tenantId === link.id && (!own.has(l.id) || paid(l.id)));
    case "unit": return db.leases.some((l) => l.unitId === link.id && !own.has(l.id));
    case "property": return db.units.some((u) => u.propertyId === link.id && !own.has(u.id));
    case "product": return db.variants.some((v) => v.productId === link.id && db.stockMovements.some((m) => m.variantId === v.id && m.reason !== "opening"));
    case "customer": return db.orders.some((o) => o.customerId === link.id);
    case "supplier": return db.products.some((p) => p.supplierId === link.id && !own.has(p.id)) || db.purchaseOrders.some((po) => po.supplierId === link.id);
    default: return false;
  }
}
const COLLECTION = { "statement-line": "statementLines", lease: "leases", tenant: "tenants", unit: "units", property: "properties", product: "products", customer: "customers", supplier: "suppliers" } as const;

/** Within 24 h: removes untouched records, keeps the rest (reported), reverses opening balances. */
export const undoImport = (id: string) =>
  request(() => {
    const job = getDb().importJobs.find((j) => j.id === id) ?? notFound("Import");
    guard(job.type);
    if (job.status === "undone") throw new ApiError("This import was already undone.", "conflict");
    if (Date.parse(nowIso()) > Date.parse(job.undoUntil)) throw new ApiError("Undo is only possible for 24 hours after an import.", "conflict");
    const kept: EntityLink[] = [];
    if (job.type === "opening-balances") {
      const prev = job.previous ?? {};
      mutate((d) => ({ accounts: d.accounts.map((a) => (prev[a.id] ? { ...a, ...prev[a.id] } : a)) }));
    } else {
      const drop = new Set<string>();
      const own = new Set(job.created.map((l) => l.id));
      for (const link of job.created) {
        if (hasDependants(link, own) || !(link.type in COLLECTION)) kept.push(link);
        else drop.add(link.id);
      }
      mutate((d) => {
        const patch: Partial<Record<Collection, unknown>> = {};
        for (const [type, col] of Object.entries(COLLECTION)) if (job.created.some((l) => l.type === type)) patch[col] = (d[col] as { id: string }[]).filter((r) => !drop.has(r.id));
        const variants = d.variants.filter((v) => drop.has(v.productId)).map((v) => v.id);
        if (variants.length) {
          patch.variants = d.variants.filter((v) => !drop.has(v.productId));
          patch.stockMovements = d.stockMovements.filter((m) => !variants.includes(m.variantId));
        }
        return patch as Partial<Pick<DB, Collection>>;
      });
    }
    update("importJobs", id, { status: "undone", undoneAt: nowIso(), kept });
    audit({ action: "delete", entity: { type: "import", id }, entityRef: job.fileName, summary: `Undid import of ${job.fileName}${kept.length ? ` (kept ${kept.length} changed records)` : ""}` });
    return { kept };
  });

/* ------------------------------------------------------------------ S60 generic runner */

export type RunImportInput = {
  type: ImportType;
  fileName: string;
  /** Mapped rows (field key → cell text), already fixed by the user. */
  rows: Record<string, string>[];
  mapping?: Record<string, string>;
  /** Total rows in the file, for the job record (rows not sent are skipped). */
  fileRows?: number;
  /** Continue an earlier chunk of the same import. */
  jobId?: string;
};

const slugOf = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";

/**
 * Re-checks the rows with the same pure checker the browser used, creates every importable row
 * and records (or extends) one ImportJob. Errors and duplicates are skipped, never imported.
 */
export const runImport = (input: RunImportInput) =>
  request(() => {
    const user = guard(input.type);
    const db0 = getDb();
    const checked = checkRows(input.type, input.rows, importContext(db0));
    const ok = importable(checked).map((r) => r.clean);
    const at = nowIso();
    const s = (v: unknown) => (v === undefined ? undefined : String(v));
    const created: EntityLink[] = [];
    const previous: NonNullable<ImportJob["previous"]> = {};
    switch (input.type) {
      case "tenants": {
        const tenants: Tenant[] = [];
        const leases: Lease[] = [];
        const refs = nextRefs(db0.leases, "LSE", ok.filter((c) => c.unitId).length);
        ok.forEach((c, i) => {
          const slug = `${slugOf(s(c.name)!)}-${String(db0.tenants.length + i + 1).padStart(3, "0")}`;
          const t: Tenant = { id: `ten-${slug}`, slug, createdAt: at, createdBy: user.id, name: s(c.name)!, kind: "person", contact: { ...(c.phone && { phone: s(c.phone) }), ...(c.email && { email: s(c.email) }) }, idNumber: s(c.nationalId) };
          tenants.push(t);
          created.push({ type: "tenant", id: t.id });
          if (c.unitId) {
            const start = s(c.leaseStart)!;
            const l: Lease = { id: newId("lse"), ref: refs.shift()!, createdAt: at, createdBy: user.id, unitId: s(c.unitId)!, tenantId: t.id, start, end: s(c.leaseEnd) ?? addDays(addMonths(start, 12), -1), rent: Number(c.rent), frequency: "monthly", deposit: Number(c.deposit ?? 0), dueDay: 5, status: "active" };
            leases.push(l);
            created.push({ type: "lease", id: l.id });
          }
        });
        mutate((d) => ({ tenants: [...d.tenants, ...tenants], leases: [...d.leases, ...leases] }));
        break;
      }
      case "properties": {
        const props: Property[] = [];
        const units: Unit[] = [];
        for (const c of ok) {
          let pid = s(c.propertyId) ?? props.find((p) => p.name.toLowerCase() === s(c.property)!.toLowerCase())?.id;
          if (!pid) {
            const slug = uniqueSlugFor(s(c.property)!, [...getDb().properties, ...props].map((p) => p.slug));
            const p: Property = { id: `prop-${slug}`, slug, createdAt: at, createdBy: user.id, name: s(c.property)!, landlordId: s(c.landlordId)!, type: c.propertyType as Property["type"], neighbourhood: s(c.sector) ?? s(c.district)!, address: `${s(c.sector) ?? s(c.district)}, Kigali`, district: s(c.district)!, ...(c.sector && { sector: s(c.sector) }), description: "", photos: [], status: "active" };
            props.push(p);
            created.push({ type: "property", id: p.id });
            pid = p.id;
          }
          const fallback: Unit["type"] = c.propertyType === "houses" ? "house" : c.propertyType === "offices" ? "office" : c.propertyType === "commercial" ? "shop" : "1-bed";
          const u: Unit = { id: `unit-${pid.slice(5)}-${slugOf(s(c.unit)!)}`, createdAt: at, propertyId: pid, label: s(c.unit)!, type: (c.unitType as Unit["type"]) ?? fallback, floor: 0, sizeSqm: Number(c.size ?? 40) || 40, rent: Number(c.rent) };
          units.push(u);
          created.push({ type: "unit", id: u.id });
        }
        mutate((d) => ({ properties: [...d.properties, ...props], units: [...d.units, ...units] }));
        break;
      }
      case "products": {
        const products: Product[] = [];
        const variants: Variant[] = [];
        const moves: StockMovement[] = [];
        ok.forEach((c, i) => {
          const p: Product = { id: newId("prd"), slug: `${slugOf(s(c.name)!)}-${db0.products.length + i + 1}`, sku: s(c.sku)!, createdAt: at, createdBy: user.id, name: s(c.name)!, category: c.category as Product["category"], supplierId: s(c.supplierId)!, cost: Number(c.cost), price: Number(c.price), image: "", lowStockAt: Number(c.reorder ?? 0), maxStock: Math.max(1, Number(c.reorder ?? 1) * 4), status: "active" };
          const v: Variant = { id: newId("var"), productId: p.id, sku: p.sku, options: {} };
          products.push(p);
          variants.push(v);
          if (Number(c.stock) > 0) moves.push({ id: newId("stm"), variantId: v.id, qty: Number(c.stock), reason: "opening", at, byId: user.id, note: `Imported from ${input.fileName}` });
          created.push({ type: "product", id: p.id });
        });
        mutate((d) => ({ products: [...d.products, ...products], variants: [...d.variants, ...variants], stockMovements: [...d.stockMovements, ...moves] }));
        break;
      }
      case "customers": {
        const rows: Customer[] = ok.map((c, i) => ({ id: newId("cus"), slug: `${slugOf(s(c.name)!)}-${db0.customers.length + i + 1}`, createdAt: at, createdBy: user.id, name: s(c.name)!, kind: c.tin ? "company" : "person", contact: { ...(c.phone && { phone: s(c.phone) }), ...(c.email && { email: s(c.email) }) }, ...(c.tin && { tin: s(c.tin) }), address: s(c.address) ?? "" }));
        mutate((d) => ({ customers: [...d.customers, ...rows] }));
        created.push(...rows.map((r) => ({ type: "customer", id: r.id })));
        break;
      }
      case "suppliers": {
        const rows: Supplier[] = ok.map((c, i) => ({ id: newId("sup"), slug: `${slugOf(s(c.name)!)}-${db0.suppliers.length + i + 1}`, createdAt: at, createdBy: user.id, name: s(c.name)!, contact: { ...(c.phone && { phone: s(c.phone) }), ...(c.email && { email: s(c.email) }) }, tin: s(c.tin)!, paymentTermsDays: Number(c.terms ?? 30) }));
        mutate((d) => ({ suppliers: [...d.suppliers, ...rows] }));
        created.push(...rows.map((r) => ({ type: "supplier", id: r.id })));
        break;
      }
      case "opening-balances": {
        const asOf = db0.company.booksStart;
        if (!asOf) throw new ApiError("Set the books start date in Company profile first.", "invalid");
        for (const c of ok) {
          const a = db0.accounts.find((x) => x.id === c.accountId)!;
          previous[a.id] ??= { openingBalance: a.openingBalance, openingDate: a.openingDate };
        }
        mutate((d) => ({ accounts: d.accounts.map((a) => { const c = ok.find((x) => x.accountId === a.id); return c ? { ...a, openingBalance: Number(c.balance), openingDate: asOf } : a; }) }));
        created.push(...ok.map((c) => ({ type: "account", id: s(c.accountId)! })));
        break;
      }
      case "transactions": {
        const lines: BankStatementLine[] = ok.map((c) => ({ id: newId("stl"), accountId: s(c.accountId)!, date: s(c.date)!, amount: Number(c.amount), description: s(c.description)! }));
        mutate((d) => ({ statementLines: [...d.statementLines, ...lines] }));
        created.push(...lines.map((l) => ({ type: "statement-line", id: l.id })));
        break;
      }
    }
    if (input.jobId) {
      const job = getDb().importJobs.find((j) => j.id === input.jobId) ?? notFound("Import");
      const created2 = job.results.created + ok.length;
      const results = { ...job.results, created: created2, skipped: job.rowCount - created2 };
      update("importJobs", job.id, { created: [...job.created, ...created], results, previous: { ...previous, ...job.previous } });
      return getDb().importJobs.find((j) => j.id === job.id)!;
    }
    const job = record(input.type, input.fileName, input.fileRows ?? input.rows.length, created, { mapping: input.mapping ?? {}, previous: input.type === "opening-balances" ? previous : undefined });
    const fileSkipped = (input.fileRows ?? input.rows.length) - ok.length;
    update("importJobs", job.id, { results: { created: ok.length, updated: 0, skipped: fileSkipped, errors: checked.filter((r) => r.status === "error").length } });
    return getDb().importJobs.find((j) => j.id === job.id)!;
  });

const uniqueSlugFor = (name: string, taken: string[]) => {
  const base = slugOf(name);
  let slug = base;
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`;
  return slug;
};

export const getImportJob = (id: string) =>
  request(() => getDb().importJobs.find((j) => j.id === id) ?? notFound("Import"));

/** Ids still undoable vs kept, for the confirm text ("3 will be kept"). */
export const undoPreview = (id: string) =>
  request(() => {
    const job = getDb().importJobs.find((j) => j.id === id) ?? notFound("Import");
    const ids = new Set(job.created.map((l) => l.id));
    const kept = job.created.filter((l) => hasDependants(l, ids));
    return { kept: kept.length, removable: job.created.length - kept.length };
  });
