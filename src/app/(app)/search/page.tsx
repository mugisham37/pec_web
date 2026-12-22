import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchResultsPage } from "@/components/sections/shared/search-results-page";

export const metadata: Metadata = { title: "Search" };

/** S65 `/search?q=&scope=`: "Show all results" and the phone search. Results are permission-filtered. */
export default function Page() {
  return (
    <Suspense>
      <SearchResultsPage />
    </Suspense>
  );
}
