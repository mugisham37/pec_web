/** Reporting period picked in a PeriodBar. `anchor` is a month ("2026-12"); custom uses from/to dates. */
export type Grain = "month" | "quarter" | "year" | "custom";
export type PeriodValue = { grain: Grain; anchor: string; from?: string; to?: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const split = (anchor: string) => {
  const [y, m] = anchor.split("-").map(Number);
  return { y: y!, m: m! };
};
const month = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** First and last calendar date the period covers. */
export function periodRange(p: PeriodValue): { from: string; to: string } {
  if (p.grain === "custom" && p.from && p.to) return { from: p.from, to: p.to };
  const { y, m } = split(p.anchor);
  const [m1, m2] = p.grain === "year" ? [1, 12] : p.grain === "quarter" ? [m - ((m - 1) % 3), m - ((m - 1) % 3) + 2] : [m, m];
  return { from: `${month(y, m1)}-01`, to: `${month(y, m2)}-${String(lastDay(y, m2)).padStart(2, "0")}` };
}

/** Moves the anchor by n months / quarters / years. Custom ranges don't step. */
export function shiftPeriod(p: PeriodValue, n: number): PeriodValue {
  if (p.grain === "custom") return p;
  const { y, m } = split(p.anchor);
  const months = n * (p.grain === "year" ? 12 : p.grain === "quarter" ? 3 : 1);
  const t = y * 12 + (m - 1) + months;
  return { ...p, anchor: month(Math.floor(t / 12), (t % 12) + 1) };
}

/** "Dec 2026" · "Q4 2026" · "2026" · "1 Dec – 21 Dec 2026". */
export function periodLabel(p: PeriodValue): string {
  const { y, m } = split(p.anchor);
  if (p.grain === "month") return `${MONTHS[m - 1]} ${y}`;
  if (p.grain === "quarter") return `Q${Math.ceil(m / 3)} ${y}`;
  if (p.grain === "year") return String(y);
  const { from, to } = periodRange(p);
  const f = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
  return `${f(from)} – ${f(to)} ${to.slice(0, 4)}`;
}
