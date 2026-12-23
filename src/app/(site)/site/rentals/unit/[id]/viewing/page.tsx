import type { Metadata } from "next";
import { BookViewing } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Book a viewing" };

export default function Page() {
  return <BookViewing />;
}
