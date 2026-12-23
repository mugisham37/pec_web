import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { today } from "@/data/clock";

export default function Page() {
  return (
    <Suspense>
      <Go />
    </Suspense>
  );
}

// The current period is only known per request.
async function Go(): Promise<never> {
  await connection();
  redirect(`/finance/budgets/${today().slice(0, 4)}`);
}
