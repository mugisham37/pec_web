import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/session";
import { NewOrderStart } from "@/components/sections/ecommerce/new-order";

export const metadata: Metadata = { title: "New order" };

/** S28: creates a draft and redirects to /ecommerce/orders/[ref]/edit. */
export default function Page() {
  return (
    <RequirePermission module="ecommerce" action="create">
      <NewOrderStart />
    </RequirePermission>
  );
}
