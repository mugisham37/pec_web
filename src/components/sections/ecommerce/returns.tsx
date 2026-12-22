"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  BoxesIcon,
  CheckCircle2Icon,
  ClockIcon,
  InfoIcon,
  PackageCheckIcon,
  PlusIcon,
  RotateCcwIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import type { Step } from "@/components/blocks/timeline";
import { DetailPanelHeader } from "@/components/sections/scaffold/detail-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ecommerceApi, useQuery, type ApiError } from "@/data/api";
import type { InspectInput } from "@/data/api/ecommerce";
import type { ReturnView } from "@/data/selectors/ecommerce";
import type { Return } from "@/domain/ecommerce";
import type { PaymentMethod } from "@/domain/common";
import { errorText, notify } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatDate,
  formatPercent,
  formatRWF,
} from "@/lib/format";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import {
  maskPhone,
  ProductThumb,
  REASON_LABEL,
  ReturnStatusChip,
  returnStatusLabel,
} from "./parts";
import { QtyStepper, StockImpactCallout } from "./stock";

const TABS = [
  "all",
  "requested",
  "review",
  "awaiting-approval",
  "refunded",
  "rejected",
] as const;
type Tab = (typeof TABS)[number];
const SPEC = {
  status: { ...parseAsEnum(TABS), default: "all" as Tab },
  q: { ...parseAsString, default: "" },
  ret: { ...parseAsString, default: "", history: "push" as const },
  new: { ...parseAsString, default: "" },
};
const inTab = (r: Return, t: Tab) =>
  t === "all" ||
  (t === "review"
    ? r.status === "received" || r.status === "approved"
    : r.status === t);
const TAB_LABEL: Record<Tab, string> = {
  all: "All",
  requested: "Requested",
  review: "Received – review",
  "awaiting-approval": "Awaiting approval",
  refunded: "Refunded",
  rejected: "Rejected",
};
const col = createColumnHelper<typeof dataTableFeatures, ReturnView>();

/** S32 returns: KPIs, status chips, table; ?ret= opens inspect & refund; ?new=ORD opens New return. */
export function ReturnsList() {
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => ecommerceApi.listReturns(), []);
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  const d = data.data;
  const all = useMemo(
    () =>
      [...(d?.returns ?? [])].sort((a, b) =>
        b.ret.ref.localeCompare(a.ret.ref),
      ),
    [d],
  );
  const needle = q.q.trim().toLowerCase();
  const base = all.filter(
    (v) =>
      !needle ||
      [
        v.ret.ref,
        v.order.ref,
        v.customer?.name ?? "",
        ...v.items.map((i) => i.product.name),
      ].some((x) => x.toLowerCase().includes(needle)),
  );
  const rows = base.filter((v) => inTab(v.ret, q.status));
  const m = d?.month;
  const waiting = all.filter((v) => inTab(v.ret, "review")).length;
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((v) => v.ret.ref, {
          id: "ref",
          header: "Return",
          cell: (c) => (
            <span className="block">
              <MonoRef value={c.getValue()} />
              <span className="block text-xs text-ink-4">
                {formatDate(c.row.original.ret.requestedAt, "short")}
              </span>
            </span>
          ),
        }),
        col.accessor((v) => v.order.ref, {
          id: "order",
          header: "Order",
          cell: (c) => (
            <span className="font-mono text-[13px]">{c.getValue()}</span>
          ),
          meta: { hideBelow: "lg" },
        }),
        col.accessor((v) => v.customer?.name ?? "", {
          id: "customer",
          header: "Customer",
          cell: (c) => (
            <span className="flex min-w-40 items-center gap-2">
              <PersonAvatar name={c.getValue() || "?"} />
              {c.getValue()}
            </span>
          ),
        }),
        col.accessor((v) => v.units, {
          id: "items",
          header: "Items",
          meta: { numeric: true, hideBelow: "md" },
        }),
        col.accessor((v) => v.ret.reason, {
          id: "reason",
          header: "Reason",
          cell: (c) => <Chip tone="neutral">{REASON_LABEL[c.getValue()]}</Chip>,
          meta: { hideBelow: "md" },
        }),
        col.accessor((v) => v.value, {
          id: "value",
          header: "Value",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true },
        }),
        col.accessor((v) => v.ret.status, {
          id: "status",
          header: "Status",
          cell: (c) => <ReturnStatusChip status={c.getValue()} />,
        }),
      ]),
    [],
  );
  return (
    <ListPage
      title="Returns"
      count={m ? m.count : undefined}
      description={
        m
          ? `${formatRWF(m.refunded)} RWF refunded this month · ${waiting} waiting for review`
          : "Returns, inspection and refunds"
      }
      error={data.error && !d ? data.error : undefined}
      onRetry={data.retry}
      actions={
        <>
          <ExportMenu
            title="Returns"
            module="ecommerce"
            noun="returns"
            rows={rows}
            columns={[
              { header: "Ref", value: (v) => v.ret.ref },
              { header: "Order", value: (v) => v.order.ref },
              { header: "Customer", value: (v) => v.customer?.name ?? "" },
              { header: "Reason", value: (v) => REASON_LABEL[v.ret.reason] },
              { header: "Value", value: (v) => v.value },
              { header: "Refund", value: (v) => v.ret.refundAmount },
              {
                header: "Status",
                value: (v) => returnStatusLabel(v.ret.status),
              },
            ]}
          />
          {canCreate ? (
            <Button onClick={() => setQ({ new: "pick" })}>
              <PlusIcon /> New return
            </Button>
          ) : null}
        </>
      }
      kpis={
        m ? (
          <KpiRow>
            <KpiCard
              label="Return rate"
              icon={<RotateCcwIcon />}
              value={formatPercent(m.rate)}
              sub="of delivered orders this month"
            />
            <KpiCard
              label="Waiting review"
              icon={<ClockIcon />}
              value={waiting}
              href="/ecommerce/returns?status=review"
            />
            <KpiCard
              label="Refunded this month"
              icon={<WalletIcon />}
              value={formatCompactRWF(m.refunded)}
              unit="RWF"
              sub={`${m.refundedCount} refunds`}
            />
            <KpiCard
              label="Top reason"
              icon={<BoxesIcon />}
              value={m.reasons[0] ? REASON_LABEL[m.reasons[0][0]] : "–"}
              sub={
                m.reasons[0]
                  ? `${m.reasons[0][1]} return${m.reasons[0][1] === 1 ? "" : "s"}`
                  : undefined
              }
            />
          </KpiRow>
        ) : undefined
      }
      toolbar={
        <ListToolbar
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Return, order, customer or product",
          }}
          chips={{
            options: TABS.map((t) => ({
              value: t,
              label: TAB_LABEL[t],
              count: base.filter((v) => inTab(v.ret, t)).length,
              tone: t === "review" ? ("warning" as const) : undefined,
            })),
            value: q.status,
            onChange: (v) => setQ({ status: v }),
            label: "Status",
          }}
          resultCount={d ? rows.length : undefined}
          noun="returns"
        />
      }
      panel={
        <>
          {q.ret ? (
            <SidePanel
              open
              size="md"
              fullPageOnMobile
              onOpenChange={(o) => !o && setQ({ ret: "" })}
              title={<span className="sr-only">Return {q.ret}</span>}
            >
              <ReturnBody retRef={q.ret} onDone={() => setQ({ ret: "" })} />
            </SidePanel>
          ) : null}
          {q.new ? (
            <NewReturnModal
              orderRef={q.new === "pick" ? "" : q.new}
              onClose={() => setQ({ new: "" })}
              onCreated={(ref) => setQ({ new: "", ret: ref })}
            />
          ) : null}
        </>
      }
    >
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(v) => v.ret.id}
        loading={data.loading && !d}
        onRowClick={(v) => setQ({ ret: v.ret.ref })}
        activeRowId={all.find((v) => v.ret.ref === q.ret)?.ret.id}
        rowTone={(v) => (inTab(v.ret, "review") ? "warning" : undefined)}
        pageSize={15}
        caption="Returns"
        mobileCard={(v) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <MonoRef value={v.ret.ref} />
              <span className="font-semibold tabular-nums">
                {formatRWF(v.value)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">
                {v.customer?.name} · {REASON_LABEL[v.ret.reason]}
              </span>
              <ReturnStatusChip status={v.ret.status} />
            </div>
          </div>
        )}
        empty={
          all.length ? (
            <NoResultsState
              icon={<RotateCcwIcon />}
              what="returns"
              onClear={() => setQ({ status: null, q: null })}
            />
          ) : (
            <EmptyState
              icon={<RotateCcwIcon />}
              title="No returns yet"
              description="Returns from delivered orders show up here."
            />
          )
        }
      />
    </ListPage>
  );
}

function returnSteps(r: Return): Step[] {
  const done = (x?: string) => (x ? ("done" as const) : ("upcoming" as const));
  const closed = r.status === "refunded" || r.status === "rejected";
  return [
    {
      label: "Requested",
      meta: formatDate(r.requestedAt, "short"),
      state: "done",
    },
    {
      label: "Approved",
      meta: r.approvedAt ? formatDate(r.approvedAt, "short") : undefined,
      state:
        r.status === "requested"
          ? "current"
          : done(r.approvedAt ?? r.receivedAt),
    },
    {
      label: "Received",
      meta: r.receivedAt ? formatDate(r.receivedAt, "short") : undefined,
      state: r.status === "approved" ? "current" : done(r.receivedAt),
    },
    {
      label: "Inspect & refund",
      state: closed
        ? "done"
        : r.status === "received" || r.status === "awaiting-approval"
          ? "current"
          : "upcoming",
    },
    {
      label: "Closed",
      meta: r.refundedAt ? formatDate(r.refundedAt, "short") : undefined,
      state: closed ? "done" : "upcoming",
    },
  ];
}

type Cond = InspectInput["lines"][number]["condition"];
type Act = InspectInput["lines"][number]["action"];

/** Return detail with the inspect & refund form (per line: condition, restock or write-off, refund). */
export function ReturnBody({
  retRef,
  onDone,
}: {
  retRef: string;
  onDone?: () => void;
}) {
  const q = useQuery(() => ecommerceApi.getReturn(retRef), [retRef]);
  const canEdit = useCan("ecommerce", "edit", { department: "ecommerce" });
  const { user } = useSession();
  const [cond, setCond] = useState<Record<string, Cond>>({});
  const [act, setAct] = useState<Record<string, Act>>({});
  const [type, setType] = useState<InspectInput["refundType"]>("full");
  const [partial, setPartial] = useState<number | null>(null);
  const [withDelivery, setWithDelivery] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("momo");
  const [reject, setReject] = useState(false);
  const [busy, setBusy] = useState(false);
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState title="This return doesn't exist." />
    ) : (
      <ErrorState
        title="Couldn't load the return"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={9} />;
  const d = q.data;
  const r = d.ret;
  const inspecting = r.status === "received" || r.status === "approved";
  const lines = d.items.map((it, i) => {
    const c =
      cond[it.rl.orderLineId] ??
      it.rl.condition ??
      (r.reason === "damaged" || r.reason === "defective"
        ? "damaged"
        : "like-new");
    const a =
      act[it.rl.orderLineId] ??
      it.rl.action ??
      (c === "damaged" ? "write-off" : "restock");
    return { it, c, a, refund: it.rl.refund ?? it.value, stock: d.stock[i]! };
  });
  const full =
    lines.reduce((s, l) => s + l.refund, 0) +
    (withDelivery ? d.order.deliveryFee : 0);
  const amount = type === "partial" ? (partial ?? 0) : full;
  const writeOff = lines
    .filter((l) => l.a === "write-off")
    .reduce((s, l) => s + l.it.product.cost * l.it.rl.qty, 0);
  const restockUnits = lines
    .filter((l) => l.a === "restock")
    .reduce((s, l) => s + l.it.rl.qty, 0);
  const phone = d.order.payerPhone ?? d.customer?.contact.phone;
  const big = amount > 200_000;
  const complete = async () => {
    if (type === "partial" && (!partial || partial > full))
      return notify.error(
        `Enter a partial amount up to ${formatRWF(full)} RWF.`,
      );
    setBusy(true);
    try {
      const res = await ecommerceApi.completeReturn(r.id, {
        lines: lines.map((l) => ({
          orderLineId: l.it.rl.orderLineId,
          condition: l.c,
          action: l.a,
          refund:
            type === "partial"
              ? Math.round((l.refund / Math.max(1, full)) * amount)
              : l.refund,
        })),
        refundType: type,
        amount,
        method: type === "store-credit" ? undefined : method,
        to: method === "momo" || method === "airtel" ? phone : undefined,
        refundDelivery: withDelivery,
      });
      if ("pending" in res && res.pending)
        notify.warning(`Refund of ${formatRWF(amount)} RWF sent for approval`, {
          description:
            "Over 200,000 RWF: Finance approves it before the money goes out.",
        });
      else
        notify.success(
          `${r.ref} refunded · ${formatRWF(amount)} RWF`,
          `${restockUnits ? `${restockUnits} back in stock. ` : ""}${writeOff ? `Write-off ${formatRWF(writeOff)} at cost.` : ""}`,
        );
      onDone?.();
    } catch (e) {
      notify.error("Couldn't complete the return.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-5">
      <DetailPanelHeader
        refText={r.ref}
        status={<ReturnStatusChip status={r.status} />}
        tracker={r.status === "rejected" ? undefined : returnSteps(r)}
      />
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-[12px] border border-line p-3 text-sm">
        <div className="flex items-center gap-3">
          <PersonAvatar name={d.customer?.name ?? "?"} />
          <div>
            <div className="font-medium">{d.customer?.name}</div>
            <div className="text-xs text-ink-4">
              {phone ? maskPhone(phone) : ""}
            </div>
          </div>
        </div>
        <div className="text-[13px]">
          <Link
            href={`/ecommerce/orders?order=${d.order.ref}`}
            className="font-mono text-brand hover:underline"
          >
            {d.order.ref}
          </Link>
          <div className="text-xs text-ink-4">
            delivered{" "}
            {d.order.deliveredAt
              ? formatDate(d.order.deliveredAt, "short")
              : "–"}{" "}
            · {d.order.paymentStatus}
          </div>
        </div>
        <div className="text-right">
          <div className="font-semibold tabular-nums">{formatRWF(d.value)}</div>
          <Chip tone={d.withinPolicy ? "success" : "warning"}>
            {d.withinPolicy
              ? "Within 7-day policy"
              : `${d.deliveredDaysAgo} days after delivery`}
          </Chip>
        </div>
      </div>
      <section>
        <h3 className="mb-1 font-semibold">Customer&apos;s reason</h3>
        <p className="rounded-[12px] bg-subtle px-3 py-2 text-sm">
          {REASON_LABEL[r.reason]}
          {r.note ? ` · “${r.note}”` : ""}
        </p>
      </section>

      <section aria-label="Inspection">
        <h3 className="mb-2 font-semibold">
          {inspecting ? "Inspection" : "Items"}
        </h3>
        <ul className="divide-y divide-line">
          {lines.map((l) => (
            <li
              key={l.it.rl.orderLineId}
              className="flex flex-wrap items-center gap-3 py-3"
            >
              <ProductThumb product={l.it.product} size="sm" />
              <div className="min-w-32 flex-1">
                <div className="text-sm font-medium">{l.it.product.name}</div>
                <div className="text-xs text-ink-4">
                  {l.it.rl.qty} × · refund {formatRWF(l.refund)}
                </div>
              </div>
              {inspecting && canEdit ? (
                <>
                  <Select
                    value={l.c}
                    onValueChange={(v) => {
                      setCond({ ...cond, [l.it.rl.orderLineId]: v as Cond });
                      if (!act[l.it.rl.orderLineId])
                        setAct({
                          ...act,
                          [l.it.rl.orderLineId]:
                            v === "damaged" ? "write-off" : "restock",
                        });
                    }}
                  >
                    <SelectTrigger
                      className="h-8 w-28"
                      aria-label={`Condition of ${l.it.product.name}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="like-new">Like new</SelectItem>
                      <SelectItem value="opened">Opened</SelectItem>
                      <SelectItem value="damaged">Damaged</SelectItem>
                    </SelectContent>
                  </Select>
                  <SegmentedControl
                    size="sm"
                    aria-label={`Action for ${l.it.product.name}`}
                    value={l.a}
                    onChange={(v) =>
                      setAct({ ...act, [l.it.rl.orderLineId]: v })
                    }
                    segments={[
                      { value: "restock", label: "Restock" },
                      { value: "write-off", label: "Write off" },
                    ]}
                  />
                </>
              ) : l.it.rl.action ? (
                <Chip
                  tone={l.it.rl.action === "restock" ? "success" : "danger"}
                >
                  {l.it.rl.action === "restock" ? "Restocked" : "Written off"}
                </Chip>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {inspecting && canEdit ? (
        <>
          <StockImpactCallout
            changes={lines.map((l) =>
              l.a === "restock"
                ? {
                    product: l.it.product,
                    from: l.stock.onHand,
                    to: l.stock.onHand + l.it.rl.qty,
                  }
                : {
                    product: l.it.product,
                    from: l.stock.onHand,
                    to: l.stock.onHand,
                    loss: l.it.product.cost * l.it.rl.qty,
                  },
            )}
          />
          <section
            aria-label="Refund"
            className="flex flex-col gap-3 rounded-[12px] border border-line p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Refund amount</h3>
              <SegmentedControl
                size="sm"
                aria-label="Refund type"
                value={type}
                onChange={setType}
                segments={[
                  { value: "full", label: "Full" },
                  { value: "partial", label: "Partial" },
                  { value: "store-credit", label: "Store credit" },
                ]}
              />
            </div>
            {type === "partial" ? (
              <MoneyField
                aria-label="Partial refund amount"
                value={partial}
                max={full}
                onChange={setPartial}
              />
            ) : (
              <div className="text-2xl font-semibold tabular-nums">
                {formatRWF(amount)}{" "}
                <span className="text-sm font-normal text-ink-4">RWF</span>
              </div>
            )}
            <label className="flex items-center gap-3 text-sm">
              <Switch
                checked={withDelivery}
                onCheckedChange={setWithDelivery}
              />
              <span>
                Refund delivery fee ({formatRWF(d.order.deliveryFee)})
                <span className="block text-xs text-ink-4">
                  Policy: not refunded when the item was delivered as ordered
                </span>
              </span>
            </label>
            {type !== "store-credit" ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">Refund method</span>
                <SegmentedControl
                  aria-label="Refund method"
                  value={method}
                  onChange={setMethod}
                  segments={[
                    { value: "momo", label: "MoMo (original)" },
                    { value: "cash", label: "Cash" },
                    { value: "bank", label: "Bank transfer" },
                  ]}
                />
                {method === "momo" && phone ? (
                  <span className="text-xs text-ink-4">
                    To {maskPhone(phone)}
                  </span>
                ) : null}
              </div>
            ) : null}
            <p className="flex items-center gap-2 rounded-[12px] bg-success-tint px-3 py-2 text-[13px] text-success">
              <CheckCircle2Icon className="size-4 shrink-0" aria-hidden />{" "}
              Customer receives {formatRWF(amount)} RWF
              {restockUnits ? ` · stock +${restockUnits}` : ""}
              {writeOff && d.seesCost
                ? ` · write-off ${formatRWF(writeOff)}`
                : ""}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-ink-4">
              <InfoIcon className="size-3.5" aria-hidden /> Refunds over 200,000
              RWF need Finance approval.
              {big ? " This one will wait for it." : ""}
            </p>
          </section>
          <div className="flex flex-wrap gap-2 [&>*]:flex-1">
            <Button
              variant="outline"
              className="text-danger"
              onClick={() => setReject(true)}
            >
              Reject return
            </Button>
            <Button onClick={() => void complete()} disabled={busy}>
              {big
                ? `Send ${formatRWF(amount)} for approval`
                : `Complete & refund ${formatRWF(amount)} RWF`}
            </Button>
          </div>
        </>
      ) : null}

      {r.status === "requested" && canEdit ? (
        <div className="flex flex-wrap gap-2 [&>*]:flex-1">
          <Button
            variant="outline"
            className="text-danger"
            onClick={() => setReject(true)}
          >
            Reject
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await ecommerceApi.approveReturn(r.id);
                notify.success(`${r.ref} approved · pickup arranged`);
              } catch (e) {
                notify.error("Couldn't approve.", {
                  description: errorText(e),
                });
              }
            }}
          >
            Approve
          </Button>
          <Button
            onClick={async () => {
              try {
                await ecommerceApi.receiveReturn(r.id, user?.name ?? "Store");
                notify.success(`${r.ref} received · ready for inspection`);
              } catch (e) {
                notify.error("Couldn't receive.", {
                  description: errorText(e),
                });
              }
            }}
          >
            <PackageCheckIcon /> Mark received
          </Button>
        </div>
      ) : null}
      {r.status === "awaiting-approval" ? (
        <p className="flex items-center gap-2 rounded-[12px] bg-warning-soft px-3 py-2 text-sm text-warning">
          <ClockIcon className="size-4" aria-hidden /> Refund of{" "}
          {formatRWF(r.refundAmount)} RWF is waiting for Finance approval
          {d.approvals[0] ? ` (step ${d.approvals[0].step ?? 1})` : ""}.
        </p>
      ) : null}
      {r.status === "refunded" ? (
        <p className="flex items-center gap-2 rounded-[12px] bg-success-tint px-3 py-2 text-sm text-success">
          <CheckCircle2Icon className="size-4" aria-hidden /> Refunded{" "}
          {formatRWF(r.refundAmount)} RWF
          {r.refundedAt ? ` on ${formatDate(r.refundedAt, "short")}` : ""}
          {r.refundMethod ? ` · ${r.refundMethod}` : ""}.
        </p>
      ) : null}
      {r.status === "rejected" ? (
        <p className="rounded-[12px] bg-subtle px-3 py-2 text-sm text-ink-3">
          Rejected{r.rejectReason ? `: ${r.rejectReason}` : ""}.
        </p>
      ) : null}
      {reject ? <RejectModal ret={r} onClose={() => setReject(false)} /> : null}
    </div>
  );
}

function RejectModal({ ret, onClose }: { ret: Return; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string>();
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Reject ${ret.ref}?`}
      description="The customer gets an SMS with the reason. Nothing is refunded."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await ecommerceApi.rejectReturn(ret.id, reason);
                notify.success(`${ret.ref} rejected`);
                onClose();
              } catch (e) {
                setErr(errorText(e));
              }
            }}
          >
            Reject return
          </Button>
        </>
      }
    >
      <FormField label="Reason" htmlFor="rj" required error={err}>
        <Textarea
          id="rj"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Returned after 14 days, outside the 7-day policy"
        />
      </FormField>
    </Modal>
  );
}

/** New return from a delivered order: pick lines and quantities, reason and note. */
function NewReturnModal({
  orderRef: initial,
  onClose,
  onCreated,
}: {
  orderRef: string;
  onClose: () => void;
  onCreated: (ref: string) => void;
}) {
  const [orderRef, setOrderRef] = useState(initial);
  const [typed, setTyped] = useState(initial);
  const q = useQuery(
    () =>
      orderRef
        ? ecommerceApi.getReturnable(orderRef)
        : Promise.resolve(undefined),
    [orderRef],
  );
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState<Return["reason"]>("damaged");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string>();
  const submit = async () => {
    if (!q.data) return setErr("Find the order first.");
    const lines = Object.entries(qty)
      .filter(([, n]) => n > 0)
      .map(([orderLineId, n]) => ({ orderLineId, qty: n }));
    try {
      const r = await ecommerceApi.createReturn(
        q.data.order.id,
        lines,
        reason,
        note,
      );
      notify.success(`${r.ref} created`, "Approve it and arrange the pickup.");
      onCreated(r.ref);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <Modal
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title="New return"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>Create return</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Order"
          htmlFor="nr-order"
          required
          error={q.error ? errorText(q.error) : undefined}
          helper="Only delivered orders can be returned"
        >
          <div className="flex gap-2">
            <Input
              id="nr-order"
              value={typed}
              onChange={(e) => setTyped(e.target.value.toUpperCase())}
              placeholder="ORD-2026-01017"
            />
            <Button variant="outline" onClick={() => setOrderRef(typed.trim())}>
              Find
            </Button>
          </div>
        </FormField>
        {q.data ? (
          <ul className="divide-y divide-line rounded-[12px] border border-line">
            {q.data.items.map((it) => (
              <li
                key={it.line.id}
                className={cn(
                  "flex items-center gap-3 p-3",
                  it.left <= 0 && "opacity-50",
                )}
              >
                <ProductThumb product={it.product} size="xs" />
                <span className="min-w-0 flex-1 text-sm">
                  {it.product.name}
                  <span className="block text-xs text-ink-4">
                    {it.left} of {it.line.qty} returnable
                  </span>
                </span>
                <QtyStepper
                  value={qty[it.line.id] ?? 0}
                  min={0}
                  max={Math.max(0, it.left)}
                  size="sm"
                  label={`Return quantity of ${it.product.name}`}
                  onChange={(n) => setQty({ ...qty, [it.line.id]: n })}
                />
              </li>
            ))}
          </ul>
        ) : null}
        <FormField label="Reason" htmlFor="nr-reason" required>
          <Select
            value={reason}
            onValueChange={(v) => setReason(v as Return["reason"])}
          >
            <SelectTrigger id="nr-reason">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(REASON_LABEL).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="What the customer said" htmlFor="nr-note" error={err}>
          <Textarea
            id="nr-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Box was crushed, one earbud doesn't charge."
          />
        </FormField>
      </div>
    </Modal>
  );
}

/** Return page (phone / deep link). */
export function ReturnPage({ retRef }: { retRef: string }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/ecommerce/returns"
        className="text-sm text-ink-3 hover:underline"
      >
        ← Returns
      </Link>
      <Panel>
        <ReturnBody retRef={retRef} />
      </Panel>
    </div>
  );
}
