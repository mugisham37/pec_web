import { ServerGuard } from "@/components/auth/server-guard";
import { SessionProvider } from "@/components/auth/session";
import { OrgGate } from "@/data/api/org-db";
import { FullscreenShell } from "@/components/shell/layouts";

/** S59 first-run setup: signed in, no sidebar. Each step renders its own SetupLayout. */
export default function SetupGroupLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <ServerGuard module="settings.company" />
      <SessionProvider>
        <FullscreenShell>
          <OrgGate part="org">{children}</OrgGate>
        </FullscreenShell>
      </SessionProvider>
    </>
  );
}
