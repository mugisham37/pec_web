import type { Metadata } from "next";
import { Suspense } from "react";
import { SetPasswordForm } from "@/components/sections/auth/set-password-form";

export const metadata: Metadata = { title: "Join PEC" };

async function Form({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SetPasswordForm mode="invite" token={token} />;
}

export default function InvitePage(props: PageProps<"/invite/[token]">) {
  return (
    <Suspense>
      <Form params={props.params} />
    </Suspense>
  );
}
