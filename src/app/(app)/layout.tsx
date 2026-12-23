import { ServerGuard } from "@/components/auth/server-guard";
import { SessionProvider } from "@/components/auth/session";
import { AppShell } from "@/components/shell/layouts";

/** Signed-in area. The user comes from the session (demo store), never from props. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <ServerGuard />
      <SessionProvider>
        <AppShell>{children}</AppShell>
      </SessionProvider>
    </>
  );
}
