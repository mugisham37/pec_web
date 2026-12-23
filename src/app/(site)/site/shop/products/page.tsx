import type { Metadata } from "next";
import { ShopSearch } from "@/components/site/shop";

export const metadata: Metadata = { title: "Products" };

export default function Page() {
  return <ShopSearch />;
}
