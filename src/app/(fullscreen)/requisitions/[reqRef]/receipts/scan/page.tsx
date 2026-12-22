import type { Metadata } from "next";
import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { ReceiptCaptureScreen } from "@/components/sections/operations/receipt-capture";

export const metadata: Metadata = { title: "Scan receipt" };

async function Body({ params }: { params: Promise<{ reqRef: string }> }) {
  const { reqRef } = await params;
  return <ReceiptCaptureScreen reqRef={decodeURIComponent(reqRef)} />;
}

/** S64 full-screen receipt camera: ?line= picks the line, ?demo=1 paints a receipt (no camera). */
export default function Page(props: PageProps<"/requisitions/[reqRef]/receipts/scan">) {
  return (
    <RequirePermission module="requisitions">
      <Suspense>
        <Body params={props.params} />
      </Suspense>
    </RequirePermission>
  );
}

export const instant = false;
