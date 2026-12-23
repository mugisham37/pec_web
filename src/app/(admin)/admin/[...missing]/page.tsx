import { notFound } from "next/navigation";
import { Suspense } from "react";

async function Missing({ params }: { params: Promise<{ missing: string[] }> }): Promise<null> {
  await params;
  return notFound();
}

export default function Page({ params }: { params: Promise<{ missing: string[] }> }) {
  return (
    <Suspense>
      <Missing params={params} />
    </Suspense>
  );
}

export const instant = false;
