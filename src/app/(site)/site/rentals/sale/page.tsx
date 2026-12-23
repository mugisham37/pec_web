import type { Metadata } from "next";
import { Search } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Property for sale" };

export default function Page() {
  return <Search kind="sale" />;
}
