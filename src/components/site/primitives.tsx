"use client";

import { SlidersHorizontalIcon, SearchIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState as BaseEmptyState } from "@/components/blocks/states";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { StockImage } from "@/components/ui/stock-image";
import type { EventCard as EventData } from "@/data/public/events";
import type { Listing } from "@/data/public/rentals";
import type { Product } from "@/data/public/shop";
import { formatDate, formatRWF } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Public screens pass English; the title and description are translated here. */
export function EmptyState({ title, description, ...p }: ComponentProps<typeof BaseEmptyState>) {
  const t = useT();
  const tr = (node: React.ReactNode) => (typeof node === "string" ? t(node) : node);
  return <BaseEmptyState {...p} title={tr(title)} description={tr(description)} />;
}

export type Accent = "rentals" | "tickets" | "shop";
export const accentText: Record<Accent, string> = { rentals: "text-rentals", tickets: "text-tickets", shop: "text-shop" };
export const accentTint: Record<Accent, string> = { rentals: "bg-rentals-tint", tickets: "bg-tickets-tint", shop: "bg-shop-tint" };

export const Container = ({ className, ...p }: React.ComponentProps<"div">) => <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)} {...p} />;

export function Section({ eyebrow, title, action, className, children, id }: { eyebrow?: string; title?: string; action?: React.ReactNode; className?: string; children: React.ReactNode; id?: string }) {
  const t = useT();
  return (
    <section id={id} className={cn("py-14 md:py-20", className)}>
      <Container>
        {title ? (
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              {eyebrow ? <p className="eyebrow mb-2">{t(eyebrow)}</p> : null}
              <h2 className="text-headline">{t(title)}</h2>
            </div>
            {action}
          </div>
        ) : null}
        {children}
      </Container>
    </section>
  );
}

export function Hero({ eyebrow, title, lead, accent, children }: { eyebrow: string; title: string; lead?: string; accent?: Accent; children?: React.ReactNode }) {
  const t = useT();
  return (
    <section className={cn("border-b border-line py-16 md:py-28", accent && accentTint[accent])}>
      <Container>
        <p className={cn("eyebrow mb-4", accent && accentText[accent])}>{t(eyebrow)}</p>
        <h1 className="text-display max-w-4xl text-balance">{t(title)}</h1>
        {lead ? <p className="mt-5 max-w-xl text-lg text-ink-3">{t(lead)}</p> : null}
        {children ? <div className="mt-8">{children}</div> : null}
      </Container>
    </section>
  );
}

/** Each step sticks under the header and the next one slides over it. */
export function StickySteps({ steps }: { steps: { title: string; body: string }[] }) {
  const t = useT();
  return (
    <ol className="space-y-6">
      {steps.map((s, i) => (
        <li key={s.title} className="sticky rounded-panel border border-line bg-surface p-6 shadow-raised md:p-10" style={{ top: `${80 + i * 20}px` }}>
          <p className="font-dot text-sm text-brand-ink">{String(i + 1).padStart(2, "0")}</p>
          <h3 className="text-title mt-3">{t(s.title)}</h3>
          <p className="mt-2 max-w-xl text-ink-3">{t(s.body)}</p>
        </li>
      ))}
    </ol>
  );
}

/** Endless strip; the second copy is decoration. Stops under reduced motion (globals.css). */
export function Marquee({ items }: { items: string[] }) {
  const t = useT();
  return (
    <div className="overflow-hidden border-y border-line bg-surface py-4">
      <div className="flex w-max animate-[marquee_30s_linear_infinite] hover:[animation-play-state:paused]">
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 gap-12 pr-12">
            {items.map((item) => (
              <li key={item} className="eyebrow whitespace-nowrap">
                {t(item)}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

/** Children rise in one after another as they scroll into view. */
export function StaggerReveal({ className, children }: { className?: string; children: React.ReactNode[] }) {
  const still = useReducedMotion();
  return (
    <div className={className}>
      {children.map((child, i) => (
        <motion.div key={i} initial={still ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ delay: (i % 4) * 0.07, duration: 0.4, ease: [0.2, 0, 0, 1] }}>
          {child}
        </motion.div>
      ))}
    </div>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const t = useT();
  return (
    <Accordion type="single" collapsible className="max-w-3xl">
      {items.map((f) => (
        <AccordionItem key={f.q} value={f.q}>
          <AccordionTrigger>{t(f.q)}</AccordionTrigger>
          <AccordionContent className="text-ink-3">{t(f.a)}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

/** Public prices always include VAT and fees. */
export function PriceTag({ amount, prefix, suffix, was, className }: { amount: number; prefix?: string; suffix?: string; was?: number; className?: string }) {
  const t = useT();
  return (
    <span className={cn("font-semibold tabular-nums", className)}>
      {prefix ? <span className="font-normal text-ink-4">{t(prefix)} </span> : null}
      {formatRWF(amount, true)}
      {suffix ? <span className="font-normal text-ink-4"> {t(suffix)}</span> : null}
      {was && was > amount ? <s className="ml-2 font-normal text-ink-4">{formatRWF(was)}</s> : null}
    </span>
  );
}

function CardShell({ href, image, alt, ratio, children }: { href: string; image?: string; alt: string; ratio: "4/3" | "1/1" | "16/9"; children: React.ReactNode }) {
  return (
    <Link href={href} className="group block h-full overflow-hidden rounded-card border border-line bg-surface shadow-xs transition-shadow hover:shadow-raised">
      <StockImage src={image} alt={alt} ratio={ratio} />
      <div className="space-y-1.5 p-4">{children}</div>
    </Link>
  );
}

export const listingHref = (l: Listing) => (l.unitId ? `/rentals/unit/${l.unitId}` : `/rentals/property/${l.propertyId}`);

export function ListingCard({ listing: l }: { listing: Listing }) {
  const t = useT();
  return (
    <CardShell href={listingHref(l)} image={l.photo} alt={l.title} ratio="4/3">
      <p className="text-xs text-rentals">{[l.sector, l.district].filter(Boolean).join(", ")}</p>
      <h3 className="font-semibold">{l.title}</h3>
      <p className="text-sm text-ink-4">{[l.bedrooms != null && t("{n} bed", { n: l.bedrooms }), l.bathrooms != null && t("{n} bath", { n: l.bathrooms }), l.areaSqm && `${l.areaSqm} m²`].filter(Boolean).join(" · ")}</p>
      <PriceTag amount={l.price} suffix={l.kind === "rent" ? "/ month" : undefined} />
    </CardShell>
  );
}

export function EventCard({ event: e }: { event: EventData }) {
  const t = useT();
  return (
    <CardShell href={`/tickets/events/${e.slug}`} image={e.poster ?? undefined} alt={e.name} ratio="16/9">
      <p className="text-xs text-tickets">{formatDate(e.startsAt, "datetime")}</p>
      <h3 className="font-semibold">{e.name}</h3>
      <p className="text-sm text-ink-4">{e.venue}</p>
      {e.status !== "on-sale" ? <Badge variant="neutral">{t(e.status.replace("-", " "))}</Badge> : null}
    </CardShell>
  );
}

export function ProductCard({ product: p }: { product: Product }) {
  const t = useT();
  const prices = p.variants.map((v) => v.price);
  return (
    <CardShell href={`/shop/product/${p.slug}`} image={p.image ?? undefined} alt={p.name} ratio="1/1">
      <p className="text-xs text-shop">{p.category}</p>
      <h3 className="font-semibold">{p.name}</h3>
      {prices.length ? <PriceTag prefix={new Set(prices).size > 1 ? "From" : undefined} amount={Math.min(...prices)} /> : null}
      {p.variants.some((v) => v.inStock) ? null : <Badge variant="neutral">{t("Out of stock")}</Badge>}
    </CardShell>
  );
}

export const grid = "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";

export function SearchBar({ action, placeholder, defaultValue }: { action: string; placeholder: string; defaultValue?: string }) {
  const router = useRouter();
  const t = useT();
  return (
    <form
      role="search"
      className="flex w-full max-w-xl gap-2 rounded-panel border border-line bg-surface p-2 shadow-raised"
      onSubmit={(e) => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        router.push(q ? `${action}${action.includes("?") ? "&" : "?"}q=${encodeURIComponent(q)}` : action);
      }}
    >
      <Input name="q" type="search" aria-label={t(placeholder)} placeholder={t(placeholder)} defaultValue={defaultValue} className="h-10 border-0 shadow-none" />
      <Button type="submit" size="lg">
        <SearchIcon /> <span className="max-sm:sr-only">{t("Search")}</span>
      </Button>
    </form>
  );
}

export type Filter = { name: string; label: string; type?: "number" | "date" | "text"; options?: (string | { value: string; label: string })[] };

/** Filters live in the URL, so results can be shared and "back" works. */
export function FiltersDrawer({ path, filters, values }: { path: string; filters: Filter[]; values: Record<string, string> }) {
  const router = useRouter();
  const t = useT();
  const count = filters.filter((f) => values[f.name]).length;
  const go = (next: Record<string, string>) => router.push(`${path}?${new URLSearchParams(next)}`);
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontalIcon /> {t("Filters")}{count ? ` (${count})` : ""}
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{t("Filters")}</SheetTitle>
        </SheetHeader>
        <form
          className="space-y-4 px-4 pb-6"
          onSubmit={(e) => {
            e.preventDefault();
            const chosen = Object.fromEntries([...new FormData(e.currentTarget)].filter(([, v]) => v)) as Record<string, string>;
            const rest = Object.fromEntries(Object.entries(values).filter(([k]) => !filters.some((f) => f.name === k)));
            go({ ...rest, ...chosen });
          }}
        >
          {filters.map((f) => (
            <label key={f.name} className="block space-y-1.5 text-sm font-medium text-ink-2">
              {t(f.label)}
              {f.options ? (
                <select name={f.name} defaultValue={values[f.name] ?? ""} className="h-9 w-full rounded-control border border-input bg-surface px-3">
                  <option value="">{t("Any")}</option>
                  {f.options.map((o) => {
                    const { value, label } = typeof o === "string" ? { value: o, label: o } : o;
                    return (
                      <option key={value} value={value}>
                        {t(label)}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <Input name={f.name} type={f.type ?? "text"} defaultValue={values[f.name] ?? ""} />
              )}
            </label>
          ))}
          <div className="flex gap-2">
            <Button type="submit">{t("Show results")}</Button>
            <Button type="button" variant="ghost" onClick={() => router.push(path)}>
              {t("Clear")}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
