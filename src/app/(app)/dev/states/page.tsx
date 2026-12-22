import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StatesGallery } from "./states-gallery";

export const metadata: Metadata = { title: "System states" };

/** Every S62 state in a realistic frame, for visual QA at 1440 / 1024 / 390. Dev only. */
export default function DevStatesPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StatesGallery />;
}
