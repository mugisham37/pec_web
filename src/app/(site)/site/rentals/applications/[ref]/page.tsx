import type { Metadata } from "next";
import { ApplicationStatus } from "@/components/site/rentals";

export const metadata: Metadata = { title: "Application" };

export default function Page() {
  return <ApplicationStatus />;
}
