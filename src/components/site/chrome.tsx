"use client";

import { MenuIcon, ShoppingBagIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/ui/identity";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useCart } from "@/lib/cart";
import { publicPath } from "@/lib/hosts";
import { LANGUAGES, setLanguage, useLanguage, useT, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Container } from "./primitives";

const NAV = [
  { href: "/rentals", label: "Rentals" },
  { href: "/tickets", label: "Tickets" },
  { href: "/shop", label: "Shop" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

function NavLinks({ className, onPick }: { className?: string; onPick?: () => void }) {
  const path = publicPath(usePathname());
  const t = useT();
  return NAV.map((n) => {
    const active = path === n.href || path.startsWith(`${n.href}/`);
    return (
      <Link key={n.href} href={n.href} onClick={onPick} aria-current={active ? "page" : undefined} className={cn("text-sm font-medium text-ink-3 hover:text-ink", active && "text-ink underline decoration-brand decoration-2 underline-offset-8", className)}>
        {t(n.label)}
      </Link>
    );
  });
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const count = useCart().reduce((n, i) => n + i.quantity, 0);
  const t = useT();
  const language = useLanguage();
  return (
    <header className="glass sticky top-0 z-40 h-16 border-b border-line">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2">
        {t("Skip to content")}
      </a>
      <Container className="flex h-full items-center gap-6">
        <Link href="/" aria-label={t("PEC home")}>
          <Logo />
        </Link>
        <nav aria-label={t("Main")} className="flex gap-6 max-md:hidden">
          <NavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <select aria-label={t("Language")} value={language} onChange={(e) => setLanguage(e.target.value as Language)} className="h-9 rounded-control bg-transparent text-sm text-ink-3">
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} aria-label={l.label}>
                {l.code.toUpperCase()}
              </option>
            ))}
          </select>
          <Button asChild variant="ghost" size="icon">
            <Link href="/shop/cart" aria-label={t("Cart, {n} items", { n: count })} className="relative">
              <ShoppingBagIcon />
              {count ? <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] text-white">{count}</span> : null}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/account">
              <UserIcon /> <span className="max-sm:sr-only">{t("My account")}</span>
            </Link>
          </Button>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label={t("Menu")}>
                <MenuIcon />
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>{t("Menu")}</SheetTitle>
              </SheetHeader>
              <nav aria-label={t("Menu")} className="flex flex-col gap-4 px-4">
                <NavLinks className="text-lg" onPick={() => setOpen(false)} />
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </Container>
    </header>
  );
}

const FOOTER = [
  { title: "Explore", links: [["/rentals", "Rentals"], ["/rentals/sale", "For sale"], ["/tickets", "Tickets"], ["/shop", "Shop"]] },
  { title: "Company", links: [["/about", "About"], ["/contact", "Contact"], ["/rentals/list-property", "List your property"]] },
  { title: "Legal", links: [["/legal/terms", "Terms"], ["/legal/privacy", "Privacy"], ["/legal/refunds", "Refunds"]] },
];

export function SiteFooter() {
  const t = useT();
  return (
    <footer className="border-t border-line bg-ink py-12 text-white">
      <Container className="grid gap-8 sm:grid-cols-4">
        <p className="text-headline">PEC</p>
        {FOOTER.map((col) => (
          <nav key={col.title} aria-label={t(col.title)} className="flex flex-col gap-2 text-sm">
            <p className="font-semibold">{t(col.title)}</p>
            {col.links.map(([href, label]) => (
              <Link key={href} href={href!} className="text-white/70 hover:text-white">
                {t(label!)}
              </Link>
            ))}
          </nav>
        ))}
      </Container>
    </footer>
  );
}
