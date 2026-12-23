/** Real-estate public routes are not on the server yet (plan §6.1); shapes are this file's types. */
import { uploadFile } from "../remote/upload.ts";
import { money, publicHttp, read, send, type Page } from "./client.ts";

export type Listing = {
  id: string;
  kind: "rent" | "sale";
  title: string;
  district: string;
  sector?: string;
  price: number;
  bedrooms?: number;
  bathrooms?: number;
  areaSqm?: number;
  photo?: string;
  unitId?: string;
  propertyId: string;
  availableFrom?: string;
};
export type Property = { id: string; name: string; district: string; sector?: string; description?: string; photos: string[]; amenities: string[]; lat?: number; lng?: number; units: Listing[] };
export type Unit = Listing & { description?: string; photos: string[]; features: string[]; deposit?: number; furnished?: boolean; parking?: boolean; propertyName: string };
export type Slot = { id: string; startsAt: string; agent?: string };
export type Application = { ref: string; status: string; unitTitle: string; updatedAt: string; note?: string; paymentId?: string };

export type ListingFilters = { kind?: "rent" | "sale"; q?: string; district?: string; minPrice?: string; maxPrice?: string; bedrooms?: string; sort?: string; featured?: boolean; limit?: number; cursor?: string };

const priced = (l: Listing) => money(l, "price");
export async function listings(f: ListingFilters): Promise<Page<Listing>> {
  const page = await read<Page<Listing>>(publicHttp, "/listings", f);
  return { ...page, items: page.items.map(priced) };
}
export const property = async (id: string) => {
  const p = await read<Property>(publicHttp, `/properties/${encodeURIComponent(id)}`);
  return { ...p, units: p.units.map(priced) };
};
export const unit = async (id: string) => money(await read<Unit>(publicHttp, `/units/${encodeURIComponent(id)}`), "price", "deposit");
export const slots = (unitId: string) => read<Slot[]>(publicHttp, `/units/${encodeURIComponent(unitId)}/viewing-slots`);
export const bookViewing = (unitId: string, body: Record<string, unknown>) => send(publicHttp, `/units/${encodeURIComponent(unitId)}/viewings`, body);
export const apply = (unitId: string, body: Record<string, unknown>, key: string) => send<{ ref: string; paymentId?: string }>(publicHttp, `/units/${encodeURIComponent(unitId)}/applications`, body, key);
/** Presigns and sends one applicant document; the key goes in the application. */
export const uploadDocument = (unitId: string, file: File) => uploadFile(file, `/units/${encodeURIComponent(unitId)}/uploads`, publicHttp);
export const application = (ref: string) => read<Application>(publicHttp, `/applications/${encodeURIComponent(ref)}`);
export const listProperty = (body: Record<string, unknown>) => send(publicHttp, "/leads/landlord", body);
