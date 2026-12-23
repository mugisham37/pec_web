import type { Metadata } from "next";
import { Checkout } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Checkout" };

export default function Page() {
  return <Checkout />;
}
