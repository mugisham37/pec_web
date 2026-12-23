"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  BadgePercentIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ClockIcon,
  EyeIcon,
  FileTextIcon,
  HandshakeIcon,
  LineChartIcon,
  MapPinIcon,
  PlusIcon,
  TimerIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import {
  DetailGrid,
  KpiCard,
  KpiRow,
  ListCard,
  Panel,
} from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { EntityHeader } from "@/components/blocks/entity-header";
import { Modal } from "@/components/blocks/overlays";
import type { BoardColumn } from "@/components/blocks/schedule";
import {
  EmptyState,
  ErrorState,
  NoResultsState, NotFoundState } from "@/components/blocks/states";
import { ActivityTimeline, Tracker } from "@/components/blocks/timeline";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import { KanbanPage } from "@/components/sections/scaffold/kanban-page";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { LedgerPaymentModal } from "@/components/sections/shared/payments";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { ProgressBar } from "@/components/ui/progress-bar";
import { KeyValueRow } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  realEstateApi,
  useMutation,
  useQuery,
  type ApiError,
} from "@/data/api";
import { everyPage, useCursorList } from "@/hooks/use-cursor-list";
import type { DealView } from "@/data/api/real-estate-ops";
import { addDays, daysBetween, today } from "@/data/clock";
import { imageFor } from "@/data/media";
import {
  DEAL_FLOW,
  dealCommission,
  dealMoveError,
  dealValue,
  STAGE_NAME,
} from "@/data/selectors";
import type { Deal, DealStage } from "@/domain/real-estate";
import { errorText, notify } from "@/lib/feedback";
import { formatCompactRWF, formatDate, formatRWF } from "@/lib/format";
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";

const KIND: Record<Deal["kind"], string> = {
  plot: "Plot",
  house: "House",
  apartment: "Apartment",
  commercial: "Commercial",
};
const STAGE_COLOR: Record<DealStage, string> = {
  listed: "var(--ink-4)",
  offer: "var(--warning-fill)",
  "under-contract": "var(--brand)",
  completed: "var(--success)",
  withdrawn: "var(--ink-4)",
};
const m = (n: number) => `${formatCompactRWF(n)}`;
const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

/** Next step on a deal: the one action that moves it forward. */
function nextStep(d: Deal): { label: string; to?: DealStage } {
  if (d.stage === "listed") return { label: "Record offer", to: "offer" };
  if (d.stage === "offer") return { label: "Agree sale", to: "under-contract" };
  if (d.stage === "under-contract")
    return (d.agreedPrice ?? d.price) - d.paid > 0
      ? { label: "Record buyer payment" }
      : { label: "Transfer title", to: "completed" };
  return { label: "" };
}

/** S18 deal card: photo, type, ref, title, location, asking | offer, buyer, payment progress, commission, days in stage. */
export function DealCard({ v }: { v: DealView }) {
  const d = v.deal;
  const days = daysBetween(d.stageEnteredAt, today());
  const owed = (d.agreedPrice ?? d.price) - d.paid;
  return (
    <div className="flex flex-col gap-2">
      <div className="relative mr-7">
        <StockImage
          src={d.photo ?? imageFor("properties", d.id)}
          alt=""
          ratio="16/9"
          className="rounded-[10px]"
        />
        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink/75 px-1.5 py-0.5 text-[11px] font-medium text-white">
          {KIND[d.kind]}
        </span>
        <span className="absolute top-1.5 left-1.5 rounded-md bg-surface/90 px-1.5 py-0.5 font-mono text-[10px]">
          {d.ref}
        </span>
      </div>
      <div>
        <div className="text-sm leading-snug font-semibold">{d.title}</div>
        <div className="flex items-center gap-1 text-xs text-ink-4">
          <MapPinIcon className="size-3" /> {d.location}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <div className="text-ink-4">Asking</div>
          <div className="text-sm font-semibold tabular-nums">{m(d.price)}</div>
        </div>
        {d.stage === "offer" && d.offer ? (
          <div className="rounded-control bg-warning-soft px-2 py-0.5">
            <div className="text-ink-3">
              Offer{d.offer.amount === d.price ? " = asking" : ""}
            </div>
            <div className="text-sm font-semibold tabular-nums">
              {m(d.offer.amount)}
            </div>
          </div>
        ) : d.stage === "under-contract" || d.stage === "completed" ? (
          <div>
            <div className="text-ink-4">Agreed</div>
            <div className="text-sm font-semibold tabular-nums">
              {m(d.agreedPrice ?? d.price)}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1 text-ink-3">
            <EyeIcon className="size-3" /> {d.viewings} viewing
            {d.viewings === 1 ? "" : "s"}
          </div>
        )}
      </div>
      {d.buyer ? (
        <div className="flex items-center gap-1.5 text-xs">
          <UserIcon className="size-3 text-ink-4" /> {d.buyer}
          {d.offer?.counter && d.stage === "offer" ? (
            <Chip tone="info">Counter-offer sent</Chip>
          ) : null}
        </div>
      ) : null}
      {d.stage === "under-contract" ? (
        <div className="flex flex-col gap-1">
          <ProgressBar
            value={d.paid / (d.agreedPrice ?? d.price)}
            tone={owed ? "brand" : "success"}
            label={`Buyer paid ${Math.round((d.paid / (d.agreedPrice ?? d.price)) * 100)}%`}
          />
          <span className="text-xs text-ink-3 tabular-nums">
            Paid {m(d.paid)} of {m(d.agreedPrice ?? d.price)} ·{" "}
            {Math.round((d.paid / (d.agreedPrice ?? d.price)) * 100)}%
          </span>
          {!owed ? <Chip tone="warning">Next: transfer title</Chip> : null}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2 border-t border-divider pt-2 text-xs">
        {d.stage === "completed" ? (
          <Chip tone="success" className="[&_svg]:size-3">
            <CheckCircle2Icon /> Completed{" "}
            {d.closedAt ? formatDate(d.closedAt, "short") : ""}
          </Chip>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex items-center gap-1 whitespace-nowrap text-ink-3">
                <BadgePercentIcon className="size-3.5 text-success" /> Comm.{" "}
                {m(dealCommission(d))} ({pct(d.commissionBps)})
              </span>
            </TooltipTrigger>
            <TooltipContent>Per listing agreement</TooltipContent>
          </Tooltip>
        )}
        {d.stage === "completed" ? (
          <span className="whitespace-nowrap text-ink-3">
            Comm. {m(v.commission?.amount ?? dealCommission(d))}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-ink-3">
            <ClockIcon className="size-3" />{" "}
            <span className="whitespace-nowrap">{days} d in stage</span>
          </span>
        )}
        {v.owner ? <PersonAvatar name={v.owner.name} size="xs" /> : null}
      </div>
    </div>
  );
}

const SPEC = {
  view: {
    ...parseAsEnum(["pipeline", "list"] as const),
    default: "pipeline" as "pipeline" | "list",
  },
  q: { ...parseAsString, default: "" },
  kind: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  mine: { ...parseAsBoolean, default: false },
  move: { ...parseAsString, default: "" },
  to: { ...parseAsString, default: "" },
  new: { ...parseAsString, default: "" },
};
const col = createColumnHelper<typeof dataTableFeatures, DealView>();

/** S18 /real-estate/sales: pipeline board (stage moves through guarded modals) or list. */
export function SalesPipeline() {
  const router = useRouter();
  const { user } = useSession();
  const [q, setQ] = useQueryStates(SPEC);
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const filters = {
    q: q.q.trim() || undefined,
    kind: q.kind.join(",") || undefined,
    ownerId: q.mine ? user?.id : undefined,
  };
  const year = today().slice(0, 4);
  // shortcut: the board shows 100 deals (column totals cover all); the list pages through every one.
  const data = useQuery(() => realEstateApi.pageSales({ ...filters, board: "true", limit: 100 }), [JSON.stringify(filters)]);
  const list = useCursorList(realEstateApi.pageSales, filters, 25);
  const board = data.data?.items ?? [];
  const k = data.data?.kpis;
  const stage = (s: string) => data.data?.stages?.find((x) => x.stage === s);
  const pipeline = DEAL_FLOW.filter((s) => s !== "completed").reduce((n, s) => n + (stage(s)?.value ?? 0), 0);
  const columns: BoardColumn[] = DEAL_FLOW.map((s) => {
    const value = stage(s)?.value ?? 0;
    return {
      id: s,
      name: s === "completed" ? `Completed ${year}` : STAGE_NAME[s],
      color: STAGE_COLOR[s],
      meta: (
        <span className="flex flex-col gap-1">
          <span className="font-semibold text-ink tabular-nums">
            {m(value)} RWF
          </span>
          {/* Completed isn't pipeline, so it shows its total without a share. */}
          {s !== "completed" && pipeline ? (
            <ProgressBar
              value={value / pipeline}
              label={`${Math.round((value / pipeline) * 100)}% of pipeline`}
            />
          ) : null}
          {s !== "completed" && pipeline ? (
            <span className="text-ink-4">
              {Math.round((value / pipeline) * 100)}% of pipeline
            </span>
          ) : null}
        </span>
      ),
    };
  });
  const moving = q.move ? board.find((v) => v.deal.ref === q.move) : undefined;
  const onMove = (id: string, column: string) => {
    const v = board.find((x) => x.deal.id === id);
    if (!v || v.deal.stage === column) return;
    if (!canEdit) return notify.error("You can only view deals.");
    setQ({ move: v.deal.ref, to: column });
  };

  const listCols = col.columns([
    col.accessor((v) => v.deal.title, {
      id: "title",
      header: "Property",
      cell: (c) => (
        <span className="flex min-w-56 items-center gap-3">
          <StockImage
            src={
              c.row.original.deal.photo ??
              imageFor("properties", c.row.original.deal.id)
            }
            alt=""
            ratio="4/3"
            className="w-16 shrink-0 rounded-control"
          />
          <span>
            <span className="block font-medium">{c.getValue()}</span>
            <span className="text-xs text-ink-4">
              {c.row.original.deal.ref} · {KIND[c.row.original.deal.kind]} ·{" "}
              {c.row.original.deal.location}
            </span>
          </span>
        </span>
      ),
    }),
    col.accessor((v) => DEAL_FLOW.indexOf(v.deal.stage), {
      id: "stage",
      header: "Stage",
      enableSorting: false,
      cell: (c) => (
        <Chip
          tone={
            c.row.original.deal.stage === "completed"
              ? "success"
              : c.row.original.deal.stage === "withdrawn"
                ? "neutral"
                : "info"
          }
        >
          {STAGE_NAME[c.row.original.deal.stage]}
        </Chip>
      ),
    }),
    col.accessor((v) => v.deal.price, {
      id: "price",
      header: "Asking",
      cell: (c) => (
        <span className="tabular-nums">{formatRWF(c.getValue())}</span>
      ),
      meta: { numeric: true },
    }),
    col.accessor((v) => v.deal.buyer ?? "", {
      id: "buyer",
      header: "Buyer",
      enableSorting: false,
      cell: (c) =>
        c.getValue() || <span className="text-ink-4">No buyer yet</span>,
      meta: { hideBelow: "md" },
    }),
    col.accessor((v) => dealCommission(v.deal), {
      id: "comm",
      header: "Commission",
      enableSorting: false,
      cell: (c) => (
        <span className="tabular-nums">{formatRWF(c.getValue())}</span>
      ),
      meta: { numeric: true, hideBelow: "lg" },
    }),
  ]);

  return (
    <>
      <ListPage
        title="Property sales"
        count={k ? k.active : undefined}
        description={
          k
            ? `${k.active} active · ${k.completedThisYear.length} completed this year · ${m(k.pipeline)} RWF in pipeline`
            : "Sales PEC handles as agent"
        }
        actions={
          <>
            <ExportMenu
              title="Property sales"
              module="real-estate"
              noun="sales"
              rows={() => everyPage(realEstateApi.pageSales, filters)}
              count={list.total}
              columns={[
                { header: "Ref", value: (v) => v.deal.ref },
                { header: "Property", value: (v) => v.deal.title },
                { header: "Stage", value: (v) => STAGE_NAME[v.deal.stage] },
                { header: "Asking", value: (v) => v.deal.price },
                { header: "Agreed", value: (v) => v.deal.agreedPrice ?? "" },
                { header: "Buyer", value: (v) => v.deal.buyer ?? "" },
                { header: "Paid", value: (v) => v.deal.paid },
                { header: "Commission", value: (v) => dealCommission(v.deal) },
              ]}
            />
            {canCreate ? (
              <Button onClick={() => setQ({ new: "1" })}>
                <PlusIcon /> New listing
              </Button>
            ) : null}
          </>
        }
        kpis={
          k ? (
            <KpiRow>
              <KpiCard
                label="Pipeline value"
                icon={<LineChartIcon />}
                value={m(k.pipeline)}
                unit="RWF"
                valueTitle={formatRWF(k.pipeline, true)}
                sub={`${k.active} active deals`}
              />
              <KpiCard
                label="Expected commission"
                icon={<BadgePercentIcon />}
                value={m(k.expectedCommission)}
                unit="RWF"
                sub="At agreed or offer price"
                href="/real-estate/commissions?tab=sale"
              />
              <KpiCard
                label="Received from buyers"
                icon={<WalletIcon />}
                value={m(k.receivedFromBuyers)}
                unit="RWF"
                sub={`Of ${m(k.contractValue)} under contract`}
              />
              <KpiCard
                label="Avg. days to close"
                icon={<TimerIcon />}
                value={
                  k.avgDaysToClose !== undefined
                    ? Math.round(k.avgDaysToClose)
                    : "–"
                }
                format={String}
                sub="Listing to completion"
              />
            </KpiRow>
          ) : (
            <KpiRow>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[112px] rounded-card" />
              ))}
            </KpiRow>
          )
        }
        toolbar={
          <ListToolbar
            search={{
              value: q.q,
              onChange: (v) => setQ({ q: v }),
              placeholder: "Property, buyer or seller",
            }}
            filters={[
              {
                key: "kind",
                label: "Type",
                value: q.kind,
                onChange: (kind) => setQ({ kind }),
                options: Object.entries(KIND).map(([value, label]) => ({
                  value,
                  label,
                })),
              },
            ]}
            view={{
              value: q.view,
              onChange: (view) => setQ({ view }),
              options: [
                { value: "pipeline", label: "Pipeline" },
                { value: "list", label: "List" },
              ],
            }}
            exportMenu={
              <label className="flex items-center gap-2 text-sm text-ink-3">
                <Switch
                  checked={q.mine}
                  onCheckedChange={(v) => setQ({ mine: v || null })}
                />{" "}
                My deals
              </label>
            }
            resultCount={data.data ? (q.view === "pipeline" ? data.data.total : list.total) : undefined}
            noun="deals"
          />
        }
        error={data.error && !data.data ? data.error : undefined}
        onRetry={data.retry}
      >
        {q.view === "pipeline" ? (
          <KanbanPage
            columns={columns}
            items={board.map((v) => ({
              id: v.deal.id,
              name: v.deal.title,
              column: v.deal.stage,
              v,
            }))}
            loading={data.loading && !data.data}
            onMove={onMove}
            renderCard={(it) => (
              <Link
                href={`/real-estate/sales/${it.v.deal.ref}`}
                className="block"
              >
                <DealCard v={it.v} />
              </Link>
            )}
            empty={
              <EmptyState
                icon={<HandshakeIcon />}
                title="No properties for sale yet."
                description="List a property to start tracking offers and commission."
                action={
                  canCreate ? (
                    <Button onClick={() => setQ({ new: "1" })}>
                      New listing
                    </Button>
                  ) : undefined
                }
              />
            }
          />
        ) : (
          <DataTable
            views="sales"
            exportName="Sales"
            {...list.table}
            columns={listCols}
            getRowId={(v) => v.deal.id}
            onRowClick={(v) => router.push(`/real-estate/sales/${v.deal.ref}`)}
            caption="Property sales"
            empty={
              <NoResultsState
                icon={<HandshakeIcon />}
                what="deals"
                onClear={() => setQ({ q: null, kind: null, mine: null })}
              />
            }
            mobileCard={(v) => (
              <div className="flex items-center gap-3">
                <StockImage
                  src={v.deal.photo ?? imageFor("properties", v.deal.id)}
                  alt=""
                  ratio="1/1"
                  className="w-16 shrink-0 rounded-control"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{v.deal.title}</div>
                  <div className="text-xs text-ink-4">
                    Asking {m(v.deal.price)} · comm. {m(dealCommission(v.deal))}
                  </div>
                </div>
                <Chip tone={v.deal.stage === "completed" ? "success" : "info"}>
                  {STAGE_NAME[v.deal.stage]}
                </Chip>
              </div>
            )}
          />
        )}
      </ListPage>
      {moving && q.to ? (
        <StageMoveModal
          v={moving}
          to={q.to as DealStage}
          onClose={() => setQ({ move: null, to: null })}
        />
      ) : null}
      {q.new ? (
        <NewListingModal
          onClose={() => setQ({ new: null })}
          onCreated={(d) => router.push(`/real-estate/sales/${d.ref}`)}
        />
      ) : null}
    </>
  );
}

/** One form per transition; the guard (dealMoveError) explains what's missing before submit. */
export function StageMoveModal({
  v,
  to,
  onClose,
}: {
  v: DealView;
  to: DealStage;
  onClose: () => void;
}) {
  const d = v.deal;
  const [buyer, setBuyer] = useState(d.buyer ?? "");
  const [offerAmount, setOfferAmount] = useState<number | null>(
    d.offer?.amount ?? null,
  );
  const [offerExpires, setOfferExpires] = useState(addDays(today(), 7));
  const [agreedPrice, setAgreedPrice] = useState<number | null>(
    d.agreedPrice ?? d.offer?.amount ?? d.price,
  );
  const [agreementDocument, setDoc] = useState(d.agreementDocument ?? "");
  const [titleTransferOn, setTitle] = useState(today());
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [paying, setPaying] = useState(false);
  const run = useMutation(realEstateApi.moveDealStage);
  const input = {
    buyer,
    offerAmount: offerAmount ?? 0,
    offerExpires,
    agreedPrice: agreedPrice ?? 0,
    agreementDocument: agreementDocument || undefined,
    titleTransferOn,
    reason,
  };
  const blocked =
    to === "completed"
      ? dealMoveError(d, to, { titleTransferOn: today() })
      : DEAL_FLOW.includes(to) &&
          DEAL_FLOW.indexOf(to) > DEAL_FLOW.indexOf(d.stage) + 1
        ? dealMoveError(d, to)
        : undefined;
  const submit = async () => {
    const err = dealMoveError(d, to, input);
    if (err) return setError(err);
    try {
      const r = await run.run(d.id, to, input);
      if (to === "offer")
        notify.success(
          `Offer of ${formatRWF(input.offerAmount, true)} recorded from ${buyer.trim()}`,
        );
      else if (to === "completed")
        notify.success(
          `Sale completed · commission ${formatRWF(r.commission?.amount ?? 0, true)} added to Commissions`,
        );
      else notify.success(`${d.ref} moved to ${STAGE_NAME[to]}`);
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  };
  if (paying)
    return <BuyerPaymentModal v={v} onClose={() => setPaying(false)} />;
  const title =
    to === "offer"
      ? "Record offer"
      : to === "under-contract"
        ? "Move to Under contract"
        : to === "completed"
          ? "Complete the sale"
          : to === "withdrawn"
            ? "Withdraw listing"
            : d.stage === "withdrawn"
              ? "Relist property"
              : "Offer declined";
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={`${d.ref} · ${d.title}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {blocked ? null : (
            <Button
              variant={to === "withdrawn" ? "destructive" : "default"}
              onClick={submit}
              disabled={run.pending}
            >
              {run.pending ? "Saving…" : title}
            </Button>
          )}
        </>
      }
    >
      {blocked ? (
        <div className="flex flex-col gap-3">
          <p
            role="alert"
            className="rounded-control bg-warning-soft px-3 py-2 text-sm"
          >
            {blocked}
          </p>
          {to === "completed" && blocked.startsWith("Buyer") ? (
            <Button onClick={() => setPaying(true)}>
              Record buyer payment
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {to === "offer" ? (
            <>
              <FormField label="Buyer" htmlFor="sm-buyer" required>
                <Input
                  id="sm-buyer"
                  value={buyer}
                  onChange={(e) => setBuyer(e.target.value)}
                  placeholder="Full name or company"
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Offer"
                  htmlFor="sm-offer"
                  required
                  helper={`Asking ${formatRWF(d.price, true)}`}
                >
                  <MoneyField
                    id="sm-offer"
                    value={offerAmount}
                    onChange={setOfferAmount}
                  />
                </FormField>
                <FormField label="Offer expires" htmlFor="sm-exp" required>
                  <IsoDatePicker
                    id="sm-exp"
                    value={offerExpires}
                    onChange={setOfferExpires}
                  />
                </FormField>
              </div>
            </>
          ) : null}
          {to === "under-contract" ? (
            <>
              <FormField
                label="Agreed price"
                htmlFor="sm-agreed"
                required
                helper={`Commission ${pct(d.commissionBps)} = ${formatRWF(Math.round(((agreedPrice ?? 0) * d.commissionBps) / 10_000), true)}`}
              >
                <MoneyField
                  id="sm-agreed"
                  value={agreedPrice}
                  onChange={setAgreedPrice}
                />
              </FormField>
              <FormField
                label="Signed sale agreement"
                htmlFor="sm-doc"
                required
                helper={
                  agreementDocument || "PDF or photo of the signed agreement"
                }
              >
                <Input
                  id="sm-doc"
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(e) => setDoc(e.target.files?.[0]?.name ?? "")}
                />
              </FormField>
            </>
          ) : null}
          {to === "completed" ? (
            <>
              <p className="text-sm text-ink-3">
                Buyer has paid {formatRWF(d.paid, true)} in full. Completing
                creates the commission of {formatRWF(dealCommission(d), true)}{" "}
                in Commissions as outstanding until the seller pays it.
              </p>
              <FormField
                label="Title transferred on"
                htmlFor="sm-title"
                required
              >
                <IsoDatePicker
                  id="sm-title"
                  value={titleTransferOn}
                  onChange={setTitle}
                />
              </FormField>
            </>
          ) : null}
          {to === "withdrawn" ? (
            <FormField label="Reason" htmlFor="sm-reason" required>
              <Textarea
                id="sm-reason"
                value={reason}
                maxLength={200}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Seller took it off the market"
              />
            </FormField>
          ) : null}
          {to === "listed" ? (
            <p className="text-sm text-ink-3">
              {d.stage === "offer"
                ? `The offer from ${d.buyer} is cleared and the property goes back to Listed.`
                : "The property goes back on the market."}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

function BuyerPaymentModal({
  v,
  onClose,
}: {
  v: DealView;
  onClose: () => void;
}) {
  const d = v.deal;
  const owed = (d.agreedPrice ?? d.price) - d.paid;
  return (
    <LedgerPaymentModal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Record buyer payment"
      description={`${d.buyer ?? "Buyer"} · ${formatRWF(owed, true)} still owed`}
      maxAmount={owed}
      defaultAmount={owed}
      amountHelper="Held for the seller: posted to Buyer funds held (2610), not PEC income."
      method
      autoAccount
      reference={{ placeholder: "Bank transfer or receipt number" }}
      onSubmit={async (p) => {
        const r = await realEstateApi.recordBuyerPayment(
          d.id,
          p.amount,
          p.reference ?? "",
          p.method,
          p.accountId,
        );
        notify.success(
          `Buyer payment of ${formatRWF(p.amount, true)} recorded · ${r.receipt}`,
          r.owed
            ? `${formatRWF(r.owed, true)} still owed`
            : "Paid in full. Next: transfer the title.",
        );
        onClose();
      }}
    />
  );
}

function NewListingModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (d: Deal) => void;
}) {
  const [v, setV] = useState<Partial<realEstateApi.ListingInput>>({
    kind: "house",
    commissionPct: 2,
  });
  const [errors, setErrors] = useState<
    ReturnType<typeof realEstateApi.listingErrors>
  >({});
  const run = useMutation(realEstateApi.createListing);
  const set = (p: Partial<realEstateApi.ListingInput>) =>
    setV((x) => ({ ...x, ...p }));
  const submit = async () => {
    const e = realEstateApi.listingErrors(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      const d = await run.run(v as realEstateApi.ListingInput);
      notify.success(`${d.ref} listed · ${d.title}`);
      onCreated(d);
    } catch (err) {
      notify.error("Couldn't create the listing.", {
        description: errorText(err),
      });
    }
  };
  return (
    <Modal
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title="New listing"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={run.pending}>
            {run.pending ? "Saving…" : "Create listing"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Title"
          htmlFor="nl-title"
          required
          error={errors.title}
          className="sm:col-span-2"
        >
          <Input
            id="nl-title"
            value={v.title ?? ""}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="e.g. Kiyovu Townhouse"
          />
        </FormField>
        <FormField label="Type" required error={errors.kind}>
          <Select
            value={v.kind}
            onValueChange={(kind) => set({ kind: kind as Deal["kind"] })}
          >
            <SelectTrigger className="w-full" aria-label="Type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(KIND).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="Location"
          htmlFor="nl-loc"
          required
          error={errors.location}
        >
          <Input
            id="nl-loc"
            value={v.location ?? ""}
            onChange={(e) => set({ location: e.target.value })}
            placeholder="Sector, district"
          />
        </FormField>
        <FormField
          label="Seller"
          htmlFor="nl-seller"
          required
          error={errors.seller}
        >
          <Input
            id="nl-seller"
            value={v.seller ?? ""}
            onChange={(e) => set({ seller: e.target.value })}
          />
        </FormField>
        <FormField
          label="UPI"
          htmlFor="nl-upi"
          error={errors.upi}
          helper="e.g. 1/02/03/04/1234"
        >
          <Input
            id="nl-upi"
            value={v.upi ?? ""}
            onChange={(e) => set({ upi: e.target.value })}
          />
        </FormField>
        <FormField
          label="Asking price"
          htmlFor="nl-price"
          required
          error={errors.price}
        >
          <MoneyField
            id="nl-price"
            value={v.price ?? null}
            onChange={(price) => set({ price: price ?? undefined })}
          />
        </FormField>
        <FormField
          label="Commission %"
          htmlFor="nl-comm"
          required
          error={errors.commissionPct}
          helper="0.5% to 10%, per the listing agreement"
        >
          <Input
            id="nl-comm"
            type="number"
            step={0.5}
            min={0.5}
            max={10}
            value={v.commissionPct ?? ""}
            onChange={(e) =>
              set({
                commissionPct:
                  e.target.value === "" ? undefined : Number(e.target.value),
              })
            }
          />
        </FormField>
      </div>
    </Modal>
  );
}

/** /real-estate/sales/[ref]: stage tracker, the next step, buyer payments, commission and history. */
export function DealDetail({ dealRef }: { dealRef: string }) {
  const q = useQuery(() => realEstateApi.getDeal(dealRef), [dealRef]);
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const [move, setMove] = useState<DealStage>();
  const [paying, setPaying] = useState(false);
  if (q.error && !q.data)
    return (q.error as ApiError).code === "not-found" ? (
      <NotFoundState
        title="This sale doesn't exist."
        action={
          <Button asChild variant="outline">
            <Link href="/real-estate/sales">Back to sales</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load the sale"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={10} />;
  const v = q.data;
  const d = v.deal;
  const step = nextStep(d);
  const owed = (d.agreedPrice ?? d.price) - d.paid;
  const receipts = v.receipts;
  const at = DEAL_FLOW.indexOf(d.stage);
  const primary =
    !canEdit ||
    d.stage === "completed" ||
    d.stage === "withdrawn" ? null : step.to ? (
      <Button onClick={() => setMove(step.to)}>{step.label}</Button>
    ) : (
      <Button onClick={() => setPaying(true)}>{step.label}</Button>
    );
  return (
    <DetailPage
      header={
        <EntityHeader
          name={d.title}
          title={d.title}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <MonoRef value={d.ref} copy /> {KIND[d.kind]} · {d.location}
              {d.upi ? ` · UPI ${d.upi}` : ""}
            </span>
          }
          chips={
            <Chip
              tone={
                d.stage === "completed"
                  ? "success"
                  : d.stage === "withdrawn"
                    ? "neutral"
                    : "info"
              }
            >
              {STAGE_NAME[d.stage]}
            </Chip>
          }
          actions={
            <>
              {canEdit && d.stage === "offer" ? (
                <Button variant="outline" onClick={() => setMove("listed")}>
                  Offer declined
                </Button>
              ) : null}
              {canEdit && d.stage === "withdrawn" ? (
                <Button variant="outline" onClick={() => setMove("listed")}>
                  Relist
                </Button>
              ) : null}
              {canEdit && d.stage !== "completed" && d.stage !== "withdrawn" ? (
                <Button variant="ghost" onClick={() => setMove("withdrawn")}>
                  Withdraw
                </Button>
              ) : null}
              {/* Phone shows it in the sticky footer (mobileActions). */}
              <span className="contents max-md:hidden">{primary}</span>
            </>
          }
        />
      }
      mobileActions={primary ?? undefined}
      aside={
        <>
          <Panel title="Commission" icon={<BadgePercentIcon />}>
            <DetailGrid>
              <KeyValueRow label="Rate">
                {pct(d.commissionBps)} · per listing agreement
              </KeyValueRow>
              <KeyValueRow label="On">
                {formatRWF(dealValue(d), true)}
              </KeyValueRow>
              <KeyValueRow label={v.commission ? "Earned" : "Expected"}>
                {formatRWF(v.commission?.amount ?? dealCommission(d), true)}
              </KeyValueRow>
              {v.commission ? (
                <KeyValueRow label="Status">
                  {v.commission.status === "paid" ? (
                    `Received ${v.commission.receivedAt ? formatDate(v.commission.receivedAt, "medium") : ""}`
                  ) : (
                    <Link
                      className="hover:underline"
                      href={`/real-estate/commissions?tab=outstanding&period=${v.commission.period}`}
                    >
                      Outstanding · see Commissions
                    </Link>
                  )}
                </KeyValueRow>
              ) : null}
            </DetailGrid>
          </Panel>
          <Panel title="Parties" icon={<UserIcon />}>
            <DetailGrid>
              <KeyValueRow label="Seller">{d.seller}</KeyValueRow>
              <KeyValueRow label="Buyer">
                {d.buyer ?? "No buyer yet"}
              </KeyValueRow>
              <KeyValueRow label="Agent">{v.owner?.name ?? "–"}</KeyValueRow>
              <KeyValueRow label="Viewings">{d.viewings}</KeyValueRow>
            </DetailGrid>
          </Panel>
        </>
      }
    >
      <StockImage
        src={d.photo ?? imageFor("properties", d.id)}
        alt={d.title}
        ratio="16/9"
        className="rounded-card"
      />
      <Panel title="Progress" icon={<CalendarClockIcon />}>
        {d.stage === "withdrawn" ? (
          <p className="text-sm text-ink-3">Withdrawn: {d.withdrawnReason}</p>
        ) : (
          <Tracker
            steps={DEAL_FLOW.map((s, i) => ({
              label: STAGE_NAME[s],
              state:
                i < at || d.stage === "completed"
                  ? "done"
                  : i === at
                    ? "current"
                    : "upcoming",
              meta:
                i === at && s !== "completed"
                  ? `${daysBetween(d.stageEnteredAt, today())} d in stage`
                  : undefined,
            }))}
          />
        )}
        {step.label && canEdit && d.stage !== "withdrawn" ? (
          <p className="mt-3 text-sm text-ink-3">
            Next step:{" "}
            <span className="font-medium text-ink">{step.label}</span>
          </p>
        ) : null}
      </Panel>
      <Panel title="Price and payments" icon={<WalletIcon />}>
        <DetailGrid className="md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0">
          <KeyValueRow label="Asking">{formatRWF(d.price, true)}</KeyValueRow>
          <KeyValueRow label="Offer">
            {d.offer
              ? `${formatRWF(d.offer.amount, true)} · expires ${formatDate(d.offer.expiresOn, "medium")}`
              : "–"}
          </KeyValueRow>
          <KeyValueRow label="Agreed price">
            {d.agreedPrice ? formatRWF(d.agreedPrice, true) : "–"}
          </KeyValueRow>
          <KeyValueRow label="Sale agreement">
            {d.agreementDocument ?? "Not uploaded"}
          </KeyValueRow>
          <KeyValueRow label="Buyer paid">
            {formatRWF(d.paid, true)}
          </KeyValueRow>
          <KeyValueRow label="Still owed">
            {d.stage === "under-contract" || d.stage === "completed"
              ? formatRWF(Math.max(0, owed), true)
              : "–"}
          </KeyValueRow>
          {d.titleTransferOn ? (
            <KeyValueRow label="Title transferred">
              {formatDate(d.titleTransferOn, "medium")}
            </KeyValueRow>
          ) : null}
        </DetailGrid>
        {receipts.length ? (
          <ul className="mt-3 flex flex-col gap-1 text-sm" aria-label="Buyer payments">
            {receipts.map((t) => (
              <li key={t.id} className="flex flex-wrap justify-between gap-2">
                <Link
                  href={`/finance/transactions?tx=${t.ref}`}
                  className="text-brand-ink hover:underline"
                >
                  {t.ref}
                </Link>
                <span className="text-ink-3">
                  {formatDate(t.date, "medium")} · {formatRWF(t.amount, true)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {d.stage === "under-contract" ? (
          <ProgressBar
            className="mt-3"
            value={d.paid / (d.agreedPrice ?? d.price)}
            tone={owed ? "brand" : "success"}
            label={`Buyer paid ${Math.round((d.paid / (d.agreedPrice ?? d.price)) * 100)}%`}
          />
        ) : null}
      </Panel>
      <ListCard
        title="History"
        icon={<FileTextIcon />}
        count={v.activity.length}
      >
        {v.activity.length ? (
          <ActivityTimeline
            items={v.activity.map((e) => ({
              id: e.id,
              actor: "",
              action: e.summary,
              time: formatDate(e.at, "medium"),
            }))}
          />
        ) : (
          <p className="py-2 text-sm text-ink-4">No changes recorded yet.</p>
        )}
      </ListCard>
      {move ? (
        <StageMoveModal v={v} to={move} onClose={() => setMove(undefined)} />
      ) : null}
      {paying ? (
        <BuyerPaymentModal v={v} onClose={() => setPaying(false)} />
      ) : null}
    </DetailPage>
  );
}
