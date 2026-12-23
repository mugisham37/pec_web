import { Suspense } from "react";
import { CalendarPage } from "@/components/sections/shared-v2/calendar";

export default function Page() {
  return (
    <Suspense>
      <CalendarPage />
    </Suspense>
  );
}
