import type { Metadata } from "next";
import { WaitingRoom } from "@/components/site/tickets";

export const metadata: Metadata = { title: "Waiting room" };

export default function Page() {
  return <WaitingRoom />;
}
