const TZ = "Africa/Kigali";
const intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 1850000 → "1,850,000". Money is whole RWF everywhere in PEC. */
export function formatRWF(amount: number, withUnit = false): string {
  // The server leaves cost figures out for roles that may not see them.
  if (!Number.isFinite(amount)) return "–";
  const s = intFmt.format(Math.round(amount));
  return withUnit ? `${s} RWF` : s;
}

/** Signed money: +850,000 / −352,000 (true minus sign). */
export function formatSignedRWF(amount: number): string {
  const s = intFmt.format(Math.abs(Math.round(amount)));
  return amount > 0 ? `+${s}` : amount < 0 ? `−${s}` : s;
}

/** Compact for chart axes and bars: 38.6M, 6.24M, 850K. */
export function formatCompactRWF(amount: number): string {
  if (!Number.isFinite(amount)) return "–";
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000)}M`;
  if (abs >= 1_000) return `${sign}${trim(abs / 1_000)}K`;
  return `${sign}${abs}`;
}

const trim = (n: number) => String(Math.round(n * 100) / 100);

/** 0.372 → "37%"; digits for 12.3%. */
export function formatPercent(ratio: number, digits = 0): string {
  return `${(ratio * 100).toFixed(digits)}%`;
}

/** Delta with sign: 0.12 → "+12%", −0.04 → "−4%". */
export function formatDelta(ratio: number, digits = 0): string {
  const s = Math.abs(ratio * 100).toFixed(digits);
  // Round first: -0.2% at 0 digits is "0%", not "−0%".
  if (Number(s) === 0) return `${s}%`;
  return ratio > 0 ? `+${s}%` : ratio < 0 ? `−${s}%` : `${s}%`;
}

type DateStyle = "short" | "medium" | "long" | "time" | "datetime";
const dateFmts: Record<DateStyle, Intl.DateTimeFormat> = {
  short: new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: TZ,
  }), // 21 Dec
  medium: new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TZ,
  }), // 21 Dec 2026
  long: new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TZ,
  }),
  time: new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }),
  datetime: new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }),
};

/** All dates render in Kigali time, whatever the browser's zone. */
export function formatDate(
  date: Date | string | number,
  style: DateStyle = "short",
): string {
  return dateFmts[style].format(new Date(date));
}

/** "now", "10 min", "3 h", "2 d", then a short date. */
export function formatRelative(
  date: Date | string | number,
  now: Date = new Date(),
): string {
  const diff = (now.getTime() - new Date(date).getTime()) / 1000;
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d`;
  return formatDate(date, "short");
}

/** Whole days from `from` to `to` (calendar days, Kigali has no DST). */
export function daysBetween(from: Date | string, to: Date | string): number {
  const a = new Date(from);
  const b = new Date(to);
  const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

/** 184320 → "180 KB"; 1258291 → "1.2 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

/** "Diane Kayitesi" → "DK". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
