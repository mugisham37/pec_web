import { money, publicHttp, read, type Page } from "./client.ts";

export type Variant = { id: string; options: unknown; price: number; inStock: boolean; lowStock?: number };
export type Product = { slug: string; name: string; category: string; image?: string | null; variants: Variant[] };
export type Order = { ref: string; status: string; total: number; lines: { name: string; quantity: number; amount: number }[]; timeline: { label: string; at?: string }[] };
/** What the browser keeps; names are for display only, the server prices every line. */
export type CartItem = { variantId: string; quantity: number; slug: string; name: string; label: string };
export type ProductFilters = { q?: string; category?: string; cursor?: string; limit?: number };

export const variantLabel = (options: unknown) =>
  (Array.isArray(options) ? options : Object.values((options ?? {}) as object)).map((o) => (typeof o === "object" && o ? (o as { value?: unknown }).value : o)).join(" / ") || "Standard";

const priced = (p: Product): Product => ({ ...p, variants: p.variants.map((v) => money(v, "price")) });
export async function products(f: ProductFilters): Promise<Page<Product>> {
  const page = await read<Page<Product>>(publicHttp, "/catalog/products", f);
  return { ...page, items: page.items.map(priced) };
}
export const product = async (slug: string) => priced(await read<Product>(publicHttp, `/catalog/products/${encodeURIComponent(slug)}`));
export const categories = async () => (await read<{ items: { category: string; products: number }[] }>(publicHttp, "/catalog/categories")).items;
export type Details = {
  description: string;
  brand: string | null;
  unit: string;
  packSize: number;
  specs: { name: string; value: string }[];
  images: string[];
  rating: number | null;
  reviews: { name: string; rating: number; body: string; at: string }[];
};
export const details = (slug: string) => read<Details>(publicHttp, `/shop/products/${encodeURIComponent(slug)}`);
export type Zone = { id: string; name: string; fee: string; slots: string[] };
export const zones = async () => (await read<{ items: Zone[] }>(publicHttp, "/shop/zones")).items;
export const track = async (code: string) => {
  const o = await read<Order>(publicHttp, `/track/${encodeURIComponent(code)}`);
  return { ...money(o, "total"), lines: o.lines.map((l) => money(l, "amount")) };
};
