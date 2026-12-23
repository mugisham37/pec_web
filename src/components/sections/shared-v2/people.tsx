"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AutoForm, type FieldSpec } from "@/components/blocks/auto-form";
import { PageHeader } from "@/components/blocks/entity-header";
import { Paged } from "@/components/blocks/loadable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Response } from "@/data/http/api-types";
import { http, type Page } from "@/data/http/client";
import { Grid, Panel, Run, Show, day, post, when } from "./kit";

const ROLES = ["tenant", "landlord", "buyer", "customer", "business-customer", "supplier", "contractor", "artist", "promoter", "sponsor", "vendor", "agent"] as const;

type Party = { id: string; name: string; kind: string; phone: string | null; email: string | null; tin: string | null; language: string; status: string; version: number; roles: string[] };
type Detail = Omit<Party, "roles"> & {
  roles: { role: string; status: string }[];
  contacts: { id: string; name: string; title: string | null; phone: string | null; email: string | null }[];
  addresses: { id: string; label: string; line: string; district: string | null }[];
  consents: { channel: string; purpose: string; granted: boolean; at: string; source: string }[];
  account: { status: string; invitedAt: string | null; lastSignInAt: string | null } | null;
};
type DataRequest = { id: string; partyId: string; partyName: string; kind: "export" | "erasure"; status: string; reason: string; createdAt: string; decisionNote: string | null; error: string | null };

const FIELDS: FieldSpec[] = [
  { name: "name", label: "Full name or company name", required: true },
  { name: "kind", label: "Type", type: "select", required: true, defaultValue: "person", options: ["person", "company"] },
  { name: "role", label: "Role", type: "select", required: true, options: ROLES },
  { name: "phone", label: "Phone", type: "tel" },
  { name: "email", label: "Email", type: "email" },
  { name: "tin", label: "TIN" },
];

export function PeopleList() {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-5">
      <PageHeader
        title="People"
        description="Everyone PEC deals with, one record each."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/people/duplicates">Duplicates</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/people/requests">Data requests</Link>
            </Button>
            <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
              {adding ? "Cancel" : "Add person"}
            </Button>
          </>
        }
      />
      {adding ? (
        <Panel>
          <AutoForm
            fields={FIELDS}
            submit="Add person"
            onSubmit={async ({ role: r, phone, email, tin, ...v }) => {
              await post("/parties", { ...v, roles: [r], phone: phone || null, email: email || null, tin: tin || null });
              setAdding(false);
            }}
          />
        </Panel>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Input type="search" aria-label="Search by name, TIN, full phone or email" placeholder="Name, TIN, phone or email" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className="h-9 rounded-control border border-input bg-surface px-3 text-sm">
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      <Panel>
        <Paged
          queryKey={["server", "/parties", q, role]}
          load={async (cursor) => (await http.get<Page<Party>>("/parties", { params: { cursor, q: q || undefined, role: role || undefined } })).data}
          empty={{ title: q || role ? "Nobody matches" : "No people yet", description: "Add someone, or import from a spreadsheet." }}
        >
          {(items) => (
            <Grid
              head={["Name", "Phone", "Email", "Roles"]}
              empty=""
              rows={items.map((p) => ({
                key: p.id,
                cells: [
                  <Link key="n" href={`/people/${p.id}`} className="font-medium text-brand-ink">
                    {p.name}
                  </Link>,
                  p.phone ?? "–",
                  p.email ?? "–",
                  <span key="r" className="flex flex-wrap gap-1">
                    {p.roles.map((r) => (
                      <Badge key={r} variant="neutral">
                        {r}
                      </Badge>
                    ))}
                  </span>,
                ],
              }))}
            />
          )}
        </Paged>
      </Panel>
    </div>
  );
}

const TABS = ["Overview", "Roles", "Activity", "Money", "Documents", "Work", "Consent"] as const;
type Item = { id: string; kind: string; at: string; title: string; detail?: string };
const KINDS: Partial<Record<(typeof TABS)[number], string[]>> = { Money: ["payment"], Documents: ["document", "signature"], Work: ["work"] };

export function PartyRecord() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const url = `/parties/${id}`;
  return (
    <Show<Detail> url={url}>
      {(p) => (
        <div className="space-y-5">
          <PageHeader
            back={{ href: "/people", label: "People" }}
            title={p.name}
            description={[p.kind, p.status, p.phone, p.email].filter(Boolean).join(" · ")}
            actions={
              p.status === "active" ? (
                <>
                  <Run label="Invite to account" run={() => post(`${url}/invite`)} done="Invitation sent" />
                  <Run label="Ask for data export" run={() => post(`${url}/data-requests`, { kind: "export", reason: "Asked at the office" })} done="Sent for approval" />
                  <Run label="Ask for erasure" run={() => post(`${url}/data-requests`, { kind: "erasure", reason: "Asked at the office" })} done="Sent for approval" />
                </>
              ) : null
            }
          />
          <div role="tablist" aria-label="Record" className="flex gap-1 overflow-x-auto border-b border-line">
            {TABS.map((t) => (
              <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)} className="border-b-2 border-transparent px-3 py-2 text-sm font-medium text-ink-3 aria-selected:border-brand aria-selected:text-brand-ink">
                {t}
              </button>
            ))}
          </div>
          {tab === "Overview" ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Details">
                <AutoForm
                  key={p.version}
                  fields={[
                    { name: "name", label: "Name", required: true, defaultValue: p.name },
                    { name: "phone", label: "Phone", type: "tel", defaultValue: p.phone ?? undefined },
                    { name: "email", label: "Email", type: "email", defaultValue: p.email ?? undefined },
                    { name: "tin", label: "TIN", defaultValue: p.tin ?? undefined },
                    { name: "language", label: "Language", type: "select", required: true, defaultValue: p.language, options: ["en", "rw", "fr"] },
                  ]}
                  submit="Save"
                  onSubmit={async ({ name, phone, email, tin, language }) => {
                    await http.patch(url, { name, language, phone: phone || null, email: email || null, tin: tin || null }, { headers: { "If-Match": String(p.version) } });
                  }}
                />
              </Panel>
              <Panel title="Contacts and addresses">
                <p className="mb-2 text-sm text-ink-4">
                  Account: {p.account ? `${p.account.status}, last sign-in ${when(p.account.lastSignInAt)}` : "not invited"}
                </p>
                <Grid head={["Name", "Phone", "Email"]} empty="No contact people." rows={p.contacts.map((c) => ({ key: c.id, cells: [c.name, c.phone ?? "–", c.email ?? "–"] }))} />
                <Grid head={["Address", "Details"]} empty="No addresses." rows={p.addresses.map((a) => ({ key: a.id, cells: [a.label, [a.line, a.district].filter(Boolean).join(", ")] }))} />
              </Panel>
              <PaymentMethods url={url} />
            </div>
          ) : tab === "Roles" ? (
            <Panel title="Roles">
              <Grid
                head={["Role", "Status", ""]}
                empty="No roles."
                rows={p.roles.map((r) => ({
                  key: r.role,
                  cells: [r.role, r.status, r.status === "active" ? <Run key="x" label="Remove" run={() => http.delete(`${url}/roles/${r.role}`)} /> : <Run key="y" label="Restore" run={() => post(`${url}/roles`, { role: r.role })} />],
                }))}
              />
              <AutoForm className="mt-4 max-w-xs" fields={[{ name: "role", label: "Add role", type: "select", required: true, options: ROLES }]} submit="Add" onSubmit={(v, key) => post(`${url}/roles`, v, key)} />
            </Panel>
          ) : tab === "Consent" ? (
            <Panel title="Consent">
              <Grid head={["Channel", "For", "Allowed", "Changed", "From"]} empty="No consent recorded." rows={p.consents.map((c) => ({ key: c.channel + c.purpose, cells: [c.channel, c.purpose, c.granted ? "Yes" : "No", day(c.at), c.source] }))} />
            </Panel>
          ) : (
            <Panel title={tab}>
              <Show<{ items: Item[] }> url={`${url}/timeline`}>
                {({ items }) => (
                  <Grid
                    head={["When", "What", "", "Details"]}
                    empty="Nothing yet."
                    rows={items.filter((i) => KINDS[tab]?.includes(i.kind) ?? true).map((i) => ({ key: i.kind + i.id, cells: [when(i.at), i.title, <Badge key="k" variant="neutral">{i.kind}</Badge>, i.detail ?? ""] }))}
                  />
                )}
              </Show>
            </Panel>
          )}
        </div>
      )}
    </Show>
  );
}

export function Duplicates() {
  return (
    <div className="space-y-5">
      <PageHeader back={{ href: "/people", label: "People" }} title="Possible duplicates" description="Records sharing a phone, email or TIN. Merging moves everything to the record you keep." />
      <Show<{ items: { on: string; parties: Party[] }[] }> url="/parties/duplicates">
        {({ items }) =>
          items.length ? (
            items.map((g) => (
              <Panel key={g.parties.map((p) => p.id).join()} title={`Same ${g.on}`}>
                <Grid
                  head={["Name", "Phone", "Email", "TIN", ""]}
                  empty=""
                  rows={g.parties.map((keep) => ({
                    key: keep.id,
                    cells: [
                      keep.name,
                      keep.phone ?? "–",
                      keep.email ?? "–",
                      keep.tin ?? "–",
                      <Run
                        key="m"
                        label="Keep this one"
                        done="Merged"
                        run={async () => {
                          if (!confirm(`Merge the other record(s) into ${keep.name}? This can't be undone.`)) throw new Error("Nothing was merged.");
                          for (const dup of g.parties) if (dup.id !== keep.id) await post("/parties/merge", { survivorId: keep.id, duplicateId: dup.id, reason: `Same ${g.on}` });
                        }}
                      />,
                    ],
                  }))}
                />
              </Panel>
            ))
          ) : (
            <Panel>
              <p className="text-sm text-ink-4">No duplicates found.</p>
            </Panel>
          )
        }
      </Show>
    </div>
  );
}

export function DataRequests() {
  return (
    <div className="space-y-5">
      <PageHeader back={{ href: "/people", label: "People" }} title="Data requests" description="Exports and erasures run only after a second person approves." />
      <Panel>
        <Show<{ items: DataRequest[] }> url="/parties/data-requests">
          {({ items }) => (
            <Grid
              head={["Asked", "Person", "Kind", "Reason", "Status", ""]}
              empty="No requests."
              rows={items.map((r) => ({
                key: r.id,
                cells: [
                  day(r.createdAt),
                  <Link key="p" href={`/people/${r.partyId}`} className="text-brand-ink">
                    {r.partyName}
                  </Link>,
                  r.kind,
                  r.reason,
                  r.error ? `${r.status}: ${r.error}` : r.status,
                  <span key="a" className="flex flex-wrap gap-1">
                    {r.status === "requested" || r.status === "failed" ? <Run label="Approve" run={() => post(`/parties/data-requests/${r.id}/decide`, { approve: true })} done="Approved" /> : null}
                    {r.status === "requested" ? (
                      <Run
                        label="Refuse"
                        run={async () => {
                          const note = prompt("Why is it refused?");
                          if (!note) throw new Error("A reason is needed.");
                          await post(`/parties/data-requests/${r.id}/decide`, { approve: false, note });
                        }}
                      />
                    ) : null}
                    {r.status === "done" && r.kind === "export" ? (
                      <Button size="sm" variant="outline" asChild>
                        <a href={`/api/v1/parties/data-requests/${r.id}/download`} download={`data-${r.id}.json`}>
                          Download
                        </a>
                      </Button>
                    ) : null}
                  </span>,
                ],
              }))}
            />
          )}
        </Show>
      </Panel>
    </div>
  );
}

function PaymentMethods({ url }: { url: string }) {
  return (
    <Panel title="Payment methods">
      <Show<Response<"/api/v1/parties/{partyId}/payment-methods", "get">> url={`${url}/payment-methods`}>
        {({ items }) => (
          <Grid
            head={["Type", "Ends in", ""]}
            empty="Nothing saved. A requisition or payout can then be paid without typing a number."
            rows={items.map((m) => ({ key: m.id, cells: [m.bank ?? m.kind, `··${m.last4}`, <Run key="r" label="Remove" run={() => http.delete(`${url}/payment-methods/${m.id}`)} />] }))}
          />
        )}
      </Show>
      <AutoForm
        className="mt-4 max-w-xs"
        fields={[
          { name: "kind", label: "Type", type: "select", required: true, defaultValue: "momo", options: ["momo", "airtel", "bank"] },
          { name: "number", label: "Phone or account number", required: true },
          { name: "bank", label: "Bank name (bank accounts only)" },
        ]}
        submit="Save"
        onSubmit={({ kind, number, bank }, key) => post(`${url}/payment-methods`, { kind, number, bank: bank || undefined }, key)}
      />
    </Panel>
  );
}
