import type { Metadata } from "next";
import { ShopCheckout } from "@/components/site/shop";

export const metadata: Metadata = { title: "Checkout" };

export default function Page() {
  return <ShopCheckout />;
}
