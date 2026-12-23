/** Server implementation of `data/contracts/payroll-tax.ts`. See docs/integration-B0.md. */
import type { Approval, TaxReturn, Transaction } from "../../domain/index.ts";
import { ROLE_LABELS, type User } from "../../domain/people.ts";
import type { TaxRateVersion } from "../../domain/payroll.ts";
import type * as contract from "../contracts/payroll-tax.ts";
import { http, newKey, toMoney } from "../http/client.ts";
import { groupPayeRows, type PayeRow, type WhtLine } from "../selectors/payroll-tax.ts";
import { getPayAccounts } from "./compliance.ts";
import { clean } from "./pages.ts";
import { toDocument, type DocWire } from "./records-wire.ts";
import { uploadStaged } from "./upload.ts";

export { payeFileErrors, canPayDirect } from "../rules/payroll-tax.ts";

const enc = encodeURIComponent;
const get = async <T>(url: string) => (await http.get<T>(url)).data;
const post = async <T>(url: string, body?: unknown) => (await http.post<T>(url, body, { idempotencyKey: newKey() })).data;

type ReturnWire = Omit<TaxReturn, "filedAmount"> & { filedAmount: string | null };
const toReturn = (r: ReturnWire) => clean<TaxReturn>(toMoney(r, "filedAmount"));
type Doc = DocWire & { entityId: string };
const toTaxDoc = (d: Doc) => toDocument({ ...d, link: { entityType: "tax-return", entityId: d.entityId } }, "tax");
type Company = Awaited<ReturnType<typeof contract.getPayeReturn>>["company"];

type View = Awaited<ReturnType<typeof contract.getPayeReturn>>;
export const getPayeReturn: typeof contract.getPayeReturn = async (period) => {
  const d = await get<
    Omit<View, "paye" | "rssb" | "approval" | "payments" | "documents" | "previous" | "rates" | "versions" | "company" | "books"> & {
      rates: TaxRateVersion;
      versions: TaxRateVersion[];
      rows: (PayeRow & { rssbNumber?: string | null })[];
      paye: ReturnWire;
      rssb: ReturnWire;
      books: { posted: boolean; salaries: string; withheld: string; matches: boolean };
      approval: { status: string } | null;
      steps: { id: string; step: number; approverRole: User["role"]; decision: Approval["decision"]; comment: string | null; approverName: string | null }[];
      payments: { id: string; ref: string; type: "paye" | "rssb"; date: string; amount: string }[];
      previous: { period: string; filedAt: string; ack: string | null } | null;
      documents: Doc[];
      company: object | null;
    }
  >(`/taxes/paye/${enc(period)}`);
  const rows = d.rows.map((r) => ({ ...r, rssbNumber: r.rssbNumber ?? undefined })).sort((a, b) => b.gross - a.gross || a.name.localeCompare(b.name));
  const state = !d.approval ? ("none" as const) : d.approval.status === "approved" ? ("approved" as const) : d.approval.status === "pending" ? ("pending" as const) : ("rejected" as const);
  return {
    ...d,
    rows,
    groups: groupPayeRows(rows),
    paye: toReturn(d.paye),
    rssb: toReturn(d.rssb),
    payeAmount: Number(d.payeAmount),
    rssbAmount: Number(d.rssbAmount),
    amount: Number(d.amount),
    penaltyEstimate: Number(d.penaltyEstimate),
    missingRssb: rows.filter((r) => !r.rssbNumber),
    books: toMoney(d.books, "salaries", "withheld"),
    approval: { state, steps: d.steps.map((s) => clean<Approval>(s)) },
    approverNames: Object.fromEntries(d.steps.map((s) => [s.id, s.approverName ?? ROLE_LABELS[s.approverRole]])),
    company: clean<Company>({ tin: "", ...d.company }),
    payments: d.payments.map(
      (p) =>
        ({
          id: p.id,
          ref: p.ref,
          date: p.date,
          amount: Number(p.amount),
          counterparty: p.type === "rssb" ? "RSSB" : "Rwanda Revenue Authority",
          reference: p.ref,
        }) as Transaction,
    ),
    documents: d.documents.map(toTaxDoc),
    history: [],
    previous: (d.previous ? { period: d.previous.period, filedAt: d.previous.filedAt, ack: d.previous.ack ?? undefined } : undefined) as View["previous"],
  };
};

const payAccount = async (id: string) => (await getPayAccounts()).find((a) => a.id === id)?.name ?? "the account";

export const postPayroll: typeof contract.postPayroll = async (period, accountId) =>
  toMoney(await post<{ gross: string; net: string }>(`/payroll/${enc(period)}/post`, { accountId: accountId ?? (await getPayAccounts())[0]?.id }), "gross", "net");

export const sendPayeForApproval: typeof contract.sendPayeForApproval = async (period, note) => {
  const { route } = await post<{ route: User["role"][] }>(`/taxes/paye/${enc(period)}/approval`, { note: note?.trim() || undefined });
  return { approver: ROLE_LABELS[route[0]!], route };
};

export const markPayeFiled: typeof contract.markPayeFiled = async (period, { ackFile, ...input }) =>
  post(`/taxes/paye/${enc(period)}/file`, { ...input, ackUploadKey: await uploadStaged(ackFile) });

export const payPayeReturn: typeof contract.payPayeReturn = async (period, accountId) => {
  const { amount } = await post<{ amount: string }>(`/taxes/paye/${enc(period)}/pay`, { accountId });
  return { amount: Number(amount), account: await payAccount(accountId) };
};

export const updateEmployeeRssb: typeof contract.updateEmployeeRssb = async (userId, rssbNumber) => {
  await http.put(`/payroll/employees/${enc(userId)}/rssb`, { rssbNumber });
};

export const getWhtReturn: typeof contract.getWhtReturn = async (period) => {
  type Line = Omit<WhtLine, "gross" | "withheld" | "tin" | "invoiceRef" | "certificateId"> & {
    gross: string;
    withheld: string;
    tin: string | null;
    invoiceRef: string | null;
    certificateDocumentId: string | null;
  };
  const d = await get<{ taxReturn: ReturnWire; lines: Line[]; total: string; gross: string; amount: string; documents: Doc[]; company: object | null }>(
    `/taxes/wht/${enc(period)}`,
  );
  const lines = d.lines.map((l) =>
    clean<WhtLine>({ ...l, gross: Number(l.gross), withheld: Number(l.withheld), certificateId: l.certificateDocumentId }),
  );
  return {
    taxReturn: toReturn(d.taxReturn),
    lines,
    total: Number(d.total),
    amount: Number(d.amount),
    gross: Number(d.gross),
    missingTin: lines.filter((l) => !l.tin),
    company: clean<Company>({ tin: "", ...d.company }),
    documents: d.documents.map(toTaxDoc),
    certificates: lines
      .filter((l) => l.certificateId)
      .map((l) => toDocument({ id: l.certificateId!, name: `WHT certificate – ${l.supplier} – ${l.billRef}.pdf` }, "tax")),
    history: [],
  };
};

export const issueWhtCertificate: typeof contract.issueWhtCertificate = async (billId) => post(`/bills/${enc(billId)}/wht-certificate`);
