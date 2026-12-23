/** Server implementation of `data/contracts/settings.ts`. See docs/integration-B0.md. */
import type { Account, ApprovalRule, Company, Department, DepartmentId } from "../../domain/index.ts";
import type { TaxRateVersion } from "../../domain/payroll.ts";
import type { NumberFormat, SetupState } from "../../domain/settings.ts";
import type * as contract from "../contracts/settings.ts";
import { http, newKey, toMoney } from "../http/client.ts";
import {  allowed, clean } from "./pages.ts";
import { listRoles, listUsers } from "./people.ts";
import { uploadFile } from "./upload.ts";

// Pure helpers: they read only what is passed in (see `loadOrg`).
export { companyErrors, departmentUsage, numberingState, numberFormatErrors, bandsError, NUMBERED } from "../rules/settings.ts";

/** Versions from the last read, sent as If-Match. */
const versions = new Map<string, number>();
export const match = (key: string) => {
  const v = versions.get(key);
  return { headers: v ? { "If-Match": String(v) } : {} };
};

type CompanyRow = object & { logoUrl: string | null; version: number };
export function toCompany(row: CompanyRow, setup?: SetupState): Company {
  versions.set("company", row.version);
  const { logoUrl, ...rest } = row;
  return { ...clean<Company>(rest), logo: logoUrl ?? undefined, setup: setup ?? { steps: {} } };
}
/** A picked file is a data URL (upload it), a cleared one is empty, anything else is unchanged. */
export async function logoKey(logo: string | undefined): Promise<string | null | undefined> {
  if (!logo) return null;
  if (!logo.startsWith("data:")) return undefined;
  const blob = await (await fetch(logo)).blob();
  return uploadFile(new File([blob], "logo", { type: blob.type }), "/company/logo/upload");
}

export const getCompany: typeof contract.getCompany = async () => toCompany((await http.get<CompanyRow>("/company")).data);

export const saveCompanyProfile: typeof contract.saveCompanyProfile = async ({ logo, ...v }) => {
  const body = {
    legalName: v.legalName ?? "",
    tradingName: v.tradingName ?? "",
    tin: v.tin,
    rdbCode: v.rdbCode ?? "",
    vatRegistered: !!v.vatRegistered,
    email: v.email,
    phone: v.phone,
    address: v.address,
    logoUploadKey: await logoKey(logo),
  };
  return toCompany((await http.put<CompanyRow>("/company", body, match("company"))).data);
};

export const verifyTin: typeof contract.verifyTin = async (tin) =>
  (await http.get<{ registered: boolean }>(`/integrations/rra/tin/${encodeURIComponent(tin.replace(/\s/g, ""))}`)).data.registered;

type DepartmentRow = object & { id: DepartmentId; version: number };
const toDepartment = (d: DepartmentRow) => {
  versions.set(d.id, d.version);
  return clean<Department & { people: number; openRequests: number }>(d);
};
export const saveDepartment: typeof contract.saveDepartment = async (id, input) => {
  const body = { name: input.name, code: input.code ?? "", headId: input.headId || null, colour: input.colour ?? null };
  return toDepartment((await http.put<DepartmentRow>(`/departments/${id}`, body, match(id))).data);
};
export const setDepartmentArchived: typeof contract.setDepartmentArchived = async (id, archived) => {
  toDepartment((await http.post<DepartmentRow>(`/departments/${id}/archive`, { archived })).data);
};

type FormatRow = NumberFormat & { last: number; version: number };
const toFormat = (f: FormatRow) => {
  versions.set(f.id, f.version);
  return f;
};
export const updateNumberFormat: typeof contract.updateNumberFormat = async (id, { prefix, sep, year, pad, reset, next }) =>
  toFormat((await http.put<FormatRow>(`/number-formats/${encodeURIComponent(id)}`, { prefix, sep, year, pad, reset, next }, match(id))).data);

export const listTaxRates: typeof contract.listTaxRates = async () => (await http.get<TaxRateVersion[]>("/tax-rates")).data;
export const addTaxRateVersion: typeof contract.addTaxRateVersion = async (input) =>
  (await http.post<TaxRateVersion>("/tax-rates", input, { idempotencyKey: newKey() })).data;
export const cancelTaxRateVersion: typeof contract.cancelTaxRateVersion = async (id) => {
  await http.delete(`/tax-rates/${encodeURIComponent(id)}`);
};

/** The slice of the store the settings and setup screens read. Parts this role can't see come back empty. */
export async function loadOrg() {
  const get = <T>(url: string, fallback: T) => allowed(http.get<T>(url).then((r) => r.data), fallback);
  const [setup, departments, formats, taxRates, users, roles, accounts, flow] = await Promise.all([
    get<(SetupState & { company: CompanyRow }) | null>("/setup", null),
    get<DepartmentRow[]>("/departments", []),
    get<FormatRow[]>("/number-formats", []),
    get<TaxRateVersion[]>("/tax-rates", []),
    allowed(listUsers(), []),
    allowed(listRoles(), []),
    get<(object & { openingBalance: string })[]>("/accounts", []),
    get<{ rules: ApprovalRule[] }>("/approval-flows/requisition", { rules: [] }),
  ]);
  return {
    company: setup
      ? toCompany(setup.company, { steps: setup.steps, completedAt: setup.completedAt ?? undefined })
      : ({ id: "", createdAt: "", name: "", tin: "", address: "", fiscalYearStart: 1, setup: { steps: {} } } as Company),
    departments: departments.map(toDepartment),
    numberFormats: formats.map(toFormat),
    taxRates,
    users,
    roles,
    accounts: accounts.map((a) => toMoney(clean<typeof a>(a), "openingBalance") as unknown as Account),
    approvalRules: flow.rules,
  };
}
