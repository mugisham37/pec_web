"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useCan } from "@/components/auth/session";
import { AutoForm, type FieldSpec } from "@/components/blocks/auto-form";
import { PageHeader } from "@/components/blocks/entity-header";
import { Button } from "@/components/ui/button";
import { http } from "@/data/http/client";
import { uploadFile } from "@/data/remote/upload";
import { Grid, Panel, Run, Show, day, money, post, useGet, when } from "./kit";

type Staff = { id: string; userId: string | null; name: string; category: string; jobTitle: string; departmentId: string; startDate: string; status: string; basic?: string; allowances?: string; dailyRate?: string; rssbNumber: string | null; phone: string | null; emergencyName: string | null; emergencyPhone: string | null };
type Detail = Staff & { documents: { id: string; name: string; createdAt: string }[]; balances: { typeId: string; name: string; left: number; daysPerYear: number }[] };
type Leave = { id: string; name: string; type: string; startDate: string; endDate: string; days: number; status: string; reason: string; canDecide: boolean };
type Mine = { staffId: string | null; balances: Detail["balances"]; requests: Omit<Leave, "name" | "type" | "canDecide">[]; today: { inAt: string; outAt: string | null } | null };

const DEPARTMENTS = ["real-estate", "events", "ecommerce", "finance", "admin"];

function fields(s?: Staff): FieldSpec[] {
  return [
    { name: "name", label: "Full name", required: true, defaultValue: s?.name },
    { name: "category", label: "Type", type: "select", required: true, defaultValue: s?.category ?? "casual", options: ["employee", "casual"] },
    { name: "jobTitle", label: "Job title", defaultValue: s?.jobTitle },
    { name: "departmentId", label: "Department", type: "select", required: true, defaultValue: s?.departmentId, options: DEPARTMENTS },
    { name: "startDate", label: "Start date", type: "date", required: true, defaultValue: s?.startDate },
    { name: "basic", label: "Monthly basic (RWF)", type: "number", defaultValue: s?.basic },
    { name: "allowances", label: "Monthly allowances (RWF)", type: "number", defaultValue: s?.allowances },
    { name: "dailyRate", label: "Daily rate for casuals (RWF)", type: "number", defaultValue: s?.dailyRate },
    { name: "rssbNumber", label: "RSSB number", defaultValue: s?.rssbNumber ?? undefined },
    { name: "phone", label: "Phone", type: "tel", defaultValue: s?.phone ?? undefined },
    { name: "emergencyName", label: "Emergency contact", defaultValue: s?.emergencyName ?? undefined },
    { name: "emergencyPhone", label: "Emergency phone", type: "tel", defaultValue: s?.emergencyPhone ?? undefined },
  ];
}
/** Empty inputs are left out so they don't overwrite what is stored. */
const filled = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ""));

/** Clock in or out, for the console and the field app. */
export function ClockButton({ source }: { source: "console" | "field" }) {
  const q = useGet<Mine>("/hr/me");
  if (!q.data?.staffId || q.data.today?.outAt) return q.data?.today?.outAt ? <p className="text-sm text-ink-4">Clocked out {when(q.data.today.outAt)}</p> : null;
  return <Run variant="default" label={q.data.today ? "Clock out" : "Clock in"} run={() => post("/hr/attendance/clock", { source })} />;
}

function MyLeave() {
  return (
    <Show<Mine> url="/hr/me">
      {(m) =>
        m.staffId ? (
          <Panel title="My leave" actions={<ClockButton source="console" />}>
            <p className="mb-2 text-sm text-ink-4">{m.balances.map((b) => `${b.name}: ${b.left} of ${b.daysPerYear} days left`).join(" · ") || "No leave types yet."}</p>
            <Grid
              head={["From", "To", "Days", "Status", ""]}
              empty="No requests."
              rows={m.requests.map((r) => ({ key: r.id, cells: [day(r.startDate), day(r.endDate), r.days, r.status, r.status === "requested" || r.status === "approved" ? <Run key="c" label="Cancel" run={() => post(`/hr/leave/${r.id}/cancel`)} /> : null] }))}
            />
            <AutoForm
              className="mt-4 max-w-md"
              fields={[
                { name: "typeId", label: "Type", type: "select", required: true, options: m.balances.map((b) => ({ value: b.typeId, label: b.name })) },
                { name: "startDate", label: "From", type: "date", required: true },
                { name: "endDate", label: "To", type: "date", required: true },
                { name: "reason", label: "Reason", type: "textarea" },
              ]}
              submit="Ask for leave"
              onSubmit={(v, key) => post("/hr/leave", v, key)}
            />
          </Panel>
        ) : (
          <Panel title="My leave">
            <p className="text-sm text-ink-4">You have no staff record yet. Ask HR to add one.</p>
          </Panel>
        )
      }
    </Show>
  );
}

function MyPayslips() {
  return (
    <Panel title="My payslips">
      <Show<{ items: { id: string; period: string; net: string; paidAt: string | null }[] }> url="/payroll/mine">
        {({ items }) => (
          <Grid
            head={["Month", "Net", "Paid", ""]}
            empty="No payslips yet."
            rows={items.map((p) => ({ key: p.id, cells: [p.period, money(p.net), day(p.paidAt), <Run key="v" label="View" done="Opened" run={() => openSlip(`/payroll/mine/${p.period}/${p.id}`)} />] }))}
          />
        )}
      </Show>
    </Panel>
  );
}

/** Downloads the payslip PDF once the worker has made it; a run that is not posted yet only has HTML. */
export async function openSlip(url: string) {
  const a = document.createElement("a");
  for (let i = 0; i < 8; i++) {
    const pdf = await http.get<{ status: "pending" | "ready"; url?: string }>(`${url}/pdf`).then((r) => r.data, () => null);
    if (!pdf) break;
    if (pdf.url) {
      a.href = pdf.url;
      a.download = "payslip.pdf";
      return a.click();
    }
    await new Promise((done) => setTimeout(done, 1500));
  }
  // Saved as a file: the HTML is never run inside the console.
  const { html } = (await http.get<{ html: string }>(url)).data;
  a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  a.download = "payslip.html";
  a.click();
  URL.revokeObjectURL(a.href);
}

export function HrPage() {
  const canView = useCan("users", "view");
  const canEdit = useCan("users", "edit");
  const [adding, setAdding] = useState(false);
  const [attendanceDay, setDay] = useState("");
  return (
    <div className="space-y-5">
      <PageHeader
        title="HR and leave"
        actions={
          canEdit ? (
            <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
              {adding ? "Cancel" : "Add staff or casual"}
            </Button>
          ) : null
        }
      />
      {adding ? (
        <Panel>
          <Show<{ items: { id: string; name: string }[] }> url="/users">
            {(u) => (
              <AutoForm
                fields={[{ name: "userId", label: "User account (employees)", type: "select", options: u.items.map((x) => ({ value: x.id, label: x.name })) }, ...fields()]}
                submit="Save"
                onSubmit={async (v, key) => {
                  await post("/hr/staff", filled(v), key);
                  setAdding(false);
                }}
              />
            )}
          </Show>
        </Panel>
      ) : null}
      <MyLeave />
      <MyPayslips />
      <Panel title="Leave requests">
        <Show<{ items: Leave[] }> url="/hr/leave">
          {({ items }) => (
            <Grid
              head={["Who", "Type", "From", "To", "Days", "Status", ""]}
              empty="No leave requests to show."
              rows={items.map((r) => ({
                key: r.id,
                cells: [
                  r.name,
                  r.type,
                  day(r.startDate),
                  day(r.endDate),
                  r.days,
                  r.status,
                  r.canDecide ? (
                    <span key="a" className="flex gap-1">
                      <Run label="Approve" run={() => post(`/hr/leave/${r.id}/decide`, { approve: true })} />
                      <Run label="Reject" run={() => post(`/hr/leave/${r.id}/decide`, { approve: false })} />
                    </span>
                  ) : null,
                ],
              }))}
            />
          )}
        </Show>
      </Panel>
      {canView ? (
        <>
          <Panel title="Staff">
            <Show<{ items: Staff[] }> url="/hr/staff">
              {({ items }) => (
                <Grid
                  head={["Name", "Type", "Job", "Department", "Status"]}
                  empty="Add your first staff record."
                  rows={items.map((s) => ({
                    key: s.id,
                    cells: [
                      <Link key="n" href={`/hr/${s.id}`} className="font-medium text-brand-ink">
                        {s.name}
                      </Link>,
                      s.category,
                      s.jobTitle,
                      s.departmentId,
                      s.status,
                    ],
                  }))}
                />
              )}
            </Show>
          </Panel>
          <Panel title="Attendance" actions={<input type="date" aria-label="Day" value={attendanceDay} onChange={(e) => setDay(e.target.value)} className="h-8 rounded-control border border-input px-2 text-sm" />}>
            <Show<{ day: string; items: { staffId: string; name: string; inAt: string | null; outAt: string | null; source: string | null }[] }> url={`/hr/attendance${attendanceDay ? `?day=${attendanceDay}` : ""}`}>
              {(a) => (
                <>
                  <Grid head={["Name", "In", "Out", "Recorded by"]} empty="Nobody yet." rows={a.items.map((r) => ({ key: r.staffId, cells: [r.name, when(r.inAt), when(r.outAt), r.source ?? "–"] }))} />
                  <AutoForm
                    className="mt-4 max-w-md"
                    fields={[
                      { name: "staffId", label: "Record for", type: "select", required: true, options: a.items.map((r) => ({ value: r.staffId, label: r.name })) },
                      { name: "inTime", label: "In (HH:MM)", required: true, placeholder: "08:00" },
                      { name: "outTime", label: "Out (HH:MM)", placeholder: "17:00" },
                    ]}
                    submit="Record"
                    onSubmit={(v, key) => post("/hr/attendance", { ...filled(v), day: a.day }, key)}
                  />
                </>
              )}
            </Show>
          </Panel>
        </>
      ) : null}
      {canEdit ? (
        <Panel title="Leave types">
          <Show<{ items: { id: string; name: string; daysPerYear: number; paid: boolean }[] }> url="/hr/leave-types">
            {({ items }) => <Grid head={["Name", "Days a year", "Paid"]} empty="Add a leave type, for example Annual, 18 days." rows={items.map((t) => ({ key: t.id, cells: [t.name, t.daysPerYear, t.paid ? "Yes" : "No"] }))} />}
          </Show>
          <AutoForm
            className="mt-4 max-w-md"
            fields={[
              { name: "name", label: "Name", required: true },
              { name: "daysPerYear", label: "Days a year", type: "number", required: true },
              { name: "paid", label: "Paid leave", type: "checkbox", defaultValue: "yes" },
            ]}
            submit="Save leave type"
            onSubmit={(v, key) => post("/hr/leave-types", { name: v.name, daysPerYear: Number(v.daysPerYear), paid: !!v.paid }, key)}
          />
        </Panel>
      ) : null}
    </div>
  );
}

export function StaffPage() {
  const { id } = useParams<{ id: string }>();
  const canEdit = useCan("users", "edit");
  return (
    <Show<Detail> url={`/hr/staff/${id}`}>
      {(s) => (
        <div className="space-y-5">
          <PageHeader back={{ href: "/hr", label: "HR and leave" }} title={s.name} description={[s.jobTitle, s.departmentId, s.category, s.status].filter(Boolean).join(" · ")} />
          <Panel title="Employment">
            {canEdit ? (
              <AutoForm
                fields={[...fields(s), { name: "status", label: "Status", type: "select", required: true, defaultValue: s.status, options: ["active", "left"] }]}
                submit="Save"
                onSubmit={async (v) => {
                  await http.patch(`/hr/staff/${id}`, filled(v));
                }}
              />
            ) : (
              <p className="text-sm">
                Started {day(s.startDate)} · Basic {money(s.basic)} · Emergency {s.emergencyName ?? "–"} {s.emergencyPhone}
              </p>
            )}
          </Panel>
          <Panel title="Leave this year">
            <Grid head={["Type", "Left", "A year"]} empty="No leave types." rows={s.balances.map((b) => ({ key: b.typeId, cells: [b.name, b.left, b.daysPerYear] }))} />
          </Panel>
          <Panel title="Documents">
            <Grid head={["Name", "Added"]} empty="No documents." rows={s.documents.map((d) => ({ key: d.id, cells: [<Link key="d" href={`/documents?doc=${d.id}`} className="text-brand-ink">{d.name}</Link>, day(d.createdAt)] }))} />
            {canEdit ? (
              <label className="mt-3 block text-sm">
                Attach a contract, ID or certificate
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  className="mt-1 block"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) await post(`/hr/staff/${id}/documents`, { uploadKey: await uploadFile(file), name: file.name });
                  }}
                />
              </label>
            ) : null}
          </Panel>
        </div>
      )}
    </Show>
  );
}
