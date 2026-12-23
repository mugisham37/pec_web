import type { Metadata } from "next";
import { OrderTracking } from "@/components/site/shop";

export const metadata: Metadata = { title: "Track order" };

export default function Page() {
  return <OrderTracking />;
}
