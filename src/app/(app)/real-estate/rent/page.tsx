import type { Metadata } from "next";
import { Suspense } from "react";
import { RentList } from "@/components/sections/real-estate/rent-list";

export const metadata: Metadata = { title: "Rent" };

/** S13 rent payments + arrears (?tab=&month=). */
export default function RentPage() {
  return (
    <Suspense>
      <RentList />
    </Suspense>
  );
}
