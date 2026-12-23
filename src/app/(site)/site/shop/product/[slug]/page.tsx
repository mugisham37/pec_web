import type { Metadata } from "next";
import { ProductPage } from "@/components/site/shop";

export const metadata: Metadata = { title: "Product" };

export default function Page() {
  return <ProductPage />;
}
