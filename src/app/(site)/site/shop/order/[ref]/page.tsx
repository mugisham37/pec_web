import type { Metadata } from "next";
import { OrderConfirmation } from "@/components/site/shop";

export const metadata: Metadata = { title: "Order" };

export default function Page() {
  return <OrderConfirmation />;
}
