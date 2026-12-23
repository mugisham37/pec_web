/** Server implementation of `data/contracts/setup.ts`. See docs/integration-B0.md. */
import type { Account } from "../../domain/index.ts";
import type { SetupState, SetupStepId } from "../../domain/settings.ts";
import type * as contract from "../contracts/setup.ts";
import { http, newKey, toMoney } from "../http/client.ts";
import { clean } from "./pages.ts";
import { ifMatch } from "../http/versions.ts";
import { logoKey, match, toCompany } from "./settings.ts";

// Pure helpers.
export { taxSetupErrors, accountErrors, approvalPresetRules, APPROVAL_PRESET_LIMIT } from "../rules/setup.ts";

type CompanyRow = Parameters<typeof toCompany>[0];
type View = SetupState & { next: SetupStepId | null; needsSetup: boolean };

export const getSetup: typeof contract.getSetup = async () => {
  const { data } = await http.get<View & { company: CompanyRow }>("/setup");
  return {
    company: toCompany(data.company, { steps: data.steps, completedAt: data.completedAt ?? undefined }),
    needsSetup: data.needsSetup,
    next: data.next ?? undefined,
  };
};

export const updateCompany: typeof contract.updateCompany = async (input) => {
  const { logo, ...rest } = input;
  const body = Object.fromEntries(Object.entries(rest).filter(([k, v]) => v !== undefined && !((k === "vatSince" || k === "booksStart") && !v)));
  const logoUploadKey = "logo" in input ? await logoKey(logo) : undefined;
  return toCompany((await http.put<CompanyRow>("/setup/company", { ...body, logoUploadKey }, match("company"))).data);
};

export const setSetupStep: typeof contract.setSetupStep = async (id, state) => (await http.put<View>(`/setup/steps/${id}`, { state })).data.next ?? undefined;
export const completeSetup: typeof contract.completeSetup = async () => {
  await http.post("/setup/complete");
};
export const resetSetup: typeof contract.resetSetup = async () => {
  await http.post("/dev/setup/reset");
};
export const saveTaxSetup: typeof contract.saveTaxSetup = async (input) => toCompany((await http.put<CompanyRow>("/setup/taxes", input, match("company"))).data);
/** Api mode only: the server publishes the preset rules itself. */
export const applyApprovalPreset = async (preset: contract.ApprovalPreset) => {
  await http.post("/setup/approval-preset", { preset });
};

const ACCOUNTS = "/setup/money/accounts";
type AccountRow = object & { openingBalance: string };
const toAccount = (a: AccountRow) => toMoney(clean<AccountRow>(a), "openingBalance") as unknown as Account;

export const saveAccount: typeof contract.saveAccount = async ({ openingBalance, ...input }, id) => {
  const body = { ...input, openingBalance: String(openingBalance) };
  const config = { idempotencyKey: newKey() };
  const res = id ? http.put<AccountRow>(`${ACCOUNTS}/${id}`, body, { ...config, ...ifMatch(id) }) : http.post<AccountRow>(ACCOUNTS, body, config);
  return toAccount((await res).data);
};
export const removeAccount: typeof contract.removeAccount = async (id) => toAccount((await http.delete<AccountRow>(`${ACCOUNTS}/${id}`)).data);
export const restoreAccount: typeof contract.restoreAccount = async (account) => {
  await http.post(`${ACCOUNTS}/${account.id}/restore`);
};
