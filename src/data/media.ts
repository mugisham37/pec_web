/**
 * Local stock photos (public/stock, credits in public/stock/CREDITS.md) and the deterministic
 * mapping from records to photos. Every slot renders through StockImage, which falls back to
 * the PixelMark pattern if a file is missing.
 */
const files = (category: string, n: number) => Array.from({ length: n }, (_, i) => `/stock/${category}/${category}-${String(i + 1).padStart(2, "0")}.jpg`);

export const STOCK = {
  properties: files("properties", 14),
  repairs: files("repairs", 4),
  events: files("events", 8),
  products: files("products", 12),
  receipts: files("receipts", 4),
  auth: files("auth", 1),
} as const;
export type StockCategory = keyof typeof STOCK;

/** FNV-1a: same id → same photo on every render, server and client. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Photo for a record ("properties", property.id). */
export function imageFor(category: StockCategory, id: string): string | undefined {
  const list = STOCK[category];
  return list.length ? list[hash(id) % list.length] : undefined;
}

/** Several distinct photos for a gallery, starting at the record's own photo. */
export function galleryFor(category: StockCategory, id: string, n: number): string[] {
  const list = STOCK[category];
  const start = hash(id) % Math.max(1, list.length);
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(start + i) % list.length]!);
}
