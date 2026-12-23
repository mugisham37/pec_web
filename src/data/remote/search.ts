/** `GET /search` mapped to the palette's documents. The server has already filtered by permission and ranked. */
import type { SearchHit, SearchKind } from "../selectors/search.ts";
import type { Module } from "../../domain/permissions.ts";
import { http } from "../http/client.ts";

type Hit = { entityType: string; entityId: string; title: string; href: string; module: Module };

const KIND: Record<string, SearchKind> = {
  requisition: "requisition",
  bill: "bill",
  invoice: "invoice",
  supplier: "supplier",
  tenant: "tenant",
  property: "property",
  event: "event",
  order: "order",
  "purchase-order": "order",
  return: "order",
  product: "product",
  contract: "contract",
  document: "document",
  customer: "person",
};

export async function searchServer(q: string): Promise<SearchHit[]> {
  const { data } = await http.get<{ items: Hit[] }>("/search", { params: { q: q.slice(0, 80), limit: 50 } });
  return data.items.map((h, i) => ({
    id: h.entityId,
    kind: KIND[h.entityType] ?? "document",
    module: h.module,
    title: h.title,
    href: h.href,
    subtitle: h.entityType.replace(/-/g, " "),
    keywords: [],
    checked: true,
    // Keeps the server's order when merged with locally scored pages and actions.
    score: 60 - i,
  }));
}
