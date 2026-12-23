import * as demo from "../demo/imports.ts";
import * as remote from "../remote/imports.ts";
import { pick } from "./source.ts";

export type * from "../demo/imports.ts";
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
} = pick<typeof demo>(demo, remote);
