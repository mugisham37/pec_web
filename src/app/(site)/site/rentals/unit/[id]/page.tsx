import type { Metadata } from "next";
import { UnitPage } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Unit" };

export default function Page() {
  return <UnitPage />;
}
