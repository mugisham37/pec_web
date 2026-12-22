import { SessionProvider } from "@/components/auth/session";
import { FullscreenShell } from "@/components/shell/layouts";

/** S59 first-run setup: signed in, no sidebar. Each step renders its own SetupLayout. */
export default function SetupGroupLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider>
      <FullscreenShell>{children}</FullscreenShell>
    </SessionProvider>
  );
}
