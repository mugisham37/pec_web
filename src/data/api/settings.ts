import * as demo from "../demo/settings.ts";
import * as remote from "../remote/settings.ts";
import { pick } from "./source.ts";

export type * from "../demo/settings.ts";
export const {
  companyErrors,
  departmentUsage,
  numberingState,
  numberFormatErrors,
  bandsError,
  NUMBERED,
  getCompany,
  saveCompanyProfile,
  verifyTin,
  saveDepartment,
  setDepartmentArchived,
  updateNumberFormat,
  listTaxRates,
  addTaxRateVersion,
  cancelTaxRateVersion,
} = pick<typeof demo>(demo, remote);
