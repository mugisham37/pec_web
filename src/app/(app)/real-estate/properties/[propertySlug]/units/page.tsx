import type { Metadata } from "next";
import { PropertyUnitsTab } from "@/components/sections/real-estate/property-tabs";

export const metadata: Metadata = { title: "Units" };

export default function Page() {
  return <PropertyUnitsTab />;
}
