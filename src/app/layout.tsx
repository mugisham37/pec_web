import type { Metadata, Viewport } from "next";
import { Doto, Geist, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
// Dotted pixel face for tiny eyebrow labels only (`.eyebrow`, `font-dot`).
const doto = Doto({ variable: "--font-doto", subsets: ["latin"], weight: ["600", "800"] });

export const metadata: Metadata = {
  title: { default: "PEC", template: "%s · PEC" },
  description:
    "Integrated business management for Real Estate, Events and E-commerce.",
  // Internal staff tool: never index.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#f3f2ee",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${doto.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
