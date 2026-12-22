import { SessionProvider } from "@/components/auth/session";
import { FullscreenShell } from "@/components/shell/layouts";

/** Signed-in screens without the app shell (door scanner). */
export default function FullscreenLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider>
      <FullscreenShell>{children}</FullscreenShell>
    </SessionProvider>
  );
}
