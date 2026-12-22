export type CsvColumn<T> = { header: string; value: (row: T) => string | number | boolean | null | undefined };

/** One CSV cell: quoted when it holds a comma, quote or line break; formula-like text is neutralised. */
export function csvCell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Spreadsheet formula injection: =, +, -, @ at the start of text (not plain negative numbers).
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 CSV with a header row and CRLF line ends. */
export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const lines = [columns.map((c) => csvCell(c.header)), ...rows.map((r) => columns.map((c) => csvCell(c.value(r))))];
  return lines.map((l) => l.join(",")).join("\r\n");
}

/** "Rent roll Dec 2026" → "rent-roll-dec-2026.csv". */
export function csvFileName(title: string): string {
  return `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "export"}.csv`;
}

/** Browser download (BOM so Excel reads UTF-8 names like "Uwase Aimée"). */
export function downloadCsv(fileName: string, csv: string): void {
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * RFC 4180 parser: quoted cells (with "" escapes, commas and line breaks inside), CRLF/LF/CR,
 * a leading BOM, and `;` delimiter sniffed from the first line (French-locale Excel).
 * Cells are strings; blank trailing lines are dropped.
 */
export function parseCsv(text: string, delimiter?: "," | ";" | "\t"): string[][] {
  const s = text.replace(/^\ufeff/, "");
  const first = s.split(/\r\n|\n|\r/, 1)[0] ?? "";
  const count = (c: string) => first.replace(/"[^"]*"/g, "").split(c).length - 1;
  const d = delimiter ?? (count(";") > count(",") ? ";" : count("\t") > count(",") ? "\t" : ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === d) {
      row.push(cell);
      cell = "";
    } else if (c === "\r" || c === "\n") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((c) => c === "")) rows.pop();
  return rows;
}
