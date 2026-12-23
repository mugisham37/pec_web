import { RequirePermission, SessionProvider } from "@/components/auth/session";
import { Door } from "@/components/field/door";
import { FullscreenShell } from "@/components/shell/layouts";

export default function Page() {
  return (
    <SessionProvider>
      <FullscreenShell>
        <RequirePermission module="events" action="check-in">
          <Door />
        </RequirePermission>
      </FullscreenShell>
    </SessionProvider>
  );
}
