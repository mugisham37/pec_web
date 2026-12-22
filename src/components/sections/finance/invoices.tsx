"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ArrowLeftIcon,
  BanIcon,
  CheckCircle2Icon,
  ClockIcon,
  FileTextIcon,
  LandmarkIcon,
  PlusIcon,
  PrinterIcon,
  SendIcon,
  SmartphoneIcon,
  Trash2Icon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { KpiCard, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { PaperDocument, QrCode } from "@/components/blocks/documents";
import { LineItemsEditor } from "@/components/blocks/forms";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoAccess,
  ProcessingState, NotFoundState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import {
  DraftStatus,
  useAutosave,
} from "@/components/sections/scaffold/wizard-page";
import { ActivityPanel } from "@/components/sections/shared/activity";
import { LedgerPaymentModal } from "@/components/sections/shared/payments";
import { PrintLayout } from "@/components/shell/layouts";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import {
  PartyPicker,
  type Party,
} from "@/components/sections/shared/party-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DepartmentChip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { LinkTabs } from "@/components/ui/link-tabs";
import { MonoRef } from "@/components/ui/money";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { financeApi, useDb, useQuery } from "@/data/api";
import type { InvoiceDraft } from "@/data/api/finance";
import { addDays, daysBetween, today } from "@/data/clock";
import { invoiceState, type InvoiceState } from "@/data/selectors/finance";
import type { Invoice } from "@/domain/finance";
import { invoiceTotals } from "@/domain/rules";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import {
  DEPT_OPTIONS,
  InvoiceStatusChip,
  invoiceStateLabel,
  KPI_STRIP,
  SimpleSelect,
  usePhoneMoney,
} from "./parts";

/** Unfilled amounts read "—", not 0. */
const orDash = (n: number) => (n ? formatRWF(n) : "—");

export const MONEY_TABS = [
  { href: "/finance/invoices", label: "Invoices" },
  { href: "/finance/bills", label: "Bills" },
];
const STATUSES = ["all", "draft", "issued", "overdue", "paid", "void"] as const;
type StatusFilter = (typeof STATUSES)[number];
const STATUS_LABEL: Record<StatusFilter, string> = {
  all: "All",
  draft: "Drafts",
  issued: "Open",
  overdue: "Overdue",
  paid: "Paid",
  void: "Void",
};
const SPEC = {
  status: { ...parseAsEnum(STATUSES), default: "all" as StatusFilter },
  q: { ...parseAsString, default: "" },
};
type Row = {
  invoice: Invoice;
  state: InvoiceState;
  totals: ReturnType<typeof invoiceTotals>;
};
const col = createColumnHelper<typeof dataTableFeatures, Row>();

/** S40 parent list: customer invoices with status chips; drafts open in the editor. */
export function InvoicesList() {
  const router = useRouter();
  const { money, full } = usePhoneMoney();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => financeApi.listInvoices(), []);
  const canCreate = useCan("invoices", "create");
  const all = useMemo(
    () =>
      [...(data.data ?? [])].sort((a, b) =>
        b.invoice.ref.localeCompare(a.invoice.ref),
      ),
    [data.data],
  );
  const needle = q.q.trim().toLowerCase();
  const base = all.filter(
    (r) =>
      !needle ||
      `${r.invoice.ref} ${r.invoice.customer.name}`
        .toLowerCase()
        .includes(needle),
  );
  const inTab = (r: Row, s: StatusFilter) =>
    s === "all" || r.state === s || (s === "issued" && r.state === "overdue");
  const rows = base.filter((r) => inTab(r, q.status));
  const open = all.filter((r) => r.state === "issued" || r.state === "overdue");
  const overdue = all.filter((r) => r.state === "overdue");
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((r) => r.invoice.ref, {
          id: "ref",
          header: "Invoice",
          cell: (c) => <MonoRef value={c.getValue()} />,
        }),
        col.accessor((r) => r.invoice.customer.name, {
          id: "customer",
          header: "Customer",
          cell: (c) => (
            <span className="font-medium">{c.getValue() || "—"}</span>
          ),
        }),
        col.accessor((r) => r.invoice.departmentId, {
          id: "dept",
          header: "Department",
          cell: (c) => <DepartmentChip department={c.getValue()} />,
          meta: { hideBelow: "lg" },
        }),
        col.accessor((r) => r.invoice.issueDate, {
          id: "issued",
          header: "Date",
          cell: (c) => formatDate(c.getValue(), "short"),
          meta: { hideBelow: "md" },
        }),
        col.accessor((r) => r.invoice.dueDate, {
          id: "due",
          header: "Due",
          cell: (c) => (
            <span
              className={cn(
                c.row.original.state === "overdue" && "font-medium text-danger",
              )}
            >
              {formatDate(c.getValue(), "short")}
            </span>
          ),
        }),
        col.accessor((r) => r.totals.total, {
          id: "total",
          header: "Total",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true },
        }),
        col.accessor((r) => r.state, {
          id: "status",
          header: "Status",
          cell: (c) => <InvoiceStatusChip state={c.getValue()} />,
        }),
      ]),
    [],
  );
  const sum = (rs: Row[]) => rs.reduce((s, r) => s + r.totals.total, 0);
  return (
    <ListPage
      title="Invoices & bills"
      tabs={<LinkTabs tabs={MONEY_TABS} label="Invoices and bills" />}
      description="Customer invoices with EBM numbers from RRA"
      error={data.error && !data.data ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <ExportMenu
            title="Invoices"
            module="invoices"
            noun="invoices"
            rows={rows}
            columns={[
              { header: "Ref", value: (r) => r.invoice.ref },
              { header: "Customer", value: (r) => r.invoice.customer.name },
              { header: "Due", value: (r) => r.invoice.dueDate },
              { header: "Total", value: (r) => r.totals.total },
              { header: "Status", value: (r) => invoiceStateLabel(r.state) },
            ]}
          />
          {canCreate ? (
            <Button asChild>
              <Link href="/finance/invoices/new">
                <PlusIcon /> New invoice
              </Link>
            </Button>
          ) : null}
        </>
      }
      kpis={
        data.data ? (
          <div className={`${KPI_STRIP} xl:grid-cols-3`}>
            <KpiCard
              label="Owed to us"
              icon={<WalletIcon />}
              value={money(sum(open))}
              valueTitle={full(sum(open))}
              unit="RWF"
              sub={`${open.length} open invoice${open.length === 1 ? "" : "s"}`}
              href="/finance/invoices?status=issued"
            />
            <KpiCard
              label="Overdue"
              icon={<ClockIcon />}
              tone={overdue.length ? "danger" : undefined}
              value={money(sum(overdue))}
              valueTitle={full(sum(overdue))}
              unit="RWF"
              sub={`${overdue.length} invoice${overdue.length === 1 ? "" : "s"}`}
              href="/finance/invoices?status=overdue"
            />
            <KpiCard
              label="Drafts"
              icon={<FileTextIcon />}
              value={all.filter((r) => r.state === "draft").length}
              format={String}
              sub="not issued yet"
              href="/finance/invoices?status=draft"
            />
          </div>
        ) : undefined
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Invoice or customer",
          }}
          chips={{
            options: STATUSES.map((s) => ({
              value: s,
              label: STATUS_LABEL[s],
              count: base.filter((r) => inTab(r, s)).length,
              tone: s === "overdue" ? ("warning" as const) : undefined,
            })),
            value: q.status,
            onChange: (v) => setQ({ status: v }),
            label: "Status",
          }}
          resultCount={data.data ? rows.length : undefined}
          noun="invoices"
        />
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(r) => r.invoice.id}
        loading={data.loading && !data.data}
        onRowClick={(r) => router.push(`/finance/invoices/${r.invoice.ref}`)}
        rowTone={(r) => (r.state === "overdue" ? "danger" : undefined)}
        pageSize={20}
        caption="Invoices"
        mobileCard={(r) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">
                {r.invoice.customer.name || "—"}
              </span>
              <span className="font-semibold tabular-nums">
                {formatRWF(r.totals.total)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-ink-4">
              <span>
                <span className="font-mono">{r.invoice.ref}</span> · due{" "}
                {formatDate(r.invoice.dueDate, "short")}
              </span>
              <InvoiceStatusChip state={r.state} />
            </div>
          </div>
        )}
        empty={
          <EmptyState
            title={
              q.status === "all"
                ? "No invoices yet."
                : `No ${STATUS_LABEL[q.status].toLowerCase()} invoices.`
            }
            description="Invoices you issue to tenants, sponsors and business customers appear here."
            action={
              canCreate ? (
                <Button asChild>
                  <Link href="/finance/invoices/new">New invoice</Link>
                </Button>
              ) : undefined
            }
          />
        }
      />
    </ListPage>
  );
}

/** /finance/invoices/new: creates a draft once and moves to its edit URL (deep-linkable). */
export function NewInvoiceStart() {
  const router = useRouter();
  const { user } = useSession();
  const started = useRef(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!user || started.current) return;
    started.current = true;
    const dept = user.department ?? "real-estate";
    financeApi
      .createInvoice({
        customer: { name: "" },
        departmentId: dept,
        lines: [
          {
            id: crypto.randomUUID(),
            description: "",
            quantity: 1,
            unitPrice: 0,
            vat: "standard",
          },
        ],
        issueDate: today(),
        dueDate: addDays(today(), 10),
      })
      .then((inv) => router.replace(`/finance/invoices/${inv.ref}/edit`))
      .catch((e: unknown) => setError(errorText(e)));
  }, [user, router]);
  if (error)
    return (
      <ErrorState
        title="Couldn't start a new invoice."
        description={error}
        onRetry={() => location.reload()}
      />
    );
  return <ProcessingState title="Starting a new invoice…" />;
}

const TERMS = [
  { value: "0", label: "Due on receipt" },
  { value: "7", label: "Net 7" },
  { value: "10", label: "Net 10" },
  { value: "14", label: "Net 14" },
  { value: "30", label: "Net 30" },
  { value: "custom", label: "Custom" },
];
type Pay = { bank: boolean; momo: boolean };
const PAY_DEFAULT: Pay = { bank: true, momo: true };

/** S40 invoice editor: four sections + live preview, autosaved; Issue & send locks it with an EBM number. */
export function InvoiceEditor({ invoiceRef }: { invoiceRef: string }) {
  const router = useRouter();
  const db = useDb();
  const res = useQuery(() => financeApi.getInvoice(invoiceRef), [invoiceRef]);
  const canIssue = useCan("transactions", "create");
  const [form, setForm] = useState<InvoiceDraft>();
  const [deliver, setDeliver] = useState({ email: true, sms: true });
  const [pay, setPay] = useState<Pay>(PAY_DEFAULT);
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState<"issue" | "discard">();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const inv = res.data?.invoice;
  // Seed the form once from the loaded draft (render-time state adjustment).
  if (inv && !form)
    setForm({
        customer: inv.customer,
        departmentId: inv.departmentId,
        lines: inv.lines,
        issueDate: inv.issueDate,
      dueDate: inv.dueDate,
    });
  const draft = useAutosave(
    form,
    (v) =>
      v && inv?.status === "draft"
        ? financeApi.saveInvoiceDraft(inv.id, v)
        : Promise.resolve(),
    1000,
  );
  const parties: Party[] = useMemo(
    () => [
      ...db.customers
        .filter((c) => c.kind === "company")
        .map((c) => ({
          id: `c:${c.id}`,
          name: c.name,
          meta: c.tin ? `TIN ${c.tin}` : "Customer",
        })),
      ...db.tenants
        .filter((t) => t.kind === "company")
        .map((t) => ({
          id: `t:${t.id}`,
          name: t.name,
          meta: t.tin ? `TIN ${t.tin} · Tenant` : "Tenant",
        })),
    ],
    [db.customers, db.tenants],
  );
  if (res.error && !res.data)
    return (
      <ErrorState
        title="Couldn't load this invoice."
        description={errorText(res.error)}
        onRetry={res.retry}
      />
    );
  if (!inv || !form) return <LinesSkeleton rows={10} />;
  if (inv.status !== "draft") {
    router.replace(`/finance/invoices/${inv.ref}`);
    return null;
  }
  const totals = invoiceTotals(form.lines);
  const errs = financeApi.invoiceIssueErrors(form);
  const set = (p: Partial<InvoiceDraft>) =>
    setForm((f) => (f ? { ...f, ...p } : f));
  const setCustomer = (p: Partial<InvoiceDraft["customer"]>) =>
    set({ customer: { ...form.customer, ...p } });
  const terms = String(daysBetween(form.issueDate, form.dueDate));
  const termValue = TERMS.some((t) => t.value === terms) ? terms : "custom";
  const pick = (id: string) => {
    const [kind, rid] = id.split(":");
    const c = kind === "c" ? db.customers.find((x) => x.id === rid) : undefined;
    const t = kind === "t" ? db.tenants.find((x) => x.id === rid) : undefined;
    const p = c ?? t;
    if (!p) return;
    set({
      customer: {
        name: p.name,
        tin: p.tin,
        email: p.contact.email,
        phone: p.contact.phone,
        address: c?.address,
        link: { type: kind === "c" ? "customer" : "tenant", id: p.id },
      },
      ...(t && { departmentId: "real-estate" }),
    });
  };
  const sendVia = [
    ...(deliver.email ? (["email"] as const) : []),
    ...(deliver.sms ? (["sms"] as const) : []),
  ];
  const deliveryError =
    deliver.email && !form.customer.email
      ? "Add an email or phone to send to."
      : deliver.sms && !form.customer.phone
        ? "Add an email or phone to send to."
        : undefined;
  const issue = async () => {
    setBusy(true);
    try {
      await financeApi.saveInvoiceDraft(inv.id, form);
      const r = await financeApi.issueInvoice(inv.id, sendVia);
      notify.success(
        `${inv.ref} issued${sendVia.length ? ` — ${sendVia.map((s) => (s === "email" ? "emailed" : "SMS'd")).join(" and ")} to ${form.customer.name}` : ""}.`,
        r.ebmNumber.startsWith("EBM") ? r.ebmNumber : `EBM ${r.ebmNumber}`,
      );
      router.replace(`/finance/invoices/${inv.ref}`);
    } catch (e) {
      notify.error("RRA didn't respond — invoice saved as draft.", {
        description: errorText(e),
        retry: issue,
      });
    } finally {
      setBusy(false);
      setConfirm(undefined);
    }
  };
  const tryIssue = () => {
    setTried(true);
    if (Object.keys(errs).length || deliveryError)
      return notify.error("Fix the highlighted fields first.");
    setConfirm("issue");
  };
  const submitForIssue = async () => {
    await financeApi.saveInvoiceDraft(inv.id, form);
    notify.success(
      "Draft saved — Finance issues it.",
      "Ask Finance to check and send it to the customer.",
    );
  };
  const discard = async () => {
    try {
      await financeApi.discardInvoiceDraft(inv.id);
      notify.success(`Draft ${inv.ref} deleted.`);
      router.replace("/finance/invoices");
    } catch (e) {
      notify.error("Couldn't delete the draft.", { description: errorText(e) });
    }
  };
  const doc = <InvoicePaper inv={{ ...inv, ...form }} pay={pay} />;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <Link
            href="/finance/invoices"
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Back to invoices
          </Link>
          <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
            New invoice
          </h1>
          <p className="text-sm text-ink-3">
            <span className="font-mono">{inv.ref}</span> · Draft
          </p>
        </div>
        <div className="flex items-center gap-3">
          <DraftStatus state={draft} />
          <Button
            variant="ghost"
            className="text-danger hover:text-danger"
            onClick={() => setConfirm("discard")}
          >
            <Trash2Icon /> Discard
          </Button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-7">
          <Section n={1} title="Bill to">
            <div className="flex flex-col gap-3">
              <FormField
                label="Customer"
                htmlFor="inv-cust"
                required
                error={tried ? errs.customer : undefined}
              >
                <PartyPicker
                  id="inv-cust"
                  kind="customer"
                  parties={parties}
                  value={parties.find((p) => p.name === form.customer.name)?.id}
                  onChange={pick}
                  invalid={tried && !!errs.customer}
                  onCreate={async (p) => (
                    setCustomer({
                      name: p.name,
                      phone: p.phone,
                      tin: p.tin,
                      link: undefined,
                    }),
                    { id: `n:${p.name}`, name: p.name }
                  )}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  label="TIN"
                  htmlFor="inv-tin"
                  helper={
                    !form.customer.tin && form.customer.name
                      ? "No TIN — this will be a B2C receipt, not a B2B tax invoice."
                      : undefined
                  }
                >
                  <Input
                    id="inv-tin"
                    inputMode="numeric"
                    value={form.customer.tin ?? ""}
                    onChange={(e) =>
                      setCustomer({
                        tin:
                          e.target.value.replace(/\D/g, "").slice(0, 9) ||
                          undefined,
                      })
                    }
                  />
                </FormField>
                <FormField label="Address" htmlFor="inv-addr">
                  <Input
                    id="inv-addr"
                    value={form.customer.address ?? ""}
                    onChange={(e) => setCustomer({ address: e.target.value })}
                  />
                </FormField>
                <FormField label="Email" htmlFor="inv-email">
                  <Input
                    id="inv-email"
                    type="email"
                    value={form.customer.email ?? ""}
                    onChange={(e) =>
                      setCustomer({ email: e.target.value || undefined })
                    }
                  />
                </FormField>
                <FormField label="Phone" htmlFor="inv-phone">
                  <Input
                    id="inv-phone"
                    type="tel"
                    value={form.customer.phone ?? ""}
                    onChange={(e) =>
                      setCustomer({ phone: e.target.value || undefined })
                    }
                  />
                </FormField>
              </div>
            </div>
          </Section>
          <Section n={2} title="Details">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Invoice date" htmlFor="inv-date">
                <Input
                  id="inv-date"
                  type="date"
                  value={form.issueDate}
                  onChange={(e) =>
                    e.target.value &&
                    set({
                      issueDate: e.target.value,
                      dueDate:
                        termValue === "custom"
                          ? form.dueDate
                          : addDays(e.target.value, Number(termValue)),
                    })
                  }
                />
              </FormField>
              <FormField label="Terms" htmlFor="inv-terms">
                <SimpleSelect
                  id="inv-terms"
                  value={termValue}
                  onChange={(v) =>
                    v !== "custom" &&
                    set({ dueDate: addDays(form.issueDate, Number(v)) })
                  }
                  options={TERMS}
                />
              </FormField>
              <FormField
                label="Due date"
                htmlFor="inv-due"
                error={tried ? errs.dueDate : undefined}
              >
                <Input
                  id="inv-due"
                  type="date"
                  value={form.dueDate}
                  onChange={(e) =>
                    e.target.value && set({ dueDate: e.target.value })
                  }
                />
              </FormField>
              <FormField
                label="Department"
                htmlFor="inv-dept"
                helper="Amounts in RWF"
              >
                <SimpleSelect
                  id="inv-dept"
                  value={form.departmentId}
                  onChange={(v) => set({ departmentId: v })}
                  options={DEPT_OPTIONS}
                />
              </FormField>
            </div>
          </Section>
          <Section n={3} title="Items">
            <LineItemsEditor
              items={form.lines}
              onChange={(lines) => set({ lines })}
            />
            {tried ? (
              <p role="alert" className="mt-2 text-sm text-danger">
                {errs.lines ??
                  Object.entries(errs).find(([k]) => k.startsWith("line"))?.[1]}
              </p>
            ) : null}
          </Section>
          <Section n={4} title="Get paid">
            <div className="grid gap-4 md:grid-cols-2">
              <fieldset className="flex flex-col gap-2.5">
                <legend className="mb-1 text-sm font-medium">
                  Payment methods
                </legend>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={pay.bank}
                    onCheckedChange={(v) => setPay({ ...pay, bank: !!v })}
                  />{" "}
                  Bank transfer – Bank of Kigali ••4471
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={pay.momo}
                    onCheckedChange={(v) => setPay({ ...pay, momo: !!v })}
                  />{" "}
                  MoMo pay code 182*8*1*44711#
                </label>
                <label className="flex items-center gap-2 text-sm text-ink-4">
                  <Checkbox disabled checked={false} /> Card link ·{" "}
                  <Link href="/settings" className="underline">
                    not set up
                  </Link>
                </label>
              </fieldset>
              <fieldset className="flex flex-col gap-2.5">
                <legend className="mb-1 text-sm font-medium">Send it by</legend>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={deliver.email}
                    onCheckedChange={(v) =>
                      setDeliver({ ...deliver, email: !!v })
                    }
                  />{" "}
                  Email{" "}
                  {form.customer.email ? (
                    <span className="truncate text-ink-4">
                      {form.customer.email}
                    </span>
                  ) : null}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={deliver.sms}
                    onCheckedChange={(v) =>
                      setDeliver({ ...deliver, sms: !!v })
                    }
                  />{" "}
                  SMS{" "}
                  {form.customer.phone ? (
                    <span className="text-ink-4">{form.customer.phone}</span>
                  ) : null}
                </label>
                {tried && deliveryError ? (
                  <p role="alert" className="text-sm text-danger">
                    {deliveryError}
                  </p>
                ) : null}
              </fieldset>
            </div>
            <Callout tone="info" className="mt-4">
              Please quote <span className="font-mono">{inv.ref}</span> as the
              payment reference. The EBM number is requested from RRA when you
              issue.
            </Callout>
          </Section>
        </div>
        <aside className="hidden min-w-0 xl:col-span-5 xl:block">
          <div className="sticky top-20">
            <InvoicePreviewTabs inv={{ ...inv, ...form }} doc={doc} />
          </div>
        </aside>
      </div>

      <div className="sticky bottom-(--bottom-nav) z-10 -mx-4 flex flex-wrap items-center gap-2 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:-mx-8 md:px-8">
        <Button
          variant="outline"
          className="max-sm:hidden"
          onClick={() =>
            financeApi.saveInvoiceDraft(inv.id, form).then(
              () => notify.success(`Draft ${inv.ref} saved.`),
              (e) =>
                notify.error("Couldn't save the draft.", {
                  description: errorText(e),
                }),
            )
          }
        >
          Save draft
        </Button>
        <Button
          variant="outline"
          className="xl:hidden"
          onClick={() => setPreview(true)}
        >
          Preview
        </Button>
        <span className="ml-auto" />
        {canIssue ? (
          <Button className="max-sm:flex-1" onClick={tryIssue} disabled={busy}>
            <SendIcon /> Issue & send{totals.total ? ` ${formatRWF(totals.total, true)}` : ""}
          </Button>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button className="max-sm:flex-1" onClick={submitForIssue}>
                Submit for issue
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Finance issues tax invoices; your draft is saved for them.
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <SidePanel
        open={preview}
        onOpenChange={setPreview}
        size="lg"
        title="Preview"
      >
        <InvoicePreviewTabs inv={{ ...inv, ...form }} doc={doc} />
      </SidePanel>
      <ConfirmDialog
        open={confirm === "issue"}
        onOpenChange={(o) => !o && setConfirm(undefined)}
        title={`Issue ${inv.ref} for ${formatRWF(totals.total, true)}?`}
        description="An EBM number will be requested from RRA and the invoice can no longer be edited — only credited."
        confirmLabel="Issue & send"
        loading={busy}
        onConfirm={issue}
      />
      <ConfirmDialog
        open={confirm === "discard"}
        onOpenChange={(o) => !o && setConfirm(undefined)}
        title="Delete this draft?"
        description="This can't be undone."
        confirmLabel="Delete draft"
        danger
        onConfirm={discard}
      />
    </div>
  );
}

function Section({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={`inv-s${n}`}
      className="rounded-card border border-line bg-surface p-4 shadow-xs md:p-5"
    >
      <h2
        id={`inv-s${n}`}
        className="mb-4 flex items-center gap-2.5 text-base font-semibold"
      >
        <span
          aria-hidden
          className="grid size-6 place-items-center rounded-full bg-sunken text-xs font-semibold text-ink-3"
        >
          {n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function InvoicePreviewTabs({
  inv,
  doc,
}: {
  inv: Pick<Invoice, "ref" | "customer" | "dueDate" | "lines">;
  doc: React.ReactNode;
}) {
  const [tab, setTab] = useState<"invoice" | "email" | "sms">("invoice");
  const total = formatRWF(invoiceTotals(inv.lines).total, true);
  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl
        aria-label="Preview"
        value={tab}
        onChange={setTab}
        segments={[
          { value: "invoice", label: "Invoice" },
          { value: "email", label: "Email" },
          { value: "sms", label: "SMS" },
        ]}
      />
      {tab === "invoice" ? (
        <div className="origin-top overflow-hidden rounded-card bg-sunken p-3">
          {doc}
        </div>
      ) : tab === "email" ? (
        <div className="rounded-card border border-line bg-surface p-4 text-sm">
          <p className="text-ink-4">
            To: {inv.customer.email || "— add an email"}
          </p>
          <p className="mb-3 text-ink-4">
            Subject: Invoice {inv.ref} from PEC Ltd
          </p>
          <Textarea
            aria-label="Email note"
            defaultValue={`Dear ${inv.customer.name || "customer"},\n\nPlease find invoice ${inv.ref} for ${total}, due ${formatDate(inv.dueDate, "medium")}. Quote ${inv.ref} when you pay.\n\nThank you,\nPEC Finance`}
            rows={8}
          />
        </div>
      ) : (
        <div className="rounded-card border border-line bg-surface p-4 text-sm">
          <p className="text-ink-4">
            To: {inv.customer.phone || "— add a phone"}
          </p>
          <p className="mt-2 rounded-xl bg-sunken p-3">
            PEC: Invoice {inv.ref} for {total} is due{" "}
            {formatDate(inv.dueDate, "short")}. Pay MoMo *182*8*1*44711# ref{" "}
            {inv.ref}.
          </p>
        </div>
      )}
    </div>
  );
}

/** The printable tax invoice (preview, detail page, print). */
export function InvoicePaper({
  inv,
  pay = PAY_DEFAULT,
}: {
  inv: Pick<
    Invoice,
    | "ref"
    | "customer"
    | "lines"
    | "issueDate"
    | "dueDate"
    | "ebmNumber"
    | "status"
  >;
  pay?: Pay;
}) {
  const t = invoiceTotals(inv.lines);
  return (
    <PaperDocument className="relative aspect-auto p-5 text-[12px] md:p-8">
      {inv.status === "draft" ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 grid place-items-center text-6xl font-bold text-ink/5 -rotate-12"
        >
          DRAFT
        </span>
      ) : null}
      <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="text-base font-semibold">PEC Ltd</p>
          <p className="text-ink-4">KG 7 Ave, Kigali · TIN 108 220 331</p>
        </div>
        <div className="text-right">
          <p className="font-serif text-lg font-semibold">TAX INVOICE</p>
          <p className="font-mono">{inv.ref}</p>
          <p className="text-ink-4 italic">
            {inv.ebmNumber
              ? inv.ebmNumber.startsWith("EBM") ? inv.ebmNumber : `EBM ${inv.ebmNumber}`
              : "EBM no. — issued on send"}
          </p>
        </div>
      </div>
      <div className="flex justify-between gap-4 py-4">
        <div className="min-w-0">
          <p className="font-semibold">Bill to:</p>
          <p>{inv.customer.name || "—"}</p>
          {inv.customer.tin ? (
            <p className="text-ink-3">TIN {inv.customer.tin}</p>
          ) : null}
          {inv.customer.address ? (
            <p className="text-ink-3">{inv.customer.address}</p>
          ) : null}
          {inv.customer.email ? (
            <p className="truncate text-ink-3">{inv.customer.email}</p>
          ) : null}
        </div>
        <dl className="shrink-0 text-right">
          <div>
            <dt className="inline text-ink-4">Invoice date: </dt>
            <dd className="inline">{formatDate(inv.issueDate, "medium")}</dd>
          </div>
          <div>
            <dt className="inline text-ink-4">Due date: </dt>
            <dd className="inline">{formatDate(inv.dueDate, "medium")}</dd>
          </div>
        </dl>
      </div>
      <table className="w-full border-collapse tabular-nums">
        <thead>
          <tr className="border-y border-line bg-sunken text-left">
            <th className="p-1.5 font-medium">Description</th>
            <th className="p-1.5 text-right font-medium">Qty</th>
            <th className="p-1.5 text-right font-medium">Unit price</th>
            <th className="p-1.5 text-right font-medium">VAT</th>
            <th className="p-1.5 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {inv.lines.map((l) => (
            <tr key={l.id} className="border-b border-divider">
              <td className="p-1.5">{l.description || "—"}</td>
              <td className="p-1.5 text-right">{l.quantity}</td>
              <td className="p-1.5 text-right">{orDash(l.unitPrice)}</td>
              <td className="p-1.5 text-right">
                {l.vat === "standard"
                  ? "18%"
                  : l.vat === "zero"
                    ? "0%"
                    : "Exempt"}
              </td>
              <td className="p-1.5 text-right">
                {orDash(l.quantity * l.unitPrice)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-3 w-full max-w-64 tabular-nums">
        <div className="flex justify-between py-0.5">
          <dt>Subtotal</dt>
          <dd>{orDash(t.subtotal)}</dd>
        </div>
        <div className="flex justify-between py-0.5">
          <dt>VAT 18%</dt>
          <dd>{orDash(t.vat)}</dd>
        </div>
      </dl>
      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-brand-tint px-3 py-2 font-semibold">
        <span>Amount due by {formatDate(inv.dueDate, "medium")}</span>
        <span className="text-base tabular-nums">
          {t.total ? formatRWF(t.total, true) : "—"}
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <p className="mb-1 font-semibold">How to pay</p>
          {pay.bank ? (
            <p className="flex items-center gap-1.5">
              <LandmarkIcon className="size-3.5" aria-hidden /> Bank transfer –
              Bank of Kigali ••4471
            </p>
          ) : null}
          {pay.momo ? (
            <p className="flex items-center gap-1.5">
              <SmartphoneIcon className="size-3.5" aria-hidden /> MoMo pay code
              182*8*1*44711#
            </p>
          ) : null}
          <p className="mt-3 text-ink-4">
            Quote {inv.ref} as reference. Thank you for your business.
          </p>
        </div>
        <QrCode
          value={`PEC|${inv.ref}|${t.total}`}
          size={72}
          label="Scan to pay"
        />
      </div>
    </PaperDocument>
  );
}

/** /print/invoices/[ref]: the tax invoice alone on a white page. */
export function PrintInvoice({ invoiceRef }: { invoiceRef: string }) {
  const q = useQuery(() => financeApi.getInvoice(invoiceRef), [invoiceRef]);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load the invoice"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  return (
    <PrintLayout
      toolbar={
        <Button onClick={() => window.print()}>
          <PrinterIcon /> Print
        </Button>
      }
    >
      <div className="mx-auto max-w-3xl">
        <InvoicePaper inv={q.data.invoice} />
      </div>
    </PrintLayout>
  );
}

/** Issued / paid / void invoice: the document, payment and history. Drafts open the editor. */
export function InvoicePage({ invoiceRef }: { invoiceRef: string }) {
  const router = useRouter();
  const db = useDb();
  const res = useQuery(() => financeApi.getInvoice(invoiceRef), [invoiceRef]);
  const canAct = useCan("transactions", "create");
  const [modal, setModal] = useState<"pay" | "void">();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const d = res.data;
  if (res.error && !d)
    return res.error.message.includes("access") ? (
      <NoAccess module="Invoices & bills" />
    ) : (res.error as Error & { code?: string }).code === "not-found" ? (
      <NotFoundState
        title="We can't find that invoice"
        homeHref="/finance/invoices"
        action={
          <Button asChild>
            <Link href="/finance/invoices">Back to invoices</Link>
          </Button>
        }
        meta={invoiceRef}
      />
    ) : (
      <ErrorState
        title="Couldn't load this invoice."
        description={errorText(res.error)}
        onRetry={res.retry}
      />
    );
  if (!d) return <Skeleton className="h-[600px] w-full rounded-card" />;
  if (d.invoice.status === "draft")
    return <InvoiceEditor invoiceRef={invoiceRef} />;
  const inv = d.invoice;
  const state = invoiceState(inv);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      notify.success(ok);
      setModal(undefined);
    } catch (e) {
      notify.error("Couldn't save that.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <Link
            href="/finance/invoices"
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Invoices
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
              {inv.ref}
            </h1>
            <InvoiceStatusChip state={state} />
          </div>
          <p className="text-sm text-ink-3">
            {inv.customer.name} · {formatRWF(d.totals.total, true)} · due{" "}
            {formatDate(inv.dueDate, "medium")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/print/invoices/${inv.ref}`} target="_blank">
              <PrinterIcon /> Print
            </Link>
          </Button>
          {canAct && inv.status === "issued" ? (
            <>
              <Button variant="outline" onClick={() => setModal("void")}>
                <BanIcon /> Void
              </Button>
              <Button onClick={() => setModal("pay")}>
                <WalletIcon /> Record payment
              </Button>
            </>
          ) : null}
          <Button
            variant="outline"
            onClick={() => router.push("/finance/invoices/new")}
          >
            <PlusIcon /> New invoice
          </Button>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <div className="rounded-card bg-sunken p-2 md:p-4">
            <InvoicePaper inv={inv} />
          </div>
        </div>
        <aside className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          <Panel title="Payment" icon={<CheckCircle2Icon />}>
            {d.order ? (
              <p className="mb-2 text-sm">
                Billed for shop order{" "}
                <Link
                  className="text-brand-ink hover:underline"
                  href={`/ecommerce/orders/${d.order.ref}`}
                >
                  {d.order.ref}
                </Link>
                .
              </p>
            ) : null}
            {d.payment ? (
              <p className="text-sm">
                Paid {formatDate(d.payment.date, "medium")} ·{" "}
                <Link
                  className="text-brand-ink hover:underline"
                  href={`/finance/transactions?tx=${d.payment.ref}`}
                >
                  {d.payment.ref}
                </Link>{" "}
                into{" "}
                {db.accounts.find((a) => a.id === d.payment!.accountId)?.name}
              </p>
            ) : inv.status === "void" ? (
              <p className="text-sm text-ink-3">
                Voided{inv.voidReason ? `: ${inv.voidReason}` : ""}.
              </p>
            ) : (
              <p className="text-sm text-ink-3">
                Not paid yet.{" "}
                {state === "overdue" ? (
                  <strong className="text-danger">
                    {daysBetween(inv.dueDate, today())} days overdue.
                  </strong>
                ) : (
                  `Due ${formatDate(inv.dueDate, "medium")}.`
                )}{" "}
                Payments on MoMo or the bank are matched in{" "}
                <Link
                  className="text-brand-ink hover:underline"
                  href="/finance/transactions?view=unmatched"
                >
                  Transactions
                </Link>
                .
              </p>
            )}
            {inv.sentVia?.length ? (
              <p className="mt-2 text-sm text-ink-4">
                Sent by {inv.sentVia.join(" and ")}.
              </p>
            ) : null}
          </Panel>
          <ActivityPanel
            entity={{ type: "invoice", id: inv.id }}
            entityRef={inv.ref}
          />
        </aside>
      </div>
      <LedgerPaymentModal
        key={inv.id}
        open={modal === "pay"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title={`Record payment for ${inv.ref}`}
        description={`${formatRWF(d.totals.total, true)} from ${inv.customer.name}, dated today.`}
        amount={d.totals.total}
        account={db.accounts.map((a) => ({
          value: a.id,
          label: `${a.name} ${a.numberMasked}`,
        }))}
        defaultAccountId="acc-bk-main"
        accountLabel="Paid into"
        onSubmit={async (p) => {
          await financeApi.recordInvoicePayment(inv.id, p.accountId!);
          notify.success(
            `Payment of ${formatRWF(d.totals.total, true)} recorded for ${inv.ref}.`,
          );
          setModal(undefined);
        }}
      />
      <Modal
        open={modal === "void"}
        onOpenChange={(o) => !o && setModal(undefined)}
        title={`Void ${inv.ref}?`}
        description="The customer no longer owes this amount. The EBM number stays on record; a credit note is issued."
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(undefined)}>
              Keep invoice
            </Button>
            <Button
              variant="destructive"
              disabled={busy || !reason.trim()}
              onClick={() =>
                act(
                  () => financeApi.voidInvoice(inv.id, reason),
                  `${inv.ref} voided.`,
                )
              }
            >
              Void invoice
            </Button>
          </>
        }
      >
        <FormField label="Reason" htmlFor="void-reason" required>
          <Textarea
            id="void-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Billed twice; replaced by a new invoice"
          />
        </FormField>
      </Modal>
    </div>
  );
}
