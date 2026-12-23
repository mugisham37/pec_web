"use client";

/** S59 step 6 Invite people: repeatable rows + "Paste a list", validated and sent with the S54 invite logic. */

import { useOrgDb } from "@/data/api/org-db";
import { ClipboardListIcon, PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { peopleApi } from "@/data/api";
import {
  inviteErrors,
  needsDepartment,
  type InviteErrors,
  type InviteInput,
} from "@/data/api/people";
import type { OperatingDepartment, RoleSlug } from "@/domain/index";
import { ROLE_LABELS } from "@/domain/people";
import { errorText, notify } from "@/lib/feedback";
import { SetupFrame } from "./setup-frame";

const ROLES: RoleSlug[] = [
  "ceo",
  "finance-manager",
  "accountant",
  "department-manager",
  "department-staff",
  "door-staff",
];
const DEPTS: { value: OperatingDepartment; label: string }[] = [
  { value: "real-estate", label: "Real Estate" },
  { value: "events", label: "Events & Ticketing" },
  { value: "ecommerce", label: "E-commerce" },
];
type Row = InviteInput & { key: number };
let seq = 0;
const empty = (): Row => ({
  key: ++seq,
  name: "",
  email: "",
  role: "department-staff",
});

/** "Name, email, role" per line; role matched loosely against the role labels. */
export function parseInviteList(text: string): InviteInput[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.split(/[,;\t]/).map((x) => x.trim()))
    .filter((p) => p[0] && p[1])
    .map(([name, email, role = ""]) => {
      const r =
        ROLES.find(
          (k) =>
            ROLE_LABELS[k].toLowerCase() === role.toLowerCase() ||
            k === role.toLowerCase(),
        ) ??
        (/manager/i.test(role) ? "department-manager" : "department-staff");
      return { name: name!, email: email!, role: r };
    });
}

/** Errors per row, including duplicates inside the batch. */
export function batchErrors(
  rows: InviteInput[],
  users: Parameters<typeof inviteErrors>[1],
): InviteErrors[] {
  return rows.map((r, i) => {
    const e = inviteErrors(r, users);
    const email = r.email.trim().toLowerCase();
    if (
      !e.email &&
      email &&
      rows.findIndex((x) => x.email.trim().toLowerCase() === email) < i
    )
      e.email = "This email is already in the list";
    return e;
  });
}

export function InviteStep() {
  const db = useOrgDb();
  const [rows, setRows] = useState<Row[]>(() => [empty()]);
  const [paste, setPaste] = useState<string>();
  const [tried, setTried] = useState(false);
  const filled = rows.filter((r) => r.name.trim() || r.email.trim());
  const errs = batchErrors(rows, db.users);
  const set = (key: number, p: Partial<InviteInput>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const send = async () => {
    setTried(true);
    const bad = rows.some(
      (r, i) =>
        (r.name.trim() || r.email.trim()) && Object.keys(errs[i]!).length,
    );
    if (bad) return false;
    let sent = 0;
    for (const r of filled) {
      try {
        await peopleApi.inviteUser({
          ...r,
          department: needsDepartment(r.role) ? r.department : undefined,
        });
        sent++;
      } catch (e) {
        notify.warning(`Invite to ${r.email} not sent`, { description: errorText(e) });
      }
    }
    if (sent) notify.success(`${sent} invite${sent === 1 ? "" : "s"} sent`);
  };

  return (
    <SetupFrame
      step="invite"
      title="Invite your team"
      description="They get an email to set a password. Invites last 7 days; you can resend from Users."
      onContinue={send}
      continueLabel={
        filled.length
          ? `Send ${filled.length} invite${filled.length === 1 ? "" : "s"} & finish`
          : "Finish setup"
      }
      summary={filled.length ? `${filled.length} to invite` : "No invites yet"}
    >
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => {
          const e = tried && (r.name.trim() || r.email.trim()) ? errs[i]! : {};
          return (
            <li
              key={r.key}
              className="relative grid gap-3 rounded-card border border-line bg-surface p-4 pr-12 [&>*]:min-w-0 shadow-xs @container md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,11rem)_minmax(0,11rem)]"
            >
              <FormField
                label="Full name"
                htmlFor={`iv-n-${r.key}`}
                error={e.name}
              >
                <Input
                  id={`iv-n-${r.key}`}
                  value={r.name}
                  onChange={(ev) => set(r.key, { name: ev.target.value })}
                  className="max-md:h-11"
                />
              </FormField>
              <FormField
                label="Work email"
                htmlFor={`iv-e-${r.key}`}
                error={e.email}
              >
                <Input
                  id={`iv-e-${r.key}`}
                  type="email"
                  inputMode="email"
                  placeholder={`name@${db.company.email?.split("@")[1] ?? "company.rw"}`}
                  value={r.email}
                  onChange={(ev) => set(r.key, { email: ev.target.value })}
                  className="max-md:h-11"
                />
              </FormField>
              <FormField label="Role" htmlFor={`iv-r-${r.key}`}>
                <Select
                  value={r.role}
                  onValueChange={(v) => set(r.key, { role: v as RoleSlug })}
                >
                  <SelectTrigger
                    id={`iv-r-${r.key}`}
                    className="w-full max-md:h-11"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((k) => (
                      <SelectItem key={k} value={k}>
                        {ROLE_LABELS[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField
                label="Department"
                htmlFor={`iv-d-${r.key}`}
                error={e.department}
              >
                <Select
                  value={r.department ?? ""}
                  disabled={!needsDepartment(r.role)}
                  onValueChange={(v) =>
                    set(r.key, { department: v as OperatingDepartment })
                  }
                >
                  <SelectTrigger
                    id={`iv-d-${r.key}`}
                    className="w-full max-md:h-11"
                  >
                    <SelectValue
                      placeholder={
                        needsDepartment(r.role) ? "Choose" : "All departments"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {DEPTS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              {rows.length > 1 ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove row ${i + 1}`}
                  className="absolute top-2 right-2 size-11 md:size-9"
                  onClick={() =>
                    setRows((rs) => rs.filter((x) => x.key !== r.key))
                  }
                >
                  <XIcon />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="max-md:h-11"
          onClick={() => setRows((rs) => [...rs, empty()])}
        >
          <PlusIcon /> Add another
        </Button>
        <Button
          variant="ghost"
          className="max-md:h-11"
          onClick={() => setPaste(paste === undefined ? "" : undefined)}
        >
          <ClipboardListIcon /> Paste a list
        </Button>
      </div>
      {paste !== undefined ? (
        <div className="flex flex-col gap-2 rounded-card border border-line bg-subtle p-4">
          <FormField
            label="One person per line: name, email, role"
            htmlFor="iv-paste"
          >
            <Textarea
              id="iv-paste"
              rows={4}
              value={paste}
              placeholder={
                "Diane Kayitesi, diane@pec.rw, Finance manager\nAline Mukamana, aline@pec.rw, Department staff"
              }
              onChange={(e) => setPaste(e.target.value)}
            />
          </FormField>
          <Button
            className="self-start max-md:h-11"
            disabled={!parseInviteList(paste).length}
            onClick={() => {
              const add = parseInviteList(paste).map((p) => ({
                ...p,
                key: ++seq,
              }));
              setRows((rs) => [
                ...rs.filter((r) => r.name.trim() || r.email.trim()),
                ...add,
              ]);
              setPaste(undefined);
              notify.success(`${add.length} people added to the list`);
            }}
          >
            Add {parseInviteList(paste).length || ""} to the list
          </Button>
        </div>
      ) : null}
      <p className="text-sm text-ink-4">
        Many people? Manage everyone later in{" "}
        <Link
          href="/settings/users"
          className="font-medium text-brand-ink underline-offset-2 hover:underline"
        >
          Users
        </Link>
        .
      </p>
    </SetupFrame>
  );
}
