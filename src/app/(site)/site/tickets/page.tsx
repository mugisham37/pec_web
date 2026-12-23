import type { Metadata } from "next";
import { TicketsHome } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Tickets" };

export default function Page() {
  return <TicketsHome />;
}
