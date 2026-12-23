"use client";

import Link from "next/link";
import { useState } from "react";
import { AutoForm } from "@/components/blocks/auto-form";
import { PageHeader } from "@/components/blocks/entity-header";
import { Paged } from "@/components/blocks/loadable";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { http, type Page } from "@/data/http/client";
import { Grid, Panel, Run, Show, post, when } from "./kit";

type Template = { id: string; eventKey: string; channel: string; language: string; subject: string; body: string; active: boolean; version: number };
type Data = { items: Template[]; eventKeys: string[]; defaults: Record<string, [string, string]> };

const variables = (text: string) => [...new Set([...text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]!))];
const select = "h-9 rounded-control border border-input bg-surface px-3 text-sm";

export function CommsTemplates() {
  const [eventKey, setEvent] = useState("rent.due");
  const [channel, setChannel] = useState("sms");
  const [language, setLanguage] = useState("en");
  return (
    <div className="space-y-5">
      <PageHeader
        back={{ href: "/settings", label: "Settings" }}
        title="Message templates"
        description="What people receive by SMS, email and WhatsApp."
        actions={
          <Button variant="outline" asChild>
            <Link href="/settings/comms/messages">Sent messages</Link>
          </Button>
        }
      />
      <Show<Data> url="/comms/templates">
        {(d) => {
          const own = d.items.find((t) => t.eventKey === eventKey && t.channel === channel && t.language === language);
          const builtIn = d.defaults[eventKey] ?? ["", ""];
          return (
            <>
              <div className="flex flex-wrap gap-2">
                <select aria-label="Message" className={select} value={eventKey} onChange={(e) => setEvent(e.target.value)}>
                  {d.eventKeys.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <select aria-label="Channel" className={select} value={channel} onChange={(e) => setChannel(e.target.value)}>
                  {["sms", "email", "whatsapp", "in-app"].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <select aria-label="Language" className={select} value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {["en", "rw", "fr"].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </div>
              <Editor key={`${eventKey}${channel}${language}${own?.version ?? 0}`} own={own} eventKey={eventKey} channel={channel} language={language} builtIn={builtIn} />
            </>
          );
        }}
      </Show>
    </div>
  );
}

function Editor({ own, eventKey, channel, language, builtIn }: { own?: Template; eventKey: string; channel: string; language: string; builtIn: [string, string] }) {
  const [subject, setSubject] = useState(own?.subject ?? (channel === "email" ? builtIn[0] : ""));
  const [body, setBody] = useState(own?.body ?? builtIn[1]);
  const names = variables(builtIn.join(" "));
  const sample = Object.fromEntries(names.map((n) => [n, `[${n}]`]));
  const preview = (s: string) => s.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, n: string) => sample[n] ?? "");
  const save = () =>
    own
      ? http.patch(`/comms/templates/${own.id}`, { subject, body }, { headers: { "If-Match": String(own.version) } })
      : post("/comms/templates", { eventKey, channel, language, subject, body });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        title={own ? "Your wording" : "Built-in wording"}
        actions={
          <>
            <Run label="Save" variant="default" done="Saved" run={save} />
            {own ? <Run label="Use built-in" run={() => http.delete(`/comms/templates/${own.id}`)} /> : null}
            {own ? <Run label={own.active ? "Switch off" : "Switch on"} run={() => http.patch(`/comms/templates/${own.id}`, { active: !own.active }, { headers: { "If-Match": String(own.version) } })} /> : null}
          </>
        }
      >
        {own && !own.active ? <p className="mb-2 text-sm text-danger">This message is switched off.</p> : null}
        <label className="block text-sm font-medium">
          Subject (email)
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
        </label>
        <label className="mt-3 block text-sm font-medium">
          Message
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={5000} />
        </label>
        <p className="mt-2 text-xs text-ink-4">Variables: {names.map((n) => `{{${n}}}`).join(" ") || "none"}</p>
      </Panel>
      <Panel title="Preview">
        {subject ? <p className="font-medium">{preview(subject)}</p> : null}
        <p className="mt-2 text-sm whitespace-pre-wrap">{preview(body)}</p>
        <p className="mt-2 text-xs text-ink-4">{preview(body).length} characters</p>
        {channel === "in-app" ? null : (
          <AutoForm
            className="mt-4"
            fields={[{ name: "to", label: channel === "email" ? "Send a test to (email)" : "Send a test to (phone)", type: channel === "email" ? "email" : "tel", required: true }]}
            submit="Send test"
            onSubmit={({ to }, key) => post("/comms/templates/test", { eventKey, channel, language, to, data: sample }, key)}
          >
            <p className="text-xs text-ink-4">The test sends the saved wording.</p>
          </AutoForm>
        )}
      </Panel>
    </div>
  );
}

type Message = { id: string; eventKey: string; channel: string; status: string; to: string | null; body: string; createdAt: string; error: string | null };

export function MessageLog() {
  return (
    <div className="space-y-5">
      <PageHeader back={{ href: "/settings/comms", label: "Message templates" }} title="Sent messages" />
      <Panel>
        <Paged queryKey={["server", "/comms/messages"]} load={async (cursor) => (await http.get<Page<Message>>("/comms/messages", { params: { cursor } })).data} empty={{ title: "Nothing sent yet" }}>
          {(items) => (
            <Grid
              head={["When", "Message", "To", "Status", "Text", ""]}
              empty=""
              rows={items.map((m) => ({
                key: m.id,
                cells: [when(m.createdAt), `${m.eventKey} · ${m.channel}`, m.to ?? "–", m.error ? `${m.status}: ${m.error}` : m.status, m.body, m.status === "failed" ? <Run key="r" label="Send again" run={() => post(`/comms/messages/${m.id}/resend`)} /> : null],
              }))}
            />
          )}
        </Paged>
      </Panel>
    </div>
  );
}
