import type { Metadata } from "next";
import { RentalsHome } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Rentals" };

export default function Page() {
  return <RentalsHome />;
}
