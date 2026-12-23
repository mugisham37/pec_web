import type { Amounts, Got } from "../http/api-types.ts";
import { money, publicHttp, read, type Page } from "./client.ts";

export type Variant = Amounts<WireProduct["variants"][number], "price">;
type WireProduct = Got<"/api/public/v1/catalog/products/{slug}">;
export type Product = Omit<WireProduct, "variants"> & { variants: Variant[] };
type WireOrder = Got<"/api/public/v1/track/{code}">;
export type Order = Omit<Amounts<WireOrder, "total">, "lines"> & { lines: Amounts<WireOrder["lines"][number], "amount">[] };
/** What the browser keeps; names are for display only, the server prices every line. */
export type CartItem = { variantId: string; quantity: number; slug: string; name: string; label: string };
export type ProductFilters = { q?: string; category?: string; cursor?: string; limit?: number };

export const variantLabel = (options: unknown) =>
  (Array.isArray(options) ? options : Object.values((options ?? {}) as object)).map((o) => (typeof o === "object" && o ? (o as { value?: unknown }).value : o)).join(" / ") || "Standard";

const priced = (p: WireProduct): Product => ({ ...p, variants: p.variants.map((v) => money(v, "price")) });
export async function products(f: ProductFilters): Promise<Page<Product>> {
  const page = await read<Page<WireProduct>>(publicHttp, "/catalog/products", f);
  return { ...page, items: page.items.map(priced) };
}
export const product = async (slug: string) => priced(await read<WireProduct>(publicHttp, `/catalog/products/${encodeURIComponent(slug)}`));
export const categories = async () => (await read<Got<"/api/public/v1/catalog/categories">>(publicHttp, "/catalog/categories")).items;
export type Details = Got<"/api/public/v1/shop/products/{slug}">;
export const details = (slug: string) => read<Details>(publicHttp, `/shop/products/${encodeURIComponent(slug)}`);
export type Zone = Got<"/api/public/v1/shop/zones">["items"][number];
export const zones = async () => (await read<{ items: Zone[] }>(publicHttp, "/shop/zones")).items;
export const track = async (code: string) => {
  const o = await read<WireOrder>(publicHttp, `/track/${encodeURIComponent(code)}`);
  return { ...money(o, "total"), lines: o.lines.map((l) => money(l, "amount")) };
};
