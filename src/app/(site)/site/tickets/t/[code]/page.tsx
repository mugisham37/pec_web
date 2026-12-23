import type { Metadata } from "next";
import { TicketView } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Ticket" };

export default function Page() {
  return <TicketView />;
}
