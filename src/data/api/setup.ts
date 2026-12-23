import type * as contract from "../contracts/setup.ts";
import * as remote from "../remote/setup.ts";

export type * from "../contracts/setup.ts";
const api: typeof contract = remote;
export const {
  taxSetupErrors,
  accountErrors,
  approvalPresetRules,
  APPROVAL_PRESET_LIMIT,
  getSetup,
  updateCompany,
  setSetupStep,
  completeSetup,
  resetSetup,
  saveTaxSetup,
  saveAccount,
  removeAccount,
  restoreAccount,
} = api;
