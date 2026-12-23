import type { Metadata } from "next";
import { Legal } from "@/components/site/company";

export const metadata: Metadata = { title: "Legal" };

export default function Page() {
  return <Legal />;
}
