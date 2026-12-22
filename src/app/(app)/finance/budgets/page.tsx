import { redirect } from "next/navigation";
import { today } from "@/data/clock";

export default function Page() {
  redirect(`/finance/budgets/${today().slice(0, 4)}`);
}
