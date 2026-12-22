import type { Metadata } from "next";
import { Suspense } from "react";
import { SetPasswordForm } from "@/components/sections/auth/set-password-form";

export const metadata: Metadata = { title: "Choose a new password" };

async function Form({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SetPasswordForm mode="reset" token={token} />;
}

export default function ResetPasswordPage(props: PageProps<"/reset-password/[token]">) {
  return (
    <Suspense>
      <Form params={props.params} />
    </Suspense>
  );
}
