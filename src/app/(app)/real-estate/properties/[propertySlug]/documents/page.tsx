import type { Metadata } from "next";
import { PropertyDocumentsTab } from "@/components/sections/real-estate/property-tabs";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return <PropertyDocumentsTab />;
}
