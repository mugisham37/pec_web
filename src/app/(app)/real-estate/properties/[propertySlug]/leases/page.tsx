import type { Metadata } from "next";
import { PropertyLeasesTab } from "@/components/sections/real-estate/property-tabs";

export const metadata: Metadata = { title: "Leases" };

export default function Page() {
  return <PropertyLeasesTab />;
}
