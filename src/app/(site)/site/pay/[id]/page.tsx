import type { Metadata } from "next";
import { PaymentStatus } from "@/components/site/access";

export const metadata: Metadata = { title: "Payment" };

export default function Page() {
  return <PaymentStatus />;
}
