import { redirect } from "next/navigation";

/** Ticket-sales import isn't a type of its own; the import hub covers customers and bank/MoMo lines. */
export default function Page() {
  redirect("/settings/import");
}
