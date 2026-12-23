/** What the server reads off a receipt photo. */
export type ReadResult = {
  vendor?: string;
  tin?: string;
  ebm?: string;
  date?: string;
  total?: number;
  vat?: number;
  /** 0–1; 0 = nothing read. */
  confidence: number;
};
export type ReaderContext = {
  payee: string;
  payeeTin?: string;
  lineAmount: number;
  paidAt: string;
  seed: string;
};
