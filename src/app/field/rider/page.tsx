import type { Metadata } from "next";
import { RiderScreen } from "@/components/field/retail";

export const metadata: Metadata = { title: "My run" };

export default function Page() {
  return <RiderScreen />;
}
