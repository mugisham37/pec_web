/** Server implementation of `data/contracts/compliance.ts`. See docs/integration-B0.md. */
import type { Contract, TaxObligation, TaxReturn } from "../../domain/index.ts";
import type { User } from "../../domain/people.ts";
import { departments } from "../../lib/tones.ts";
import type * as contract from "../contracts/compliance.ts";
import { http, newKey, toMoney, type Page, type PageParams } from "../http/client.ts";
import { CONTRACT_TAB, contractKpis, TAX_LABEL, taxPeriodLabel, type ContractPayment, type VatDoc, type VatLine } from "../selectors/compliance.ts";
import { all, allowed, clean } from "./pages.ts";
import { toDocument, type DocWire } from "./records-wire.ts";
import { uploadStaged } from "./upload.ts";
import { ifMatch } from "../http/versions.ts";

// Constants and synchronous helpers.
export { fileReturnErrors, renewalErrors, contractErrors } from "../rules/compliance.ts";

const enc = encodeURIComponent;
const get = async <T>(url: string, params?: object) => (await http.get<T>(url, { params })).data;
const post = async <T>(url: string, body?: unknown, once = false) => (await http.post<T>(url, body, once ? { idempotencyKey: newKey() } : {})).data;
const num = (v: string | number | null | undefined) => (v === null || v === undefined ? undefined : Number(v));

/* ───────────── Taxes ───────────── */

type ReturnWire = Omit<TaxReturn, "filedAmount"> & { filedAmount: string | null };
const toReturn = (r: ReturnWire) => clean<TaxReturn>(toMoney(r, "filedAmount"));
type RowWire = { taxReturn: ReturnWire; state: contract.TaxRowState; amount: string | null; expected: string | null; estimate: boolean };
const toRow = (r: RowWire) => {
  const taxReturn = toReturn(r.taxReturn);
  return {
    taxReturn,
    state: r.state,
    amount: num(r.amount),
    expected: num(r.expected),
    estimate: r.estimate,
    label: TAX_LABEL[taxReturn.type],
    period: taxPeriodLabel(taxReturn.period),
  };
};

export const listTaxReturns: typeof contract.listTaxReturns = async () => {
  const rows: RowWire[] = [];
  let cursor: string | undefined;
  do {
    const page: Page<RowWire> = await get("/tax-returns", { limit: 100, cursor });
    rows.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return rows.map(toRow);
};

type Totals = { output: string; input: string; payable: string };
const totalsOf = (t: Totals) => ({ output: Number(t.output), input: Number(t.input), payable: Number(t.payable) });

const toTaxDoc = (x: DocWire & { entityId: string }) => ({ ...toDocument({ ...x, link: { entityType: "tax-return", entityId: x.entityId } }, "tax"), uploaderName: x.uploaderName ?? undefined });

export type TaxPageParams = PageParams & { type?: string; year?: string; q?: string; dueWithin?: number };
/** The register, one page at a time; `counts` (per tax type) comes with the first page only. */
export async function pageTaxReturns(params: TaxPageParams) {
  const d = await get<{ items: RowWire[]; nextCursor: string | null; documents: (DocWire & { entityId: string })[]; counts?: { type: string; count: number }[] }>("/tax-returns", params);
  return { items: d.items.map(toRow), nextCursor: d.nextCursor, documents: d.documents.map(toTaxDoc), counts: d.counts };
}

export const getTaxesHub: typeof contract.getTaxesHub = async () => {
  const d = await get<{
    rows: RowWire[];
    documents: (DocWire & { entityId: string })[];
    obligations: (Omit<TaxObligation, "id"> & { type: TaxObligation["id"] })[];
    company: object | null;
    vat: Totals & { period: string };
  }>("/taxes/hub");
  return {
    rows: d.rows.map(toRow),
    documents: d.documents.map(toTaxDoc),
    obligations: d.obligations.map((o) => ({ ...o, id: o.type })),
    company: clean<Awaited<ReturnType<typeof contract.getTaxesHub>>["company"]>({ tin: "", ...d.company }),
    vat: { ...totalsOf(d.vat), period: d.vat.period, outputBase: 0, inputBase: 0, excludedVat: 0 },
  };
};

export const getPayAccounts: typeof contract.getPayAccounts = async () => {
  const rows = await allowed(get<{ id: string; name: string; kind: string; balance: string | number }[]>("/accounts"), []);
  return rows.filter((a) => a.kind !== "cash").map((a) => ({ id: a.id, name: a.name, balance: Number(a.balance) }));
};

type EntryWire = { entryId: string; date: string; memo: string; sourceType: string | null; sourceId: string | null; vat: string; base: string };
const SOURCE_LABEL: Record<string, string> = { invoice: "Invoices", bill: "Bills", order: "Product sales", "ticket-sale": "Ticket sales", return: "Refunds (credit notes)" };
function vatLines(entries: EntryWire[]): VatLine[] {
  const lines = new Map<string, VatLine>();
  for (const e of entries) {
    const id = e.sourceType ?? "journal";
    const line = lines.get(id) ?? { id, label: SOURCE_LABEL[id] ?? id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()), base: 0, vat: 0, rate: "18%" as const, docs: [], noun: "entry" };
    const doc: VatDoc = { id: e.entryId, ref: e.date, label: e.memo, base: Number(e.base), vat: Number(e.vat) };
    line.base += doc.base;
    line.vat += doc.vat;
    line.docs.push(doc);
    lines.set(id, line);
  }
  return [...lines.values()];
}

export const getVatReturn: typeof contract.getVatReturn = async (period) => {
  const d = await get<
    RowWire & {
      sheet: { output: EntryWire[]; input: EntryWire[]; totals: Totals; excluded: { id: string; vendor: string; amount: string; vat: string }[] };
      previous: { period: string; totals: Totals };
      locked: boolean;
      closeStatus: "open" | "in-review" | "locked";
      reconciled: boolean;
      company: object | null;
      invoices: number;
      invoicesWithoutEbm: number;
      documents: (DocWire & { entityId: string })[];
    }
  >(`/taxes/vat/${enc(period)}`);
  const row = toRow(d);
  const output = vatLines(d.sheet.output);
  const input = vatLines(d.sheet.input);
  const excluded = d.sheet.excluded.map((e) => ({ id: e.id, ref: e.vendor, label: e.vendor, base: Number(e.amount) - Number(e.vat), vat: Number(e.vat) }));
  const sum = (ls: VatLine[]) => ls.reduce((s, l) => s + l.base, 0);
  return {
    taxReturn: row.taxReturn,
    state: row.state,
    amount: row.amount,
    sheet: {
      output,
      input,
      excluded,
      totals: { ...totalsOf(d.sheet.totals), outputBase: sum(output), inputBase: sum(input), excludedVat: excluded.reduce((s, e) => s + e.vat, 0) },
    },
    previous: { period: d.previous.period, totals: { ...totalsOf(d.previous.totals), outputBase: 0, inputBase: 0, excludedVat: 0 } },
    locked: d.locked,
    closeStatus: d.closeStatus,
    reconciled: d.reconciled,
    invoicesWithoutEbm: d.invoicesWithoutEbm,
    invoices: d.invoices,
    ackDocument: d.documents[0] && toDocument(d.documents[0], "tax"),
    history: [],
    company: clean<Awaited<ReturnType<typeof contract.getVatReturn>>["company"]>({ tin: "", ...d.company }),
  };
};

export const markVatReady: typeof contract.markVatReady = async (id) => {
  await post(`/tax-returns/${enc(id)}/ready`);
};

export const markTaxFiled: typeof contract.markTaxFiled = async ({ id, ackFile, amount, note, accountId, ...input }) =>
  toReturn(
    await post<ReturnWire>(
      `/tax-returns/${enc(id)}/file`,
      { ...input, amount: String(amount), ackUploadKey: await uploadStaged(ackFile), accountId: input.paidNow ? accountId : undefined, note: note?.trim() || undefined },
      true,
    ),
  );

export const payTaxReturn: typeof contract.payTaxReturn = async (id, accountId, receiptFile) => {
  await post(`/tax-returns/${enc(id)}/pay`, { accountId, receiptUploadKey: await uploadStaged(receiptFile) }, true);
};

export const askSuppliersForEbm: typeof contract.askSuppliersForEbm = async (vendors, message) =>
  (await post<{ count: number }>("/taxes/ebm-requests", { vendors, message }, true)).count;

/* ───────────── Contracts ───────────── */

type ContractWire = Omit<Contract, "value"> & { value: string };
const toContract = (c: ContractWire) => clean<Contract>(toMoney(c, "value"));
type Person = { id: string; name: string };
type ItemWire = { contract: ContractWire; state: contract.ContractRowState; monthly: string | null; ownerName: string };
type ListWire = Page<ItemWire> & { kpis: unknown; users: Person[] };
const toItem = (r: ItemWire) => {
  const contract = toContract(r.contract);
  return { contract, state: r.state, monthly: num(r.monthly), owner: { id: contract.ownerId, name: r.ownerName } as User };
};

async function contractPages(archived: boolean) {
  const items: ItemWire[] = [];
  let users: Person[] = [];
  let cursor: string | undefined;
  do {
    const page: ListWire = await get("/contracts", { archived, limit: 100, cursor });
    items.push(...page.items);
    users = page.users;
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return { items, users };
}

export const listContracts: typeof contract.listContracts = async () => {
  const [live, archived] = await Promise.all([contractPages(false), contractPages(true)]);
  const liveRows = live.items.map(toItem);
  return {
    rows: [...liveRows, ...archived.items.map(toItem)],
    kpis: contractKpis(liveRows.map((r) => r.state)),
    scope: undefined,
    users: live.users as User[],
  };
};

export const listContractsPage: typeof contract.listContractsPage = async ({ tab, ...p }) => {
  const d = await get<ListWire>("/contracts", { ...p, tab: tab && tab in TABS ? tab : undefined });
  return { items: d.items.map(toItem), nextCursor: d.nextCursor };
};
const TABS = Object.fromEntries(Object.values(CONTRACT_TAB).map((t) => [t, true]));

export const getContract: typeof contract.getContract = async (ref) => {
  const d = await get<{
    contract: ContractWire;
    state: contract.ContractRowState;
    monthly: string | null;
    owner: Person;
    users: Person[];
    renewal: { id: string; ref: string; start: string } | null;
    previous: { id: string; ref: string; start: string } | null;
    documents: DocWire[];
    payments: { id: string; ref: string; date: string; amount: string; status: ContractPayment["status"] }[];
  }>(`/contracts/${enc(ref)}`);
  const contract = toContract(d.contract);
  const linked = contract.parties.find((p) => p.link)?.link?.type;
  return {
    contract,
    state: d.state,
    monthly: num(d.monthly),
    owner: d.owner as User,
    payments: d.payments.map((p) => ({
      ...p,
      amount: Number(p.amount),
      label: `${linked === "lease" ? "Rent" : linked === "landlord" ? "Payout" : "Bill"} ${p.date.slice(0, 7)}`,
    })),
    documents: d.documents.map((x) => toDocument({ ...x, link: { entityType: "contract", entityId: contract.id } }, "contracts")),
    renewal: (d.renewal ?? undefined) as Contract | undefined,
    previous: (d.previous ?? undefined) as Contract | undefined,
    // Not served: budget fit and the linked record's name.
    budget: undefined,
    link: contract.parties.find((p) => p.link)?.link,
    linkName: undefined,
    department: departments[contract.departmentId]?.label ?? contract.departmentId,
    history: [],
    users: d.users as User[],
  };
};

const contractPath = (id: string, rest = "") => `/contracts/${enc(id)}${rest}`;
export const archiveContract: typeof contract.archiveContract = async (id) => {
  await post(contractPath(id, "/archive"), { archived: true });
};
export const restoreContract: typeof contract.restoreContract = async (id) => {
  await post(contractPath(id, "/archive"), { archived: false });
};
export const changeContractOwner: typeof contract.changeContractOwner = async (id, ownerId) => {
  await http.put(contractPath(id, "/owner"), { ownerId }, ifMatch(id));
  const { users } = await get<ListWire>("/contracts", { limit: 1 });
  return users.find((u) => u.id === ownerId)?.name ?? "the new owner";
};
export const letContractEnd: typeof contract.letContractEnd = async (id, reason) => {
  await post(contractPath(id, "/let-end"), { reason: reason.trim() });
};
export const undoLetEnd: typeof contract.undoLetEnd = async (id) => {
  await http.delete(contractPath(id, "/let-end"));
};
export const startRenewal: typeof contract.startRenewal = async (id, input) =>
  toContract(await post<ContractWire>(contractPath(id, "/renewals"), { ...input, monthly: String(input.monthly) }, true));
export const createContract: typeof contract.createContract = async (i) =>
  toContract(await post<ContractWire>("/contracts", { ...i, value: String(i.value), end: i.end || undefined, scope: i.scope?.trim() || undefined }, true));
export const markContractSigned: typeof contract.markContractSigned = async (id) => {
  await post(contractPath(id, "/signed"));
};
export const resendForSignature: typeof contract.resendForSignature = async (id) =>
  (await post<{ party: string }>(contractPath(id, "/signature-requests"), undefined, true)).party;
export const duplicateContract: typeof contract.duplicateContract = async (id) => toContract(await post<ContractWire>(contractPath(id, "/duplicate"), undefined, true));
export const uploadContractDocument: typeof contract.uploadContractDocument = async (id, fileName) =>
  (await post<{ version: number }>(contractPath(id, "/documents"), { uploadKey: await uploadStaged(fileName), name: fileName }, true)).version;

export const listDocuments: typeof contract.listDocuments = async (folder) => {
  return (await all<DocWire>("/documents", { folder })).map((d) => toDocument(d));
};

