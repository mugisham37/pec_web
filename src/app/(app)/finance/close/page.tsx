import { redirect } from "next/navigation";
import { periodOf, today } from "@/data/clock";

export default function Page() {
  redirect(`/finance/close/${periodOf(today())}`);
}
