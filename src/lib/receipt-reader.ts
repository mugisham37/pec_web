/**
 * Reads key fields off a receipt photo. One interface so the real reader is a one-file swap.
 * shortcut: simulated reader (no OCR) — fills the fields from the request it belongs to; replace with
 * server-side OCR in pec_server (tesseract.js rejected: ~10 MB, poor on thermal paper).
 */
import { vatInside } from "./receipt.ts";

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
export interface ReceiptReader {
  read(photo: Blob, ctx: ReaderContext): Promise<ReadResult>;
}

/** Dev toggle: localStorage "pec:reader" = "unreadable" makes every read fail. */
export const READER_FLAG = "pec:reader";

const digits = (seed: string, n: number) => {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return String(Math.abs(h)).padStart(n, "0").slice(-n);
};

export const simulatedReader: ReceiptReader = {
  async read(photo, ctx) {
    await new Promise((r) => setTimeout(r, process.env.NODE_TEST_CONTEXT ? 0 : 900));
    const off =
      typeof localStorage !== "undefined" &&
      localStorage.getItem(READER_FLAG) === "unreadable";
    if (off || photo.size < 2_000) return { confidence: 0 };
    const total = ctx.lineAmount;
    return {
      vendor: ctx.payee,
      tin: ctx.payeeTin,
      ebm: `SDC-${digits(ctx.seed + "a", 4)}-${digits(ctx.seed, 6)}`,
      date: ctx.paidAt,
      total,
      vat: vatInside(total),
      confidence: ctx.payeeTin ? 0.93 : 0.7,
    };
  },
};

/** Paint a thermal-paper receipt into a JPEG (demo camera frame + thumbnails for saved receipts). Browser only. */
export function paintReceipt(lines: {
  vendor: string;
  tin?: string;
  ebm?: string;
  date: string;
  total: number;
  vat?: number;
}): Promise<Blob | null> {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 640;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f4f1ea";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#2b2622";
  g.font = "bold 30px monospace";
  g.fillText(lines.vendor.toUpperCase().slice(0, 22), 36, 80);
  g.font = "24px monospace";
  let y = 140;
  for (const t of [
    lines.tin &&
      `TIN ${lines.tin.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3")}`,
    lines.ebm && `EBM ${lines.ebm}`,
    lines.date.split("-").reverse().join("/"),
  ]) {
    if (!t) continue;
    g.fillText(t, 36, y);
    y += 44;
  }
  g.fillRect(36, y, 408, 2);
  y += 56;
  g.font = "bold 28px monospace";
  g.fillText(
    `TOTAL ${lines.total.toLocaleString("en-US").padStart(12)}`,
    36,
    y,
  );
  if (lines.vat) {
    g.font = "24px monospace";
    g.fillText(
      `VAT   ${lines.vat.toLocaleString("en-US").padStart(14)}`,
      36,
      y + 48,
    );
  }
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
}
