import type { Metadata } from "next";
import { Search } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Places to rent" };

export default function Page() {
  return <Search kind="rent" />;
}
