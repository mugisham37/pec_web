import type { Metadata } from "next";
import { Caretaker } from "@/components/field/caretaker";

export const metadata: Metadata = { title: "Caretaker" };

export default function Page() {
  return <Caretaker />;
}
