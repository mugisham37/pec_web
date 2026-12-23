import type { Metadata } from "next";
import { TillScreen } from "@/components/field/retail";

export const metadata: Metadata = { title: "Till" };

export default function Page() {
  return <TillScreen />;
}
