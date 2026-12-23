import type { Metadata } from "next";
import { PropertyPage } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Property" };

export default function Page() {
  return <PropertyPage />;
}
