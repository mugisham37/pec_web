import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Q0MobileShowcase } from "./q0-mobile-showcase";
import { Q0RecordsShowcase } from "./q0-records-showcase";
import { Q0SettingsShowcase } from "./q0-settings-showcase";
import { Showcase } from "./showcase";

export const metadata: Metadata = { title: "UI kit" };

/** Every building block on one page. Dev only. */
export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <Showcase />
      <Q0SettingsShowcase />
      <Q0RecordsShowcase />
      <Q0MobileShowcase />
    </>
  );
}
