/**
 * Reads the first sheet of an .xlsx file as rows of strings. `read-excel-file` is loaded only
 * when called (the import upload step), so it never lands in the main bundle. .xls is not supported.
 */
export async function readXlsx(file: File | Blob): Promise<string[][]> {
  const { readSheet } = await import("read-excel-file/browser");
  const rows = await readSheet(file);
  return rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c))));
}
