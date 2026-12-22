import type { Metadata } from "next";
import { PropertyMaintenanceTab } from "@/components/sections/real-estate/property-tabs";

export const metadata: Metadata = { title: "Maintenance" };

export default function Page() {
  return <PropertyMaintenanceTab />;
}
