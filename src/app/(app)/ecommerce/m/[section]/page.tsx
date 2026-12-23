import type { Metadata } from "next";
import { Suspense } from "react";
import { SCREENS } from "@/components/shop-console/config";
import { RequirePermission } from "@/components/auth/session";
import { ShopScreen } from "@/components/shop-console/screen";

export const metadata: Metadata = { title: "Shop" };

export function generateStaticParams() {
  return Object.keys(SCREENS).map((section) => ({ section }));
}

export default function Page() {
  return (
    <RequirePermission module="ecommerce">
      <Suspense>
        <ShopScreen />
      </Suspense>
    </RequirePermission>
  );
}
