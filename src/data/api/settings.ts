import type * as contract from "../contracts/settings.ts";
import * as remote from "../remote/settings.ts";

export type * from "../contracts/settings.ts";
const api: typeof contract = remote;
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
} = api;
