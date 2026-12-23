"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "@/components/auth/session";
import { AutoForm } from "@/components/blocks/auto-form";
import { PageHeader } from "@/components/blocks/entity-header";
import { Paged } from "@/components/blocks/loadable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { http, type Page } from "@/data/http/client";
import { Panel, Run, Show, post, when } from "./kit";

const TEAMS = ["admin", "real-estate", "events", "ecommerce", "finance"] as const;
type Ticket = { id: string; ref: string; subject: string; body: string; team: string; status: string; priority: string; slaDueAt: string; createdAt: string; channel: string; contactName: string | null; assigneeUserId: string | null };
type Full = Ticket & { assigneeName: string | null; contactEmail: string | null; contactPhone: string | null; rating: number | null; ratingComment: string | null; replies: { id: string; fromStaff: boolean; body: string; createdAt: string }[] };

/** Time left on the service level; red once it has passed. */
function Sla({ t }: { t: Ticket }) {
  const [now] = useState(() => Date.now());
  if (t.status === "done" || t.status === "cancelled") return <Badge variant="neutral">{t.status}</Badge>;
  const hours = Math.round((Date.parse(t.slaDueAt) - now) / 3_600_000);
  return <span className={hours < 0 ? "font-medium text-danger" : "text-ink-4"}>{hours < 0 ? `${-hours} h late` : `${hours} h left`}</span>;
}

export function SupportDesk() {
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(useSearchParams().get("ticket") ?? "");
  const [adding, setAdding] = useState(false);
  const select = "h-9 rounded-control border border-input bg-surface px-3 text-sm";
  return (
    <div className="space-y-5">
      <PageHeader
        title="Support"
        description="Requests from the website, accounts and the office."
        actions={
          <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
            {adding ? "Cancel" : "Log a request"}
          </Button>
        }
      />
      {adding ? (
        <Panel>
          <AutoForm
            fields={[
              { name: "subject", label: "Subject", required: true },
              { name: "body", label: "What happened?", type: "textarea", required: true },
              { name: "team", label: "Team", type: "select", required: true, defaultValue: "admin", options: TEAMS },
              { name: "priority", label: "Priority", type: "select", required: true, defaultValue: "medium", options: ["low", "medium", "high", "urgent"] },
              { name: "channel", label: "How it came in", type: "select", required: true, defaultValue: "phone", options: ["phone", "walk-in", "email", "whatsapp"] },
            ]}
            submit="Log request"
            onSubmit={async (v, key) => {
              await post("/support-tickets", v, key);
              setAdding(false);
            }}
          />
        </Panel>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <select aria-label="Team" className={select} value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">All teams</option>
          {TEAMS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Status" className={select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {["open", "assigned", "in-progress", "blocked", "done", "cancelled"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="Queue">
          <Paged
            queryKey={["server", "/support-tickets", team, status]}
            load={async (cursor) => (await http.get<Page<Ticket>>("/support-tickets", { params: { cursor, team: team || undefined, status: status || undefined } })).data}
            empty={{ title: "The queue is empty" }}
          >
            {(items) => (
              <ul className="divide-y divide-divider">
                {items.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => setSelected(t.id)} aria-current={selected === t.id} className="flex w-full items-start justify-between gap-3 p-2 text-left hover:bg-subtle aria-current:bg-brand-tint">
                      <span>
                        <span className="block font-medium">{t.subject}</span>
                        <span className="text-xs text-ink-4">
                          {t.ref} · {t.team} · {t.priority}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs">
                        <Sla t={t} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Paged>
        </Panel>
        {selected ? <Conversation key={selected} id={selected} /> : <Panel>Pick a request to read and answer it.</Panel>}
      </div>
    </div>
  );
}

function Conversation({ id }: { id: string }) {
  const { user } = useSession();
  const url = `/support-tickets/${id}`;
  return (
    <Show<Full> url={url}>
      {(t) => (
        <Panel
          title={`${t.ref} · ${t.subject}`}
          actions={
            <>
              {user && t.assigneeUserId !== user.id ? <Run label="Assign to me" run={() => post(`${url}/assign`, { assigneeUserId: user.id })} /> : null}
              {t.status === "done" ? <Run label="Reopen" run={() => post(`${url}/status`, { status: "open" })} /> : <Run label="Close" run={() => post(`${url}/status`, { status: "done" })} done="Closed. The person can now rate it." />}
            </>
          }
        >
          <p className="text-sm text-ink-4">
            {[t.contactName, t.contactEmail, t.contactPhone, t.channel, t.assigneeName ? `with ${t.assigneeName}` : "unassigned"].filter(Boolean).join(" · ")} · <Sla t={t} />
          </p>
          {t.rating ? (
            <p className="mt-1 text-sm">
              Rated {t.rating}/5 {t.ratingComment}
            </p>
          ) : null}
          <ol className="my-3 space-y-2">
            {[{ id: "first", fromStaff: false, body: t.body, createdAt: t.createdAt }, ...t.replies].map((r) => (
              <li key={r.id} className={r.fromStaff ? "ml-8 rounded-card bg-brand-tint p-3" : "mr-8 rounded-card bg-sunken p-3"}>
                <p className="text-sm whitespace-pre-wrap">{r.body}</p>
                <p className="mt-1 text-xs text-ink-4">
                  {r.fromStaff ? "PEC" : "Requester"} · {when(r.createdAt)}
                </p>
              </li>
            ))}
          </ol>
          <AutoForm fields={[{ name: "body", label: "Reply (sent by SMS and email)", type: "textarea", required: true }]} submit="Send reply" onSubmit={(v, key) => post(`${url}/reply`, v, key)} />
        </Panel>
      )}
    </Show>
  );
}
