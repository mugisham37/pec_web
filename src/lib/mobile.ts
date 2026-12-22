/** Pure helpers behind the phone kit (SwipeAction, ApprovalCard, CoverageCard, ReadFieldRow, ErrorState). */

export type SwipeOutcome = "none" | "right" | "left";

/** Where a released swipe lands: past `threshold` × width (or a fast flick) commits that side. */
export function swipeOutcome(offset: number, width: number, velocity = 0, threshold = 0.4): SwipeOutcome {
  if (width <= 0) return "none";
  const far = Math.abs(offset) >= width * threshold;
  const flick = Math.abs(velocity) > 800 && Math.abs(offset) > width * 0.15;
  if (!far && !flick) return "none";
  return offset > 0 ? "right" : "left";
}

/** "Waiting 18 days" · "Waiting since today" · "Waiting 1 day". */
export function waitingLabel(days: number): string {
  if (days <= 0) return "Waiting since today";
  return `Waiting ${days} day${days === 1 ? "" : "s"}`;
}

/** Tone for how long an approval has waited: >7 days danger, >2 warning. */
export function waitingTone(days: number): "danger" | "warning" | "neutral" {
  return days > 7 ? "danger" : days > 2 ? "warning" : "neutral";
}

export type Coverage = { remaining: number; over: number; ratio: number; canSend: boolean };

/** Receipts coverage: remaining = paid − covered − returned (never < 0); over-covered shown separately. */
export function coverage(paid: number, covered: number, returned = 0): Coverage {
  const left = paid - covered - returned;
  return {
    remaining: Math.max(0, left),
    over: Math.max(0, -left),
    ratio: paid > 0 ? Math.min(1, (covered + returned) / paid) : 1,
    canSend: left <= 0,
  };
}

/** OCR confidence → how the read value is presented. */
export function confidenceLevel(c: number | undefined): "high" | "low" | "none" {
  if (c === undefined || c <= 0) return "none";
  return c >= 0.8 ? "high" : "low";
}

/** Short, stable error id: the digest when there is one, else an 8-char hash. */
export function errorId(seed: string, digest?: string): string {
  if (digest) return digest.slice(0, 12).toUpperCase();
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).toUpperCase().padStart(8, "0");
}
