import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/session";
import { PropertyDetailShell } from "@/components/sections/real-estate/property-detail";

async function Shell({ params, children }: { params: Promise<{ propertySlug: string }>; children: React.ReactNode }) {
  const { propertySlug } = await params;
  return <PropertyDetailShell slug={propertySlug}>{children}</PropertyDetailShell>;
}

/** S11 property: header + route tabs; `?unit=` and `?newLease=1` panels work on every tab. */
export default function PropertyLayout(props: LayoutProps<"/real-estate/properties/[propertySlug]">) {
  return (
    <RequirePermission module="real-estate">
      <Suspense>
        <Shell params={props.params}>{props.children}</Shell>
      </Suspense>
    </RequirePermission>
  );
}

// AppShell reads usePathname(); param routes have no static shell to prerender.
export const instant = false;
