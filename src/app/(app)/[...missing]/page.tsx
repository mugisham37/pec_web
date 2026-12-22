import { notFound } from "next/navigation";
import { Suspense } from "react";

async function Missing({ params }: { params: Promise<{ missing: string[] }> }): Promise<null> {
  await params;
  return notFound();
}

/** Unknown URLs under the signed-in area 404 inside the shell (not the bare root not-found). */
export default function Page(props: PageProps<"/[...missing]">) {
  return (
    <Suspense>
      <Missing params={props.params} />
    </Suspense>
  );
}

export const instant = false;
