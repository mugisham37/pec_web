import type { Metadata } from "next";
import { Respond } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Reply" };

export default function Page() {
  return <Respond />;
}
