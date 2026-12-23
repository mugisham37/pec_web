"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { notFound, useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/data/public/client";
import { toast } from "sonner";
import { AutoForm, type FieldSpec } from "@/components/blocks/auto-form";
import { Loadable, Paged } from "@/components/blocks/loadable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Container, EmptyState } from "@/components/site/primitives";
import * as api from "@/data/account";
import { formatDate, formatRWF } from "@/lib/format";
import { setLanguage, useT, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AREAS, GENERAL, type Action, type Column, type Section } from "./sections";

const useMe = () => useQuery({ queryKey: ["account", "me"], queryFn: api.me });
const myAreas = (roles: string[]) => AREAS.filter((a) => a.roles.some((r) => roles.includes(r)));

export function AccountNav() {
  const path = usePathname();
  const me = useMe();
  const t = useT();
  const links = [
    ["/account", "Home"],
    ...myAreas(me.data?.roles ?? []).map((a) => [`/account/${a.slug}`, a.title]),
    ...GENERAL.map((s) => [`/account/${s.slug}`, s.title]),
    ["/account/profile", "Profile"],
    ["/account/security", "Payment and security"],
  ];
  return (
    <nav aria-label={t("Account")} className="flex gap-1 overflow-x-auto pb-2 md:flex-col md:overflow-visible">
      {links.map(([href, label]) => {
        const active = href === "/account" ? path === href : path === href || path.startsWith(`${href}/`);
        return (
          <Link key={href} href={href!} aria-current={active ? "page" : undefined} className={cn("rounded-control px-3 py-2 text-sm font-medium whitespace-nowrap text-ink-3 hover:bg-sunken", active && "bg-brand-tint text-brand-ink")}>
            {t(label!)}
          </Link>
        );
      })}
    </nav>
  );
}

/** S98: most urgent first, then one card per role the person has. */
export function AccountHome() {
  const me = useMe();
  const urgent = useQuery({ queryKey: ["account", "urgent"], queryFn: api.urgent });
  const t = useT();
  return (
    <Loadable q={me}>
      {(m) => {
        const areas = myAreas(m.roles);
        return (
          <div className="space-y-6">
            <h1 className="text-headline">{t("Hello,")} {m.name}</h1>
            {urgent.data?.items.map((u) => (
              <Link key={u.href + u.title} href={u.href} className="block rounded-card border border-warning/30 bg-warning-soft p-4">
                <strong>{u.title}</strong>
                {u.detail ? <span className="block text-sm text-ink-3">{u.detail}</span> : null}
              </Link>
            ))}
            {areas.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {areas.map((a) => (
                  <div key={a.slug} className="rounded-panel border border-line bg-surface p-5">
                    <h2 className="text-title mb-2">{t(a.title)}</h2>
                    {a.sections.map((s) => (
                      <Link key={s.slug} href={`/account/${a.slug}/${s.slug}`} className="block py-1 text-sm text-ink-2 hover:text-brand-ink">
                        {t(s.title)}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t("Nothing here yet")} description={t("Your tickets, orders and rent appear once you use PEC with this number.")} />
            )}
            <Button
              variant="ghost"
              onClick={async () => {
                await api.signOut();
                location.assign("/");
              }}
            >
              {t("Sign out")}
            </Button>
          </div>
        );
      }}
    </Loadable>
  );
}

export function Profile() {
  const me = useMe();
  const client = useQueryClient();
  const t = useT();
  const profile = useQuery({ queryKey: ["account", "profile"], queryFn: api.profile });
  return (
    <div className="max-w-md space-y-5">
      <h1 className="text-headline">{t("Profile")}</h1>
      <Loadable q={me}>
        {(m) => (
          <Loadable q={profile}>
            {(p) => {
              const yes = (channel: string) => (p.consents.some((c) => c.channel === channel && c.purpose === "marketing" && c.granted) ? "yes" : undefined);
              return (
                <>
                  <p className="text-sm text-ink-3">{t("Signed in with {who}. To change this number, contact support.", { who: m.phone ?? m.email ?? "" })}</p>
                  <AutoForm
                    fields={[
                      { name: "name", label: "Full name", required: true, defaultValue: m.name },
                      { name: "email", label: "Email", type: "email", defaultValue: m.email ?? undefined },
                      { name: "otherPhone", label: "Second phone", type: "tel", defaultValue: p.otherPhones[0] },
                      { name: "language", label: "Language", type: "select", required: true, defaultValue: m.language ?? "en", options: [{ value: "en", label: "English" }, { value: "rw", label: "Kinyarwanda" }, { value: "fr", label: "Français" }] },
                      { name: "sms", label: "SMS me offers and news", type: "checkbox", defaultValue: yes("sms") },
                      { name: "email_news", label: "Email me offers and news", type: "checkbox", defaultValue: yes("email") },
                      { name: "whatsapp", label: "WhatsApp me offers and news", type: "checkbox", defaultValue: yes("whatsapp") },
                    ]}
                    submit="Save"
                    onSubmit={async ({ name, email, otherPhone, language, sms, email_news, whatsapp }) => {
                      await api.act("profile", { name, email: email || undefined, language, otherPhones: otherPhone ? [otherPhone] : [], consents: { sms: !!sms, email: !!email_news, whatsapp: !!whatsapp } });
                      setLanguage(language as Language);
                      await client.invalidateQueries({ queryKey: ["account"] });
                      toast.success(t("Saved"));
                    }}
                  />
                  <p className="text-sm">
                    <Link href="/account/privacy" className="text-brand-ink underline">
                      {t("Get a copy of your data or ask us to erase it")}
                    </Link>
                  </p>
                </>
              );
            }}
          </Loadable>
        )}
      </Loadable>
    </div>
  );
}

function Value({ row, col }: { row: api.Row; col: Column }) {
  const t = useT();
  const v = row[col.key];
  if (v === undefined || v === null || v === "") return <>–</>;
  if (col.kind === "money") return <>{formatRWF(Number(v))}</>;
  if (col.kind === "date") return <>{formatDate(String(v), "long")}</>;
  if (col.kind === "status") return <Badge variant="neutral">{t(String(v))}</Badge>;
  if (col.kind === "link")
    return (
      // Same-origin or https only: the value comes from data.
      /^(\/(?!\/)|https:)/.test(String(v)) ? (
        <a href={String(v)} className="text-brand-ink underline" target="_blank" rel="noreferrer">
          {t("Open")}
        </a>
      ) : (
        <>–</>
      )
    );
  return <>{String(v)}</>;
}

/** `path` is the API path, `route` the page under /account. */
function List({ path, route, section }: { path: string; route: string; section: Section }) {
  const product = useSearchParams().get("product");
  const [adding, setAdding] = useState(!!product);
  const t = useT();
  const client = useQueryClient();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-headline">{t(section.title)}</h1>
        {section.create ? (
          <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
            {t(adding ? "Cancel" : section.create.label)}
          </Button>
        ) : null}
      </div>
      {adding && section.create ? (
        <div className="rounded-card border border-line bg-surface p-4">
          <AutoForm
            fields={section.create.fields.map((f) => (f.name === "product" && product ? { ...f, defaultValue: product } : f))}
            submit={section.create.label}
            onSubmit={async (v, key) => {
              const body: Record<string, unknown> = { ...v };
              for (const [name, value] of Object.entries(body)) {
                const file = value as unknown;
                if (file instanceof File) body[name] = file.size ? await api.uploadPhoto(path.split("/")[0]!, file) : undefined;
              }
              await api.act(path, body, key);
              setAdding(false);
              toast.success(t("Saved"));
              await client.invalidateQueries({ queryKey: ["account", path] });
            }}
          />
        </div>
      ) : null}
      <Paged queryKey={["account", path]} load={(cursor) => api.list(path, cursor)} empty={{ title: t(section.empty) }}>
        {(rows) => (
          <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/account/${route}/${row.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-subtle">
                  <span className="font-medium">
                    <Value row={row} col={section.columns[0]!} />
                  </span>
                  <span className="flex flex-wrap items-center gap-3 text-sm text-ink-4">
                    {section.columns.slice(1).filter((c) => c.kind && c.kind !== "link").map((c) => (
                      <span key={c.key}>
                        <span className="sr-only">{t(c.label)}: </span>
                        <Value row={row} col={c} />
                      </span>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Paged>
    </div>
  );
}

function Detail({ path, route, id, section }: { path: string; route: string; id: string; section: Section }) {
  const t = useT();
  const q = useQuery({
    queryKey: ["account", path, id],
    // A payment waiting on the phone settles by itself.
    refetchInterval: (query) => (query.state.data?.status === "pending" && path === "payments" ? 4000 : false),
    queryFn: async () => {
      if (!section.noDetail) return api.detail(path, id);
      const row = (await api.list(path)).items.find((r) => r.id === id);
      if (!row) throw new ApiError(t("We couldn't find that."), "not-found");
      return row;
    },
  });
  const [open, setOpen] = useState<Action>();
  // Paying an intent can reuse a saved number.
  const saved = useQuery({ queryKey: ["account", "payment-methods"], queryFn: api.paymentMethods, enabled: path === "payments" && open?.verb === "pay" });
  const savedField: FieldSpec[] =
    path === "payments" && open?.verb === "pay" && saved.data?.some((m) => m.kind === "momo" || m.kind === "airtel")
      ? [{ name: "methodId", label: "Saved number", type: "select", options: [{ value: "", label: "Type a number" }, ...saved.data.filter((m) => m.kind === "momo" || m.kind === "airtel").map((m) => ({ value: m.id, label: api.methodName(m) }))] }]
      : [];
  const client = useQueryClient();
  const router = useRouter();
  return (
    <div className="max-w-xl space-y-5">
      <Link href={`/account/${route}`} className="text-sm text-brand-ink">
        ← {t(section.title)}
      </Link>
      <Loadable q={q}>
        {(row) => (
          <>
            <dl className="divide-y divide-divider rounded-card border border-line bg-surface">
              {section.columns.map((c) => (
                <div key={c.key} className="flex justify-between gap-4 p-3 text-sm">
                  <dt className="text-ink-4">{t(c.label)}</dt>
                  <dd className="text-right font-medium">
                    <Value row={row} col={c} />
                  </dd>
                </div>
              ))}
            </dl>
            {Array.isArray(row.replies) && row.replies.length ? (
              <ul className="space-y-2" aria-label={t("Replies")}>
                {(row.replies as { id: string; fromStaff: boolean; body: string; createdAt: string }[]).map((r) => (
                  <li key={r.id} className={cn("rounded-card border border-line p-3 text-sm", r.fromStaff ? "bg-brand-tint" : "bg-surface")}>
                    <p className="text-xs text-ink-4">
                      {r.fromStaff ? "PEC" : t("You")} · {formatDate(r.createdAt, "long")}
                    </p>
                    <p className="whitespace-pre-wrap">{r.body}</p>
                  </li>
                ))}
              </ul>
            ) : null}
            {/* The server may narrow what this record allows with `actions: string[]`. */}
            <div className="flex flex-wrap gap-2">
              {section.actions
                ?.filter((a) => !Array.isArray(row.actions) || row.actions.includes(a.verb))
                .map((a) => (
                  <Button key={a.verb} variant={open?.verb === a.verb ? "default" : "outline"} onClick={() => setOpen(open?.verb === a.verb ? undefined : a)}>
                    {t(a.label)}
                  </Button>
                ))}
            </div>
            {open ? (
              <AutoForm
                key={`${open.verb}-${savedField.length}`}
                // A record may supply the choices of a select field: `options[fieldName]`.
                fields={[...savedField, ...(open.fields ?? []).map((f) => ({ ...f, options: (row.options as Record<string, FieldSpec["options"]> | undefined)?.[f.name] ?? f.options }))]}
                submit={`${t("Confirm")}: ${t(open.label)}`}
                onSubmit={async (v, key) => {
                  const r = await api.act(`${path}/${encodeURIComponent(id)}/${open.verb}`, { ...v, methodId: v.methodId || undefined, ...open.extra }, key);
                  // Other areas answer a payment with the new intent; cards send the payer to the provider.
                  if (r && r.redirectUrl?.startsWith("https://")) return location.assign(r.redirectUrl);
                  if (r && r.paymentId) return router.push(`/account/payments/${r.paymentId}`);
                  setOpen(undefined);
                  toast.success(t(open.verb === "pay" ? "Approve the request on your phone" : "Done"));
                  await client.invalidateQueries({ queryKey: ["account", path] });
                }}
              />
            ) : null}
          </>
        )}
      </Loadable>
    </div>
  );
}

/** /account/<general>[/<id>] and /account/<area>[/<section>[/<id>]]. */
export function AccountPath() {
  const { path } = useParams<{ path: string[] }>();
  const [first, second, third, extra] = path;
  const t = useT();
  const general = GENERAL.find((s) => s.slug === first);
  if (general) {
    if (third) notFound();
    const at = general.api ?? general.slug;
    return second ? <Detail path={at} route={general.slug} id={second} section={general} /> : <List path={at} route={general.slug} section={general} />;
  }
  const area = AREAS.find((a) => a.slug === first);
  if (!area || extra) notFound();
  if (!second)
    return (
      <div className="space-y-4">
        <h1 className="text-headline">{t(area.title)}</h1>
        {area.slug === "contractor" ? (
          <Link href="/field/contractor" className="block rounded-card bg-brand-tint p-4 font-medium text-brand-ink">
            {t("Open my jobs screen")}
          </Link>
        ) : null}
        {area.sections.map((s) => (
          <Link key={s.slug} href={`/account/${area.slug}/${s.slug}`} className="block rounded-card border border-line bg-surface p-4 font-medium hover:shadow-raised">
            {t(s.title)}
          </Link>
        ))}
      </div>
    );
  const section = area.sections.find((s) => s.slug === second);
  if (!section) notFound();
  const base = `${area.slug}/${section.slug}`;
  return third ? <Detail key={third} path={base} route={base} id={third} section={section} /> : <List key={base} path={base} route={base} section={section} />;
}

export function AccountShell({ children }: { children: React.ReactNode }) {
  // No session yet on the invitation screen, so no nav (it would ask who you are and leave).
  if (usePathname() === "/account/activate") return <>{children}</>;
  return (
    <Container className="grid gap-6 py-8 md:grid-cols-[13rem_1fr]">
      <aside className="min-w-0">
        <AccountNav />
      </aside>
      <div className="min-w-0">{children}</div>
    </Container>
  );
}
