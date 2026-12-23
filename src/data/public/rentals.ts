import type { Amounts, Got } from "../http/api-types.ts";
import { uploadFile } from "../remote/upload.ts";
import { money, publicHttp, read, send, type Page } from "./client.ts";

type WireListing = Got<"/api/public/v1/listings">["items"][number];
/** The overridden fields are `any` in the server's row type. */
export type Listing = Omit<Amounts<WireListing, "price">, "price" | "kind" | "title" | "district" | "sector" | "bedrooms" | "bathrooms" | "availableFrom" | "propertyId" | "lat" | "lng"> & {
  kind: "rent" | "sale";
  title: string;
  district: string;
  sector?: string;
  price: number;
  bedrooms?: number;
  bathrooms?: number;
  availableFrom?: string;
  propertyId: string;
};
export type Property = Omit<Got<"/api/public/v1/properties/{id}">, "units" | "lat" | "lng"> & { lat?: number; lng?: number; units: Listing[] };
export type Unit = Listing & { description?: string; photos: string[]; features: string[]; deposit?: number; furnished?: boolean; parking?: boolean; propertyName: string };
export type Slot = Got<"/api/public/v1/units/{id}/viewing-slots">[number];
export type Application = { ref: string; status: string; unitTitle: string; updatedAt: string; note?: string; paymentId?: string };

export type ListingFilters = { kind?: "rent" | "sale"; q?: string; district?: string; minPrice?: string; maxPrice?: string; bedrooms?: string; sort?: string; featured?: boolean; limit?: number; cursor?: string };

// The server row types these fields loosely; the overrides above are the contract.
const priced = (l: WireListing) => money(l, "price") as unknown as Listing;
export async function listings(f: ListingFilters): Promise<Page<Listing>> {
  const page = await read<Page<WireListing>>(publicHttp, "/listings", f);
  return { ...page, items: page.items.map(priced) };
}
export const property = async (id: string) => {
  const p = await read<Got<"/api/public/v1/properties/{id}">>(publicHttp, `/properties/${encodeURIComponent(id)}`);
  return { ...p, units: p.units.map(priced) } as Property;
};
export const unit = async (id: string) => money(await read<Got<"/api/public/v1/units/{id}">>(publicHttp, `/units/${encodeURIComponent(id)}`), "price", "deposit") as unknown as Unit;
export const slots = (unitId: string) => read<Slot[]>(publicHttp, `/units/${encodeURIComponent(unitId)}/viewing-slots`);
export const bookViewing = (unitId: string, body: Record<string, unknown>) => send(publicHttp, `/units/${encodeURIComponent(unitId)}/viewings`, body);
export const apply = (unitId: string, body: Record<string, unknown>, key: string) => send<{ ref: string; paymentId?: string }>(publicHttp, `/units/${encodeURIComponent(unitId)}/applications`, body, key);
/** Presigns and sends one applicant document; the key goes in the application. */
export const uploadDocument = (unitId: string, file: File) => uploadFile(file, `/units/${encodeURIComponent(unitId)}/uploads`, publicHttp);
export const application = (ref: string) => read<Application>(publicHttp, `/applications/${encodeURIComponent(ref)}`);
export const listProperty = (body: Record<string, unknown>) => send(publicHttp, "/leads/landlord", body);
