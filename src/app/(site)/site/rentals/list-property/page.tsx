import type { Metadata } from "next";
import { ListProperty } from "@/components/site/rentals";

export const metadata: Metadata = { title: "List your property" };

export default function Page() {
  return <ListProperty />;
}
