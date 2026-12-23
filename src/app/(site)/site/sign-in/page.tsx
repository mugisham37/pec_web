import type { Metadata } from "next";
import { PhoneSignIn } from "@/components/site/access";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return <PhoneSignIn />;
}
