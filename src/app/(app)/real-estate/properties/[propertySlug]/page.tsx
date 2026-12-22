import type { Metadata } from "next";
import { PropertyOverviewTab } from "@/components/sections/real-estate/property-tabs";

export const metadata: Metadata = { title: "Property" };

export default function Page() {
  return <PropertyOverviewTab />;
}
