import * as demo from "../demo/setup.ts";
import * as remote from "../remote/setup.ts";
import { pick } from "./source.ts";

export type * from "../demo/setup.ts";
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
} = pick<typeof demo>(demo, remote);
