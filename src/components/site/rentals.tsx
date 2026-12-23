"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AutoForm, type FieldSpec } from "@/components/blocks/auto-form";
import { Loadable, Paged } from "@/components/blocks/loadable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StockImage } from "@/components/ui/stock-image";
import * as api from "@/data/public/rentals";
import { formatDate } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { Container, EmptyState, FiltersDrawer, Hero, ListingCard, PriceTag, SearchBar, Section, grid, type Filter } from "./primitives";

function Tr({ text }: { text: string }) {
  return <>{useT()(text)}</>;
}

const DISTRICTS = ["Gasabo", "Kicukiro", "Nyarugenge"];
const FILTERS: Filter[] = [
  { name: "district", label: "District", options: DISTRICTS },
  { name: "bedrooms", label: "Bedrooms (minimum)", options: ["1", "2", "3", "4"] },
  { name: "minPrice", label: "Price from (RWF)", type: "number" },
  { name: "maxPrice", label: "Price up to (RWF)", type: "number" },
  { name: "furnished", label: "Furnished", options: [{ value: "true", label: "Yes" }] },
  { name: "parking", label: "Parking", options: [{ value: "true", label: "Yes" }] },
  { name: "sort", label: "Sort", options: [{ value: "price", label: "Cheapest first" }, { value: "-price", label: "Dearest first" }, { value: "-createdAt", label: "Newest" }] },
];

function Results({ filters }: { filters: api.ListingFilters }) {
  return (
    <Paged queryKey={["public", "listings", filters]} load={(cursor) => api.listings({ ...filters, cursor })} empty={{ title: "No places match", description: "Try another district or a wider price range." }}>
      {(items) => (
        <div className={grid}>
          {items.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      )}
    </Paged>
  );
}

export function RentalsHome() {
  return (
    <>
      <Hero accent="rentals" eyebrow="Rentals" title="Find your next place." lead="Homes, apartments and offices managed by PEC.">
        <SearchBar action="/rentals/search" placeholder="Neighbourhood, property or type" />
      </Hero>
      <Section title="Neighbourhoods">
        <div className="flex flex-wrap gap-3">
          {DISTRICTS.map((d) => (
            <Button asChild variant="outline" size="lg" key={d}>
              <Link href={`/rentals/search?district=${d}`}>{d}</Link>
            </Button>
          ))}
          <Button asChild variant="link">
            <Link href="/rentals/sale"><Tr text="Property for sale" /></Link>
          </Button>
        </div>
      </Section>
      <Section title="Available now">
        <Results filters={{ kind: "rent", limit: 12 }} />
      </Section>
      <Section title="Own property?">
        <Button asChild size="lg">
          <Link href="/rentals/list-property"><Tr text="List your property with PEC" /></Link>
        </Button>
      </Section>
    </>
  );
}

/** S73 and S79. No map library is installed, so results are a list; a property page links to the map. */
export function Search({ kind }: { kind: "rent" | "sale" }) {
  const values = Object.fromEntries(useSearchParams());
  const path = kind === "rent" ? "/rentals/search" : "/rentals/sale";
  return (
    <Section title={kind === "rent" ? "Places to rent" : "Property for sale"} action={<FiltersDrawer path={path} filters={FILTERS} values={values} />}>
      <div className="mb-6">
        <SearchBar key={values.q} action={path} placeholder="Search" defaultValue={values.q} />
      </div>
      <Results filters={{ ...values, kind }} />
    </Section>
  );
}

function Gallery({ photos, alt }: { photos: string[]; alt: string }) {
  const t = useT();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(photos.length ? photos : [undefined]).slice(0, 4).map((src, i) => (
        <StockImage key={i} src={src} alt={`${alt}, ${t("Photo {n}", { n: i + 1 })}`} ratio="4/3" className={i === 0 ? "rounded-card sm:col-span-2" : "rounded-card"} priority={i === 0} />
      ))}
    </div>
  );
}

export function PropertyPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ["public", "property", id], queryFn: () => api.property(id) });
  return (
    <Container className="space-y-8 py-10">
      <Loadable q={q}>
        {(p) => (
          <>
            <header>
              <p className="eyebrow">{[p.sector, p.district].filter(Boolean).join(", ")}</p>
              <h1 className="text-headline">{p.name}</h1>
            </header>
            <Gallery photos={p.photos} alt={p.name} />
            {p.description ? <p className="max-w-2xl text-ink-2">{p.description}</p> : null}
            <div className="flex flex-wrap gap-2">
              {p.amenities.map((a) => (
                <Badge key={a} variant="neutral">{a}</Badge>
              ))}
            </div>
            {p.lat != null && p.lng != null ? (
              <Button asChild variant="outline">
                <a href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=16/${p.lat}/${p.lng}`} target="_blank" rel="noreferrer">
                  {t("View on the map")}
                </a>
              </Button>
            ) : null}
            <h2 className="text-title">{t("Available units")}</h2>
            {p.units.length ? (
              <div className={grid}>
                {p.units.map((u) => (
                  <ListingCard key={u.id} listing={u} />
                ))}
              </div>
            ) : (
              <EmptyState title="Nothing free here right now" />
            )}
          </>
        )}
      </Loadable>
    </Container>
  );
}

const useUnit = () => {
  const { id } = useParams<{ id: string }>();
  return { id, q: useQuery({ queryKey: ["public", "unit", id], queryFn: () => api.unit(id) }) };
};

export function UnitPage() {
  const t = useT();
  const { id, q } = useUnit();
  return (
    <Container className="py-10">
      <Loadable q={q}>
        {(u) => (
          <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
            <div className="space-y-6">
              <Gallery photos={u.photos} alt={u.title} />
              <h1 className="text-headline">{u.title}</h1>
              <p className="text-ink-4">
                <Link className="underline" href={`/rentals/property/${u.propertyId}`}>{u.propertyName}</Link>, {u.district}
              </p>
              {u.description ? <p className="max-w-2xl text-ink-2">{u.description}</p> : null}
              <div className="flex flex-wrap gap-2">
                {[...u.features, ...(u.furnished ? ["Furnished"] : []), ...(u.parking ? ["Parking"] : [])].map((f) => (
                  <Badge key={f} variant="neutral">{t(f)}</Badge>
                ))}
              </div>
            </div>
            <aside className="h-fit space-y-3 rounded-panel border border-line bg-surface p-6 shadow-raised lg:sticky lg:top-24">
              <PriceTag className="text-2xl" amount={u.price} suffix={u.kind === "rent" ? "/ month" : undefined} />
              {u.deposit ? <p className="text-sm text-ink-4">{t("Deposit")} <PriceTag amount={u.deposit} /></p> : null}
              {u.availableFrom ? <p className="text-sm text-ink-4">{t("Available from {date}", { date: formatDate(u.availableFrom, "long") })}</p> : null}
              <Button asChild size="lg" className="w-full">
                <Link href={`/rentals/unit/${id}/viewing`}>{t("Book a viewing")}</Link>
              </Button>
              {u.kind === "rent" ? (
                <Button asChild variant="outline" size="lg" className="w-full">
                  <Link href={`/rentals/unit/${id}/apply`}>{t("Apply now")}</Link>
                </Button>
              ) : null}
            </aside>
          </div>
        )}
      </Loadable>
    </Container>
  );
}

const PERSON: FieldSpec[] = [
  { name: "name", label: "Full name", required: true },
  { name: "phone", label: "Phone", type: "tel", required: true, placeholder: "+250 7XX XXX XXX" },
  { name: "email", label: "Email", type: "email" },
];

export function BookViewing() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ["public", "slots", id], queryFn: () => api.slots(id) });
  return (
    <Container className="max-w-lg py-10">
      <h1 className="text-headline mb-6">{t("Book a viewing")}</h1>
      <Loadable q={q}>
        {(slots) =>
          slots.length ? (
            <AutoForm
              fields={[{ name: "slotId", label: "Time", type: "select", required: true, options: slots.map((s) => ({ value: s.id, label: s.agent ? t("{when} with {agent}", { when: formatDate(s.startsAt, "datetime"), agent: s.agent }) : formatDate(s.startsAt, "datetime") })) }, ...PERSON]}
              submit="Book viewing"
              onSubmit={(v) => api.bookViewing(id, v)}
              done={<EmptyState title="Viewing booked" description="We will send you a reminder by SMS." />}
            />
          ) : (
            <EmptyState title="No viewing times are open" description="Send us a message and we will arrange one." action={<Button asChild><Link href="/contact">{t("Contact us")}</Link></Button>} />
          )
        }
      </Loadable>
    </Container>
  );
}

const STEPS: { title: string; fields: FieldSpec[] }[] = [
  { title: "Your details", fields: [...PERSON, { name: "nationalId", label: "National ID or passport number", required: true }, { name: "moveIn", label: "Preferred move-in date", type: "date", required: true }] },
  { title: "Income", fields: [{ name: "employer", label: "Employer or business", required: true }, { name: "monthlyIncome", label: "Monthly income (RWF)", type: "number", required: true }, { name: "referenceName", label: "Reference name", required: true }, { name: "referencePhone", label: "Reference phone", type: "tel", required: true }] },
  {
    title: "Documents",
    fields: [
      ...["National ID or passport", "Payslip or proof of income", "Bank statement"].map(
        (label, i): FieldSpec => ({ name: `doc${i}`, label, type: "file", accept: "application/pdf,image/jpeg,image/png", hint: "PDF or photo, up to 5 MB." }),
      ),
      { name: "documentsNote", label: "Anything else we should know", type: "textarea" },
    ],
  },
  { title: "Consent", fields: [{ name: "consent", label: "I agree that PEC checks these details and contacts my references.", type: "checkbox", required: true }] },
];

/** S77: details → income → documents → consent; the holding deposit is paid on the payment page. */
export function Apply() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [documents, setDocuments] = useState<{ uploadKey: string; name: string }[]>([]);
  const last = step === STEPS.length - 1;
  return (
    <Container className="max-w-lg py-10">
      <p className="eyebrow">{t("Step {n} of {total}", { n: step + 1, total: STEPS.length })}</p>
      <h1 className="text-headline mb-6">{t(STEPS[step]!.title)}</h1>
      <AutoForm
        key={step}
        fields={STEPS[step]!.fields.map((f) => ({ ...f, defaultValue: values[f.name] }))}
        submit={last ? "Submit application" : "Continue"}
        onSubmit={async (v, key) => {
          const all = { ...values };
          const added: typeof documents = [];
          for (const [name, value] of Object.entries(v)) {
            const file = value as unknown;
            if (!(file instanceof File)) all[name] = value;
            else if (file.size) {
              const label = STEPS[step]!.fields.find((f) => f.name === name)!.label;
              added.push({ name: label, uploadKey: await api.uploadDocument(id, file) });
            }
          }
          setValues(all);
          // A step redone with new files replaces its earlier ones.
          const files = [...documents.filter((d) => !added.some((a) => a.name === d.name)), ...added];
          setDocuments(files);
          if (!last) return setStep(step + 1);
          const r = await api.apply(id, { ...all, consent: true, documents: files }, key);
          // The deposit is paid from the status page once the server offers it.
          router.push(`/rentals/applications/${r.ref}`);
        }}
      >
        {step ? (
          <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>
            {t("Back")}
          </Button>
        ) : null}
      </AutoForm>
    </Container>
  );
}

export function ApplicationStatus() {
  const t = useT();
  const { ref } = useParams<{ ref: string }>();
  const q = useQuery({ queryKey: ["public", "application", ref], queryFn: () => api.application(ref) });
  return (
    <Container className="max-w-lg py-14">
      <Loadable q={q}>
        {(a) => (
          <EmptyState
            title={t("Application {ref}: {status}", { ref: a.ref, status: t(a.status) })}
            description={`${a.unitTitle}. ${t("Updated {date}", { date: formatDate(a.updatedAt, "long") })}. ${a.note ?? ""}`}
            action={a.paymentId ? <Button asChild><Link href="/account/payments">{t("Pay the holding deposit")}</Link></Button> : <Button asChild variant="outline"><Link href="/account">{t("My account")}</Link></Button>}
          />
        )}
      </Loadable>
    </Container>
  );
}

export function ListProperty() {
  return (
    <>
      <Hero accent="rentals" eyebrow="For landlords" title="List your property with PEC." lead="We find tenants, collect rent and send you a monthly statement." />
      <Section>
        <div className="max-w-lg">
          <AutoForm
            fields={[...PERSON, { name: "district", label: "District", type: "select", options: DISTRICTS, required: true }, { name: "propertyType", label: "Property type", type: "select", options: ["House", "Apartment block", "Commercial", "Land"], required: true }, { name: "message", label: "Tell us about it", type: "textarea" }]}
            submit="Request a call"
            onSubmit={(v) => api.listProperty(v)}
            done={<EmptyState title="Thank you" description="Someone from PEC will call you." />}
          />
        </div>
      </Section>
    </>
  );
}
