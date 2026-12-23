import type { Metadata } from "next";
import { StockScreen } from "@/components/field/retail";

export const metadata: Metadata = { title: "Stock" };

export default function Page() {
  return <StockScreen />;
}
