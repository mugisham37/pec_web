import type { Metadata } from "next";
import Link from "next/link";
import { NoAccess } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "No access" };

/** Where the server guard sends a signed-in user whose role can't open a module. */
export default function ForbiddenPage() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6">
      <NoAccess size="page" />
      <Button asChild variant="outline">
        <Link href="/">Back to my work</Link>
      </Button>
    </main>
  );
}
