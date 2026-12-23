/** A later page, completed with what only the first page carries (totals, counts, KPIs). */
export function withFirstPage<T extends object>(first: T, page: T): T {
  return { ...first, ...Object.fromEntries(Object.entries(page).filter(([, v]) => v !== undefined)) } as T;
}
