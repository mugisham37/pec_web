"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable, Paged } from "@/components/blocks/loadable";
import { EmptyState } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/identity";
import { authApi } from "@/data/api";
import { http } from "@/data/http/client";
import * as api from "@/data/platform";
import { formatDate } from "@/lib/format";
import { publicPath } from "@/lib/hosts";
import { cn } from "@/lib/utils";

const NAV = [
  ["/companies", "Companies"],
  ["/providers", "Providers"],
  ["/billing", "Billing"],
  ["/users", "Platform users"],
  ["/audit", "Audit"],
  ["/health", "System health"],
  ["/announcements", "Announcements"],
];

export function AdminNav() {
  const path = publicPath(usePathname());
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        <Logo />
        <span className="eyebrow">Platform</span>
        <nav aria-label="Platform" className="flex flex-1 gap-1 overflow-x-auto">
          {NAV.map(([href, label]) => (
            <Link key={href} href={href!} aria-current={path.startsWith(href!) ? "page" : undefined} className={cn("rounded-control px-3 py-1.5 text-sm font-medium whitespace-nowrap text-ink-3", path.startsWith(href!) && "bg-brand-tint text-brand-ink")}>
              {label}
            </Link>
          ))}
        </nav>
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            await http.post("/auth/sign-out");
            location.assign("/sign-in");
          }}
        >
          Sign out
        </Button>
      </div>
    </header>
  );
}

/** S150: the staff auth API with a platform user; 2-step is required. */
export function AdminSignIn() {
  const enter = (to: string) => {
    // Enrolment lives in the console; an account without 2-step cannot use platform routes.
    if (to.startsWith("/profile/security")) throw new Error("Set up 2-step verification in the console first, then sign in here.");
    location.assign("/companies");
  };
  const client = useQueryClient();
  const step = useQuery({ queryKey: ["admin", "2fa"], queryFn: authApi.pendingSignIn, staleTime: Infinity, retry: false });
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <Logo />
      <h1 className="text-headline my-6">{step.data ? "Verification code" : "Platform sign in"}</h1>
      {step.data ? (
        <AutoForm
          key="code"
          fields={[{ name: "code", label: "6-digit code", required: true }]}
          submit="Verify"
          onSubmit={async (v) => {
            const r = await authApi.verifyCode(v.code!.trim(), false);
            if (r.status !== "ok") throw new Error(r.status === "expired" ? "The sign-in expired. Reload and start again." : "That code is not right.");
            enter(r.to);
          }}
        />
      ) : (
        <AutoForm
          key="password"
          fields={[{ name: "email", label: "Email", type: "email", required: true }, { name: "password", label: "Password", type: "password", required: true }]}
          submit="Sign in"
          onSubmit={async (v) => {
            const r = await authApi.signIn(v.email!, v.password!, false, "/companies");
            if (r.status === "verify") return client.invalidateQueries({ queryKey: ["admin", "2fa"] });
            if (r.status !== "ok") throw new Error(r.status === "locked" ? "Too many tries. Wait and try again." : r.status === "deactivated" ? "This account is deactivated." : "Email or password is not right.");
            enter(r.to);
          }}
        />
      )}
    </main>
  );
}

const Panel = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-card border border-line bg-surface p-4">
    <h2 className="mb-3 font-semibold">{title}</h2>
    {children}
  </section>
);
const Rows = ({ children }: { children: React.ReactNode }) => <ul className="divide-y divide-divider rounded-card border border-line bg-surface">{children}</ul>;
const Page = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-5">
    <h1 className="text-headline">{title}</h1>
    {children}
  </div>
);

export function Companies() {
  return (
    <Page title="Companies">
      <Paged queryKey={["admin", "companies"]} load={api.companies} empty={{ title: "No companies yet", description: "Create the first one below." }}>
        {(rows) => (
          <Rows>
            {rows.map((c) => (
              <li key={c.id}>
                <Link href={`/companies/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-subtle">
                  <span className="font-medium">{c.name} <span className="text-ink-4">/{c.slug}</span></span>
                  <span className="flex items-center gap-2 text-sm text-ink-4">
                    {c.plan} · {c.modules?.join(", ") || "no modules"}
                    <Badge variant={c.status === "active" ? "success" : "warning"}>{c.status}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </Rows>
        )}
      </Paged>
      <Panel title="New company">
        <AutoForm
          className="max-w-md"
          fields={[{ name: "name", label: "Company name", required: true }, { name: "slug", label: "Short name (lowercase, hyphens)", required: true }, { name: "tin", label: "TIN (9 digits)", required: true }, { name: "ownerName", label: "Owner's first and last name", required: true }, { name: "ownerEmail", label: "Owner's email", type: "email", required: true }]}
          submit="Create and invite owner"
          onSubmit={async (v) => {
            await api.createCompany({ name: v.name!, slug: v.slug!, tin: v.tin!, owner: { name: v.ownerName!, email: v.ownerEmail! } });
            toast.success("Company created");
          }}
        />
      </Panel>
    </Page>
  );
}

const MODULE_LABELS = { "real-estate": "Real estate", events: "Events", ecommerce: "Shop" };

export function CompanyDetail() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ["admin", "company", id], queryFn: () => api.company(id) });
  const admins = useQuery({ queryKey: ["admin", "company", id, "admins"], queryFn: () => api.admins(id) });
  return (
    <Loadable q={q}>
      {(c) => (
        <Page title={c.name}>
          <p className="text-sm text-ink-3">/{c.slug} · {c.status} · {c.plan} plan · created {formatDate(c.createdAt, "long")}</p>
          <Panel title="Usage and health">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {Object.entries({
                ...c.usage,
                "active users": c.health.activeUsers,
                "open sessions": c.health.openSessions,
                "failed provider calls (24h)": c.health.failedProviderCalls24h,
                "audit events queued": c.health.queuedAuditEvents,
              }).map(([name, n]) => (
                <div key={name}>
                  <dt className="text-ink-4 capitalize">{name}</dt>
                  <dd className="font-semibold tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-ink-4">Last sign-in: {c.health.lastLoginAt ? formatDate(c.health.lastLoginAt, "datetime") : "never"}</p>
          </Panel>
          <Panel title="Users">
            <Paged queryKey={["admin", "company", id, "users"]} load={(cursor) => api.companyUsers(id, cursor)} empty={{ title: "No users" }}>
              {(list) => (
                <ul className="divide-y divide-divider">
                  {list.map((u) => (
                    <li key={u.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                      <span>{u.name} · {u.email}</span>
                      <span className="text-ink-4">{u.role} · {u.status} · 2-step {u.mfa ? "on" : "off"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Paged>
          </Panel>
          <Panel title="Administrators">
            <Loadable q={admins} rows={1}>
              {(list) => (
                <ul className="divide-y divide-divider">
                  {list.map((a) => (
                    <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                      <span>{a.name} · {a.email}</span>
                      <span className="text-ink-4">{a.role} · {a.status} · 2-step {a.mfa ? "on" : "off"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Loadable>
          </Panel>
          <Panel title="Start a support session">
            <p className="mb-3 text-sm text-ink-3">Recorded in the company&apos;s audit log. Then open the console signed in with this same account.</p>
            <AutoForm
              className="max-w-md"
              fields={[{ name: "reason", label: "Reason (10 characters or more)", type: "textarea", required: true }, { name: "write", label: "Allow changes (read-only otherwise)", type: "checkbox" }]}
              submit="Start session"
              onSubmit={async (v) => {
                await api.startSupport(id, v.reason!, !v.write);
                toast.success("Support session started");
              }}
            />
            <Button
              variant="outline"
              className="mt-3"
              onClick={() => api.endSupport().then(() => toast.success("Support session ended"), (e: Error) => toast.error(e.message))}
            >
              End my session
            </Button>
          </Panel>
          <Panel title="Modules and plan">
            <AutoForm
              key={`${c.modules?.join()}-${c.plan}`}
              className="max-w-md"
              fields={[
                ...api.MODULES.map((name) => ({ name, label: MODULE_LABELS[name], type: "checkbox" as const, defaultValue: c.modules?.includes(name) ? "yes" : undefined })),
                { name: "plan", label: "Plan", type: "select" as const, required: true, options: ["standard", "trial", "enterprise"], defaultValue: c.plan },
              ]}
              submit="Save"
              onSubmit={async (v) => {
                await api.setModules(id, api.MODULES.filter((m) => v[m]), v.plan);
                toast.success("Saved. Switched-off modules stop answering within seconds.");
              }}
            />
          </Panel>
          {c.status !== "archived" ? (
            <Panel title="Status">
              <AutoForm
                key={c.status}
                className="max-w-md"
                fields={[{ name: "status", label: "Set status", type: "select", required: true, options: ["active", "suspended", "archived"].filter((s) => s !== c.status) }, { name: "reason", label: "Reason", type: "textarea", required: true }]}
                submit="Change status"
                onSubmit={async (v) => {
                  await api.setCompanyStatus(id, v.status as api.Company["status"], v.reason!);
                  toast.success("Status changed");
                }}
              />
            </Panel>
          ) : null}
        </Page>
      )}
    </Loadable>
  );
}

/** Which provider does what (server: providers/provider.types.ts). */
const OFFERS = ["momo:mobile-money", "airtel:mobile-money", "flutterwave:card", "rra:fiscal", "rra:tin", "pindo:sms", "africastalking:sms", "whatsapp:whatsapp", "smtp:email", "resend:email"];

/** S153: settings are per company. */
export function Providers() {
  const [companyId, setCompany] = useState("");
  const companies = useQuery({ queryKey: ["admin", "companies", "all"], queryFn: () => api.companies() });
  return (
    <Page title="Providers">
      <Loadable q={companies} rows={1}>
        {(page) => (
          <label className="block max-w-md space-y-1.5 text-sm font-medium">
            Company
            <select value={companyId} onChange={(e) => setCompany(e.target.value)} className="h-9 w-full rounded-control border border-input bg-surface px-3">
              <option value="">Choose…</option>
              {page.items.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}
      </Loadable>
      {companyId ? <CompanyProviders key={companyId} companyId={companyId} /> : <EmptyState title="Choose a company" />}
    </Page>
  );
}

function CompanyProviders({ companyId }: { companyId: string }) {
  const q = useQuery({ queryKey: ["admin", "providers", companyId], queryFn: () => api.providers(companyId) });
  const calls = useQuery({ queryKey: ["admin", "provider-calls", companyId], queryFn: () => api.providerCalls(companyId) });
  return (
    <>
      <Loadable q={q}>
        {(list) =>
          list.length ? (
            <Rows>
              {list.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <span>
                    <span className="font-medium">{p.provider} · {p.capability}</span>
                    <span className="block text-sm text-ink-4">{p.mode} · {p.enabled ? "on" : "off"} · keys set: {p.credentialKeys.join(", ") || "none"}</span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => api.testProvider(p).then((r) => (r.ok ? toast.success(`Working (${r.mode})`) : toast.error(r.error ?? "Test failed")), (e: Error) => toast.error(e.message))}
                  >
                    Test
                  </Button>
                </li>
              ))}
            </Rows>
          ) : (
            <EmptyState title="No providers configured" description="Every provider runs on its simulator until it is set up." />
          )
        }
      </Loadable>
      <Panel title="Add or update">
        <AutoForm
          className="max-w-md"
          fields={[
            { name: "offer", label: "Provider", type: "select", required: true, options: OFFERS },
            { name: "mode", label: "Mode", type: "select", required: true, options: ["sim", "sandbox", "live"] },
            { name: "off", label: "Switch this provider off", type: "checkbox" },
            { name: "credentials", label: "Credentials, one per line as name=value", type: "textarea", hint: "Write-only. Leave empty to keep what is saved; otherwise enter all of them. SMS: token (Pindo) or username and apiKey; optional sender. WhatsApp: token, phoneNumberId. SMTP: host, port, user, password, from. Resend: apiKey, from." },
          ]}
          submit="Save"
          onSubmit={async (v) => {
            const [provider, capability] = v.offer!.split(":") as [string, api.Capability];
            const pairs = v.credentials!.split("\n").map((l) => l.trim()).filter(Boolean);
            if (pairs.some((l) => l.indexOf("=") < 1)) throw new Error("Each credential line needs name=value.");
            const credentials = pairs.length ? Object.fromEntries(pairs.map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])) : undefined;
            await api.saveProvider({ companyId, provider, capability, mode: v.mode!, enabled: !v.off, credentials });
            toast.success("Saved");
          }}
        />
      </Panel>
      <Panel title="Recent calls">
        <Loadable q={calls} rows={1}>
          {(list) =>
            list.length ? (
              <ul className="divide-y divide-divider text-sm">
                {list.map((c) => (
                  <li key={c.id} className="py-1.5">{c.createdAt ? formatDate(c.createdAt, "datetime") : ""} · {c.provider} {c.operation} · {c.status}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-4">No calls yet.</p>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}

export function PlatformUsers() {
  return (
    <Page title="Platform users">
      <Paged queryKey={["admin", "users"]} load={api.users} empty={{ title: "No platform users" }}>
        {(rows) => (
          <Rows>
            {rows.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span>
                  <span className="font-medium">{u.name}</span>
                  <span className="block text-sm text-ink-4">{u.email} · {u.role} · {u.status}{u.lastLoginAt ? ` · last seen ${formatDate(u.lastLoginAt, "datetime")}` : ""}</span>
                </span>
                <span className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => api.setUserRole(u.id, u.role === "platform-owner" ? "platform-support" : "platform-owner").catch((e: Error) => toast.error(e.message))}>
                    {u.role === "platform-owner" ? "Make support" : "Make owner"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => api.setUserStatus(u.id, u.status === "suspended" ? "active" : "suspended").catch((e: Error) => toast.error(e.message))}>
                    {u.status === "suspended" ? "Reactivate" : "Suspend"}
                  </Button>
                </span>
              </li>
            ))}
          </Rows>
        )}
      </Paged>
      <Panel title="Invite">
        <AutoForm
          className="max-w-md"
          fields={[{ name: "name", label: "First and last name", required: true }, { name: "email", label: "Email", type: "email", required: true }, { name: "role", label: "Role", type: "select", required: true, options: ["platform-support", "platform-owner"] }]}
          submit="Send invite"
          onSubmit={async (v) => {
            await api.inviteUser({ name: v.name!, email: v.email!, role: v.role as "platform-owner" | "platform-support" });
            toast.success("Invite sent");
          }}
        />
      </Panel>
    </Page>
  );
}

export function PlatformAudit() {
  return (
    <Page title="Platform audit">
      <Button
        variant="outline"
        size="sm"
        onClick={() => api.verifyAudit().then((r) => (r.ok ? toast.success(`Chain intact (${r.count} entries)`) : toast.error(`Chain broken at entry ${r.brokenAt}`)), (e: Error) => toast.error(e.message))}
      >
        Verify chain
      </Button>
      <Paged queryKey={["admin", "audit"]} load={api.audit} empty={{ title: "Nothing recorded yet" }}>
        {(rows) => (
          <Rows>
            {rows.map((r) => (
              <li key={r.id} className="p-3 text-sm">
                <span className="text-ink-4">{formatDate(r.at, "datetime")}</span> · {r.actor} · <strong>{r.action}</strong> {r.entity} · {r.summary}
                {r.company ? ` · ${r.company}` : ""}
                {r.reason ? <span className="block text-ink-3">{r.reason}</span> : null}
              </li>
            ))}
          </Rows>
        )}
      </Paged>
    </Page>
  );
}

export function Health() {
  const live = useQuery({ queryKey: ["admin", "health"], queryFn: () => api.probe("health"), refetchInterval: 15_000 });
  const ready = useQuery({ queryKey: ["admin", "ready"], queryFn: () => api.probe("ready"), refetchInterval: 15_000 });
  const system = useQuery({ queryKey: ["admin", "system"], queryFn: api.system, refetchInterval: 15_000, retry: false });
  return (
    <Page title="System health">
      <Panel title="API">
        <Loadable q={live} rows={1}>{(h) => <p>Process: <Badge variant={h.status === "ok" ? "success" : "danger"}>{h.status}</Badge></p>}</Loadable>
        <Loadable q={ready} rows={1}>
          {(h) => (
            <ul className="mt-2 space-y-1">
              {Object.entries(h.details ?? { dependencies: h }).map(([name, d]) => (
                <li key={name}>{name}: <Badge variant={d.status === "up" || d.status === "ok" ? "success" : "danger"}>{d.status}</Badge></li>
              ))}
            </ul>
          )}
        </Loadable>
      </Panel>
      <Panel title="Worker, queues and errors">
        <Loadable q={system} rows={1}>
          {(s) => (
            <>
              <ul className="mb-3 space-y-1 text-sm">
                <li>
                  Worker: <Badge variant={s.worker.up ? "success" : "danger"}>{s.worker.up ? "running" : "not seen"}</Badge>
                </li>
                <li>
                  Server errors, last {s.api.windowSeconds / 60} minutes (this API process): {s.api.errors} of {s.api.requests} requests ({(s.api.errorRate * 100).toFixed(1)}%)
                </li>
                <li>
                  Outbox lag {s.outboxLagSeconds}s · dead letters {s.deadLetters} · audit events waiting {s.auditBacklog}
                </li>
                <li>
                  API up {Math.floor(s.api.uptimeSeconds / 3600)}h {Math.floor((s.api.uptimeSeconds % 3600) / 60)}m · {s.api.memoryMb} MB
                </li>
              </ul>
              <table className="w-full text-left text-sm">
                <thead><tr><th>Queue</th><th>Waiting</th><th>Active</th><th>Delayed</th><th>Failed</th></tr></thead>
                <tbody>
                  {s.queues.map((r) => (
                    <tr key={r.name} className="border-t border-divider"><td>{r.name}</td><td>{r.waiting}</td><td>{r.active}</td><td>{r.delayed}</td><td>{r.failed}</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </Loadable>
      </Panel>
    </Page>
  );
}

const SURFACES = [["console", "Show in the staff console"], ["site", "Show on the public site"], ["account", "Show in customer accounts"]] as const;

export function Announcements() {
  const q = useQuery({ queryKey: ["admin", "announcements"], queryFn: api.announcements });
  return (
    <Page title="Announcements">
      <Loadable q={q}>
        {(list) =>
          list.length ? (
            <Rows>
              {list.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 p-4">
                  <span>
                    <Badge variant={a.level === "warning" ? "warning" : "info"}>{a.level}</Badge> {a.message}
                    <span className="block text-sm text-ink-4">
                      {a.surfaces?.join(", ")}
                      {a.startsAt ? ` · from ${formatDate(a.startsAt, "datetime")}` : ""}
                      {a.endsAt ? ` · until ${formatDate(a.endsAt, "datetime")}` : ""}
                    </span>
                  </span>
                  <Button variant="destructive" size="sm" onClick={() => api.removeAnnouncement(a.id).catch((e: Error) => toast.error(e.message))}>Remove</Button>
                </li>
              ))}
            </Rows>
          ) : (
            <EmptyState title="No announcements" />
          )
        }
      </Loadable>
      <Panel title="New announcement">
        <AutoForm
          className="max-w-md"
          fields={[{ name: "message", label: "Message", type: "textarea", required: true }, { name: "level", label: "Level", type: "select", required: true, options: ["info", "warning"] }, { name: "startsAt", label: "From", type: "date" }, { name: "endsAt", label: "Until", type: "date" }, ...SURFACES.map(([name, label]) => ({ name, label, type: "checkbox" as const, defaultValue: "yes" }))]}
          submit="Publish"
          onSubmit={async (v) => {
            const surfaces = SURFACES.map(([name]) => name).filter((name) => v[name]);
            if (!surfaces.length) throw new Error("Choose where it shows.");
            await api.announce({ message: v.message!, level: v.level as "info" | "warning", surfaces, startsAt: v.startsAt || undefined, endsAt: v.endsAt || undefined });
            toast.success("Published");
          }}
        />
      </Panel>
    </Page>
  );
}
