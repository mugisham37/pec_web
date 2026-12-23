import type { Metadata } from "next";
import { Cart } from "@/components/site/shop";

export const metadata: Metadata = { title: "Cart" };

export default function Page() {
  return <Cart />;
}
