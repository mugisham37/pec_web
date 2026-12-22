import { SessionProvider } from "@/components/auth/session";

export default function PrintRootLayout({ children }: LayoutProps<"/print">) {
  return <SessionProvider>{children}</SessionProvider>;
}
