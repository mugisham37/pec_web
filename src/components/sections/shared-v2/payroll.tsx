"use client";

import { useState } from "react";
import { PageHeader } from "@/components/blocks/entity-header";
import { AutoForm } from "@/components/blocks/auto-form";
import { getPayAccounts } from "@/data/remote/compliance";
import { useQuery } from "@tanstack/react-query";
import { openSlip } from "./hr";
import { Grid, Panel, Run, Show, day, money, post } from "./kit";

type Row = { id: string; name: string; gross: number; paye: number; rssbEmployee: number; net: number; paidAt: string | null };
type View = { run: { status: "pending-approval" | "approved" | "rejected" | "posted"; note: string | null } | null; totals: { gross: number; paye: number; rssbTotal: number; net: number }; rows: Row[] };

const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali" }).format(new Date()).slice(0, 7);

/** Run → approval → journal → salary payments. Filing and paying PAYE and RSSB stay on the tax return. */
export function PayrollRun() {
  const [period, setPeriod] = useState(thisMonth);
  const accounts = useQuery({ queryKey: ["server", "pay-accounts"], queryFn: getPayAccounts });
  const base = `/payroll/${period}`;
  return (
    <div className="space-y-5">
      <PageHeader
        back={{ href: "/taxes", label: "Taxes" }}
        title="Payroll run"
        actions={<input type="month" aria-label="Month" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} className="h-9 rounded-control border border-input px-3 text-sm" />}
      />
      <Show<View> url={`${base}/run`}>
        {({ run, totals, rows }) => {
          const status = run?.status ?? "draft";
          return (
            <>
              <Panel
                title={`${period}: ${status.replace("-", " ")}`}
                actions={
                  <>
                    {status === "draft" || status === "rejected" ? (
                      <>
                        <Run label="Fill from staff records" run={() => post(`${base}/from-staff`)} />
                        <Run variant="default" label="Send for approval" run={() => post(`${base}/submit`)} />
                      </>
                    ) : null}
                    {status === "pending-approval" ? (
                      <>
                        <Run variant="default" label="Approve" run={() => post(`${base}/decide`, { approve: true })} />
                        <Run
                          label="Reject"
                          run={async () => {
                            const note = prompt("Why is it rejected?");
                            if (!note) throw new Error("A note is needed.");
                            await post(`${base}/decide`, { approve: false, note });
                          }}
                        />
                      </>
                    ) : null}
                    {status === "approved" ? <Run variant="default" label="Post to the books" run={() => post(`${base}/post`)} /> : null}
                    {status === "posted" ? <Run label="Send payslips" run={() => post(`${base}/payslips/send`)} /> : null}
                  </>
                }
              >
                <p className="mb-3 text-sm text-ink-4">
                  Gross {money(totals.gross)} · PAYE {money(totals.paye)} · RSSB {money(totals.rssbTotal)} · Net {money(totals.net)}
                  {run?.note ? ` · ${run.note}` : ""}
                </p>
                <Grid
                  head={["Name", "Gross", "PAYE", "RSSB (staff)", "Net", "Paid", ""]}
                  empty="No pay lines for this month. Fill them from the staff records."
                  rows={rows.map((r) => ({ key: r.id, cells: [r.name, money(r.gross), money(r.paye), money(r.rssbEmployee), money(r.net), day(r.paidAt), <Run key="s" label="Payslip" done="Downloaded" run={() => openSlip(`${base}/payslips/${r.id}`)} />] }))}
                />
              </Panel>
              {status === "posted" && rows.some((r) => !r.paidAt) && accounts.data?.length ? (
                <Panel title="Pay salaries">
                  <AutoForm
                    className="max-w-md"
                    fields={[
                      { name: "accountId", label: "Pay from", type: "select", required: true, options: accounts.data.map((a) => ({ value: a.id, label: a.name })) },
                      { name: "method", label: "How", type: "select", required: true, defaultValue: "bank", options: ["bank", "momo", "airtel", "cash"] },
                      { name: "reference", label: "Bank or cash reference", hint: "Not needed for mobile money." },
                    ]}
                    submit="Pay everyone unpaid"
                    onSubmit={async ({ reference, ...v }, key) => {
                      const r = await post<{ sent: number; failed: { name: string; error: string }[] }>(`${base}/pay`, { ...v, ...(reference && { reference }) }, key);
                      if (r.failed.length) throw new Error(`${r.sent} sent. Not paid: ${r.failed.map((f) => `${f.name} (${f.error})`).join("; ")}`);
                    }}
                  />
                </Panel>
              ) : null}
            </>
          );
        }}
      </Show>
    </div>
  );
}
