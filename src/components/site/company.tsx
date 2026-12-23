"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { Button } from "@/components/ui/button";
import * as api from "@/data/public/company";
import { formatDate } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { Container, EmptyState, EventCard, Faq, Hero, ListingCard, Marquee, ProductCard, Section, StaggerReveal, StickySteps, accentText, accentTint, grid, type Accent } from "./primitives";

const BUSINESSES: { href: string; accent: Accent; name: string; line: string }[] = [
  { href: "/rentals", accent: "rentals", name: "Rentals", line: "Find a home or a space, book a viewing and apply online." },
  { href: "/tickets", accent: "tickets", name: "Tickets", line: "Events across Rwanda. Pay with mobile money, get your ticket on your phone." },
  { href: "/shop", accent: "shop", name: "Shop", line: "Order online, have it delivered or collect it yourself." },
];

const FAQS = [
  { q: "How do I pay?", a: "Mobile money (MTN MoMo or Airtel Money) first, or a bank card. Prices include VAT and fees." },
  { q: "Do I need an account?", a: "No. Buy as a guest, then claim your account with the same phone number to see your history." },
  { q: "Where are my tickets or orders?", a: "Sign in with your phone number. We send you a one-time code; there is no password." },
];

export function Home() {
  const t = useT();
  const q = useQuery({ queryKey: ["public", "featured"], queryFn: api.featured });
  return (
    <>
      <Hero eyebrow="Kigali, Rwanda" title="Places to live, nights to remember, things you need." lead="One company for rentals, event tickets and shopping.">
        <div className="flex flex-wrap gap-3">
          {BUSINESSES.map((b) => (
            <Button asChild key={b.href} size="lg" variant={b.accent === "rentals" ? "default" : "outline"}>
              <Link href={b.href}>{t(b.name)}</Link>
            </Button>
          ))}
        </div>
      </Hero>
      <Marquee items={["Homes", "Offices", "Concerts", "Festivals", "Delivery", "Click and collect", "MTN MoMo", "Airtel Money"]} />
      <Section eyebrow="What we do" title="Three businesses, one account">
        <StaggerReveal className="grid gap-5 md:grid-cols-3">
          {BUSINESSES.map((b) => (
            <Link key={b.href} href={b.href} className={`block h-full rounded-panel p-6 ${accentTint[b.accent]}`}>
              <h3 className={`text-title ${accentText[b.accent]}`}>{t(b.name)}</h3>
              <p className="mt-2 text-ink-2">{t(b.line)}</p>
            </Link>
          ))}
        </StaggerReveal>
      </Section>
      <Section eyebrow="Now" title="Featured">
        <Loadable q={q}>
          {(d) =>
            d.listings.length + d.events.length + d.products.length ? (
              <StaggerReveal className={grid}>
                {[
                  ...d.listings.map((l) => <ListingCard key={l.id} listing={l} />),
                  ...d.events.map((e) => <EventCard key={e.slug} event={e} />),
                  ...d.products.map((p) => <ProductCard key={p.slug} product={p} />),
                ]}
              </StaggerReveal>
            ) : (
              <EmptyState title="Nothing featured yet" description="New homes, events and products will appear here." />
            )
          }
        </Loadable>
      </Section>
      <Section eyebrow="How it works" title="From your phone, start to finish">
        <StickySteps
          steps={[
            { title: "Choose", body: "Browse homes, events and products. No sign-in needed." },
            { title: "Pay", body: "Approve the mobile money request on your phone, or pay by card." },
            { title: "Follow", body: "Receipts, tickets, orders and your lease are in your account." },
          ]}
        />
      </Section>
      <Section eyebrow="Questions" title="Good to know" action={<Button asChild variant="outline"><Link href="/contact">{t("Talk to us")}</Link></Button>}>
        <Faq items={FAQS} />
      </Section>
    </>
  );
}

export function About() {
  return (
    <>
      <Hero eyebrow="About PEC" title="Property, events and commerce under one roof." lead="We manage rental property, run events and sell goods in Rwanda." />
      <Section eyebrow="How we work" title="What you can expect">
        <StickySteps
          steps={[
            { title: "Clear prices", body: "VAT and fees are included before you pay." },
            { title: "A receipt for everything", body: "Every payment is recorded and receipted." },
            { title: "Your data", body: "We keep what the service needs, and you can ask for a copy or erasure." },
          ]}
        />
      </Section>
    </>
  );
}

export function Contact() {
  return (
    <>
      <Hero eyebrow="Contact" title="Tell us what you need." />
      <Section>
        <div className="max-w-lg">
          <AutoForm
            fields={[
              { name: "name", label: "Your name", required: true },
              { name: "phone", label: "Phone", type: "tel", required: true, placeholder: "+250 7XX XXX XXX" },
              { name: "email", label: "Email", type: "email" },
              { name: "topic", label: "About", type: "select", options: ["Rentals", "Tickets", "Shop", "Something else"], required: true },
              { name: "message", label: "Message", type: "textarea", required: true },
              { name: "consent", label: "PEC may contact me about this request.", type: "checkbox", required: true },
            ]}
            submit="Send message"
            onSubmit={(v) => api.contact({ name: v.name!, phone: v.phone, email: v.email || undefined, subject: `${v.topic} enquiry`, body: v.message! })}
            done={<EmptyState title="Message sent" description="We will reply on the phone number you gave." />}
          />
        </div>
      </Section>
    </>
  );
}

export function Legal() {
  const t = useT();
  const { doc } = useParams<{ doc: string }>();
  const q = useQuery({ queryKey: ["public", "legal", doc], queryFn: () => api.legal(doc) });
  return (
    <Container className="py-14">
      <Loadable q={q}>
        {(d) => (
          <article className="max-w-2xl space-y-6">
            <h1 className="text-headline">{d.title}</h1>
            <p className="text-sm text-ink-4">{t("Updated {date}", { date: formatDate(d.updatedAt, "long") })}</p>
            {d.sections.map((s) => (
              <section key={s.heading}>
                <h2 className="text-title">{s.heading}</h2>
                <p className="mt-2 whitespace-pre-line text-ink-2">{s.body}</p>
              </section>
            ))}
          </article>
        )}
      </Loadable>
    </Container>
  );
}
