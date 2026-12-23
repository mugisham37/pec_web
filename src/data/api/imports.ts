import type * as contract from "../contracts/imports.ts";
import * as remote from "../remote/imports.ts";

export type * from "../contracts/imports.ts";
const api: typeof contract = remote;
export const {
  listImportJobsPage,
  getImportDetail,
  getImportContext,
  listImportJobs,
  recordImportJob,
  importOpeningBalances,
  importTransactions,
  undoImport,
  runImport,
  getImportJob,
  undoPreview,
} = api;
