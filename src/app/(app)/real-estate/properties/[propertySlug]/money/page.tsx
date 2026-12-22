import type { Metadata } from "next";
import { PropertyMoneyTab } from "@/components/sections/real-estate/property-tabs";

export const metadata: Metadata = { title: "Money" };

export default function Page() {
  return <PropertyMoneyTab />;
}
