import * as demo from "../demo/compliance.ts";
import * as remote from "../remote/compliance.ts";
import { pick } from "./source.ts";

export type * from "../demo/compliance.ts";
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
} = pick<Omit<typeof demo, "contractApproved">>(demo, remote);
