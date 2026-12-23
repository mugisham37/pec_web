import type { Metadata } from "next";
import { Picker } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Choose tickets" };

export default function Page() {
  return <Picker />;
}
