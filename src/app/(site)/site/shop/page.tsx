import type { Metadata } from "next";
import { ShopHome } from "@/components/site/shop";

export const metadata: Metadata = { title: "Shop" };

export default function Page() {
  return <ShopHome />;
}
