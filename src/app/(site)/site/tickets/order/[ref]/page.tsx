import type { Metadata } from "next";
import { TicketConfirmation } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Your order" };

export default function Page() {
  return <TicketConfirmation />;
}
