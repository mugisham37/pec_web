import type { Metadata } from "next";
import { EventPage } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Event" };

export default function Page() {
  return <EventPage />;
}
