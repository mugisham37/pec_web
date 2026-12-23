"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, EventCard, Faq, FiltersDrawer, ListingCard, Marquee, PriceTag, ProductCard, SearchBar, StaggerReveal, StickySteps, grid } from "./primitives";
import type { EventCard as EventCardData } from "@/data/public/events";
import type { Listing } from "@/data/public/rentals";
import type { Product } from "@/data/public/shop";

const COLOURS = {
  Brand: ["brand", "brand-hover", "brand-pressed", "brand-ink", "brand-tint"],
  Ink: ["ink", "ink-2", "ink-3", "ink-4", "ink-5"],
  Surfaces: ["canvas", "surface", "subtle", "sunken", "line", "line-strong"],
  Status: ["success", "warning", "danger", "info", "neutral"],
  "Business accents": ["accent-rentals", "accent-rentals-tint", "accent-tickets", "accent-tickets-tint", "accent-shop", "accent-shop-tint"],
};
const TYPE = [["text-display", "Display"], ["text-headline", "Headline"], ["text-title", "Title"], ["text-base", "Body"], ["text-xs text-ink-4", "Caption"], ["eyebrow", "Eyebrow"]];
const RADII = ["rounded-control", "rounded-card", "rounded-panel", "rounded-dialog"];
const SHADOWS = ["shadow-xs", "shadow-raised", "shadow-popover", "shadow-dialog"];

const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-4">
    <h2 className="text-title">{title}</h2>
    {children}
  </section>
);

/** Tokens live in src/styles/tokens; public primitives in src/components/site. */
export function DesignSystem() {
  return (
    <div className="space-y-10 pb-16">
      <h1 className="text-headline">Design system</h1>
      {Object.entries(COLOURS).map(([group, tokens]) => (
        <Block key={group} title={group}>
          <ul className="flex flex-wrap gap-3">
            {tokens.map((t) => (
              <li key={t} className="w-28 text-xs">
                <span className="block h-14 rounded-card border border-line" style={{ background: `var(--${t})` }} />
                <code>--{t}</code>
              </li>
            ))}
          </ul>
        </Block>
      ))}
      <Block title="Type scale">
        {TYPE.map(([cls, name]) => (
          <p key={name} className={cls}>{name}: places to live</p>
        ))}
      </Block>
      <Block title="Radius and elevation">
        <div className="flex flex-wrap gap-4">
          {[...RADII, ...SHADOWS].map((c) => (
            <div key={c} className={`grid size-28 place-items-center border border-line bg-surface text-xs ${c}`}>{c}</div>
          ))}
        </div>
      </Block>
      <Block title="Controls">
        <div className="flex flex-wrap items-center gap-3">
          {(["default", "outline", "secondary", "ghost", "destructive", "link"] as const).map((v) => (
            <Button key={v} variant={v}>{v}</Button>
          ))}
          <Badge variant="success">success</Badge>
          <Badge variant="warning">warning</Badge>
          <Badge variant="danger">danger</Badge>
          <Input aria-label="Sample input" placeholder="Input" className="w-48" />
        </div>
      </Block>
      <Block title="Search, filters and price">
        <SearchBar action="/design" placeholder="SearchBar" />
        <FiltersDrawer path="/design" values={{}} filters={[{ name: "district", label: "District", options: ["Gasabo"] }]} />
        <p><PriceTag prefix="From" amount={250000} suffix="/ month" was={300000} /></p>
      </Block>
      <Block title="Cards (sample data)">
        <div className={grid}>
          <ListingCard listing={{ id: "1", propertyId: "1", kind: "rent", title: "Listing card", district: "Gasabo", price: 450000, bedrooms: 2 } as Listing} />
          <EventCard event={{ slug: "sample", name: "Event card", startsAt: "2027-01-15T18:00:00Z", venue: "Venue", status: "on-sale" } as EventCardData} />
          <ProductCard product={{ slug: "sample", name: "Product card", category: "Goods", variants: [{ id: "1", options: {}, price: 12000, inStock: false }] } as unknown as Product} />
        </div>
      </Block>
      <Block title="Marquee"><Marquee items={["One", "Two", "Three", "Four"]} /></Block>
      <Block title="Staggered reveal">
        <StaggerReveal className="grid grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-card border border-line bg-surface p-6 text-center">{n}</div>
          ))}
        </StaggerReveal>
      </Block>
      <Block title="Sticky steps"><StickySteps steps={[{ title: "First", body: "Sticks under the header." }, { title: "Second", body: "Slides over the first." }]} /></Block>
      <Block title="FAQ"><Faq items={[{ q: "Question", a: "Answer." }]} /></Block>
      <Block title="Empty state"><EmptyState title="Nothing here yet" description="Say what to do first." action={<Button>Do it</Button>} /></Block>
    </div>
  );
}
