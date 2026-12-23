import type { Metadata } from "next";
import { Apply } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Apply" };

export default function Page() {
  return <Apply />;
}
