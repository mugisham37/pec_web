import { ServerGuard } from "@/components/auth/server-guard";
import { SessionProvider } from "@/components/auth/session";

export default function PrintRootLayout({ children }: LayoutProps<"/print">) {
  return (
    <>
      <ServerGuard />
      <SessionProvider>{children}</SessionProvider>
    </>
  );
}
