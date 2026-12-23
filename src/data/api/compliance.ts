import type * as contract from "../contracts/compliance.ts";
import * as remote from "../remote/compliance.ts";

export type * from "../contracts/compliance.ts";
const api: Omit<typeof contract, "contractApproved"> = remote;
export const {
  getPayAccounts,
  listContractsPage,
  fileReturnErrors,
  renewalErrors,
  contractErrors,
  listTaxReturns,
  getTaxesHub,
  getVatReturn,
  markVatReady,
  markTaxFiled,
  payTaxReturn,
  askSuppliersForEbm,
  listContracts,
  getContract,
  archiveContract,
  restoreContract,
  changeContractOwner,
  letContractEnd,
  undoLetEnd,
  startRenewal,
  createContract,
  markContractSigned,
  resendForSignature,
  duplicateContract,
  uploadContractDocument,
  listDocuments,
} = api;
export { pageTaxReturns } from "../remote/compliance.ts";
