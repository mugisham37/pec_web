import { SessionProvider } from "@/components/auth/session";
import { AppShell } from "@/components/shell/layouts";

/** Signed-in area. The user comes from the session (demo store), never from props. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
