import { COMPANY, publicHttp, read, send } from "./client.ts";
import { listings, type Listing } from "./rentals.ts";
import { events, type EventCard } from "./events.ts";
import { products, type Product } from "./shop.ts";

export type Featured = { listings: Listing[]; events: EventCard[]; products: Product[] };
/** Home page: the first few of each business, from the same list endpoints. */
export async function featured(): Promise<Featured> {
  const [l, e, p] = await Promise.allSettled([listings({ limit: 3 }), events(), products({ limit: 4 })]);
  // One business being down must not blank the home page; all three down is an error.
  if (l.status === "rejected" && e.status === "rejected" && p.status === "rejected") throw e.reason;
  return {
    listings: l.status === "fulfilled" ? l.value.items : [],
    events: e.status === "fulfilled" ? e.value.slice(0, 3) : [],
    products: p.status === "fulfilled" ? p.value.items : [],
  };
}

/** shortcut: the server wants the company slug in the body; "pec" until NEXT_PUBLIC_COMPANY_SLUG is set. */
export const contact = (body: { name: string; phone?: string; email?: string; subject: string; body: string }) =>
  send<{ ref: string }>(publicHttp, "/contact", { ...body, company: COMPANY ?? "pec" });

/** Hand-written: the server has no legal route yet. */
export type LegalDoc = { title: string; updatedAt: string; sections: { heading: string; body: string }[] };
export const legal = (slug: string) => read<LegalDoc>(publicHttp, `/legal/${encodeURIComponent(slug)}`);
