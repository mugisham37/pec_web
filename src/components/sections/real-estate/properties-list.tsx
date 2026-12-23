"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Building2Icon,
  EyeIcon,
  FileUpIcon,
  LayoutGridIcon,
  PlusIcon,
  ReceiptIcon,
  TableIcon,
  UserPlusIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan, useCheck } from "@/components/auth/session";
import { CardGrid } from "@/components/blocks/cards";
import {
  CursorPager,
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { EmptyState, NoResultsState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import type { ActionItem } from "@/components/ui/action-menu";
import { Banner } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { PersonAvatar } from "@/components/ui/identity";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StockImage } from "@/components/ui/stock-image";
import { draftsApi, realEstateApi, useQuery } from "@/data/api";
import { everyPage, useCursorList } from "@/hooks/use-cursor-list";
import { imageFor } from "@/data/media";
import { PROPERTY_TYPE_LABEL } from "@/data/selectors";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatCompactRWF, formatPercent, formatRWF } from "@/lib/format";
import { toneText } from "@/lib/tones";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { PropertyCard, PropertyCardSkeleton } from "./property-card";
import { occupancyTone } from "./status";
import type { PropertyDraft } from "./property-wizard";

const TABS = [
  "all",
  "apartments",
  "houses",
  "offices",
  "commercial",
  "archived",
] as const;
const SORTS = ["occupancy", "name", "rent", "collected", "overdue"] as const;
const VACANCY = ["vacant", "full", "maintenance", "reserved"] as const;
const SPEC = {
  type: { ...parseAsEnum(TABS), default: "all" as (typeof TABS)[number] },
  q: { ...parseAsString, default: "" },
  location: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  landlord: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  vacancy: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  sort: {
    ...parseAsEnum(SORTS),
    default: "occupancy" as (typeof SORTS)[number],
  },
  view: {
    ...parseAsEnum(["grid", "table"] as const),
    default: "grid" as "grid" | "table",
  },
};
const PER_PAGE = 9;

type Row = Awaited<ReturnType<typeof realEstateApi.listPropertyCards>>[number];
const col = createColumnHelper<typeof dataTableFeatures, Row>();

/** S09 properties: type tabs, search + filters + sort in the URL, grid or table, archive with Undo. */
export function PropertiesList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const filters = {
    tab: q.type,
    q: q.q.trim() || undefined,
    location: q.location.join(",") || undefined,
    landlord: q.landlord.join(",") || undefined,
    vacancy: q.vacancy.join(",") || undefined,
  };
  // The hook reads `?sort=` itself, the same URL key the sort menu writes.
  const list = useCursorList(realEstateApi.pagePropertyCards, filters, q.view === "grid" ? PER_PAGE : 20);
  const drafts = useQuery(
    () => draftsApi.listDrafts<PropertyDraft>("property"),
    [],
  );
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const archiveCheck = useCheck("real-estate", "delete", {
    department: "real-estate",
  });
  const [archiving, setArchiving] = useState<Row | null>(null);

  const data = list.data;
  const shown = list.table.data;
  const summary = data?.summary;
  const tabCount = (t: (typeof TABS)[number]) => data?.counts[t] ?? 0;

  const archive = async (r: Row, archived: boolean) => {
    try {
      await realEstateApi.setPropertyArchived(r.property.id, archived);
      if (archived)
        toastUndo(`${r.property.name} archived.`, () =>
          realEstateApi.setPropertyArchived(r.property.id, false),
        );
      else notify.success(`${r.property.name} restored.`);
    } catch (e) {
      notify.error(
        `Couldn't ${archived ? "archive" : "restore"} ${r.property.name}.`,
        { description: errorText(e) },
      );
    }
  };

  const actionsFor = (r: Row): ActionItem[] => {
    const base = `/real-estate/properties/${r.property.slug}`;
    if (r.property.status === "archived")
      return [
        { label: "View", icon: <EyeIcon />, onSelect: () => router.push(base) },
        ...(archiveCheck.ok
          ? [
              {
                label: "Restore",
                icon: <ArchiveRestoreIcon />,
                onSelect: () => void archive(r, false),
              },
            ]
          : []),
      ];
    return [
      { label: "View", icon: <EyeIcon />, onSelect: () => router.push(base) },
      ...(canCreate
        ? [
            {
              label: "Add units",
              icon: <PlusIcon />,
              onSelect: () => router.push(`${base}/units?add=1`),
            },
            {
              label: "Assign tenant",
              icon: <UserPlusIcon />,
              onSelect: () => router.push(`${base}?newLease=1`),
              disabled: !r.stats.occupancy.vacant,
            },
            {
              label: "Record rent",
              icon: <ReceiptIcon />,
              onSelect: () => router.push(`${base}/money`),
            },
          ]
        : []),
      ...(archiveCheck.ok
        ? [
            "separator" as const,
            {
              label: r.stats.occupancy.occupied
                ? `Archive (end ${r.stats.occupancy.occupied} leases first)`
                : "Archive",
              icon: <ArchiveIcon />,
              danger: true,
              disabled: r.stats.occupancy.occupied > 0,
              onSelect: () => setArchiving(r),
            },
          ]
        : []),
    ];
  };

  const columns = col.columns([
    col.accessor((r) => r.property.name, {
      id: "name",
      header: "Property",
      enableSorting: false,
      cell: (c) => (
        <span className="flex items-center gap-3">
          <span className="w-14 shrink-0 overflow-hidden rounded-[6px]">
            <StockImage
              src={imageFor("properties", c.row.original.property.id)}
              alt=""
              ratio="4/3"
              sizes="56px"
            />
          </span>
          <span className="min-w-0">
            <Link
              href={`/real-estate/properties/${c.row.original.property.slug}`}
              className="block truncate font-medium hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {c.getValue()}
            </Link>
            <span className="block truncate text-xs text-ink-4">
              {c.row.original.property.neighbourhood}
            </span>
          </span>
        </span>
      ),
      footer: () => "Total",
    }),
    col.accessor((r) => PROPERTY_TYPE_LABEL[r.property.type], {
      id: "type",
      header: "Type",
      enableSorting: false,
      meta: { hideBelow: "lg" },
    }),
    col.accessor((r) => r.stats.occupancy.rate, {
      id: "occupancy",
      header: "Occupancy",
      enableSorting: false,
      cell: (c) => (
        <span className="flex min-w-32 items-center gap-2">
          <ProgressBar
            value={c.getValue()}
            tone={occupancyTone(c.getValue())}
            label="Occupancy"
          />
          <span
            className={cn(
              "min-w-20 text-right text-xs whitespace-nowrap tabular-nums",
              toneText[occupancyTone(c.getValue())],
            )}
          >
            {c.row.original.stats.occupancy.occupied}/
            {c.row.original.stats.occupancy.total} ·{" "}
            {formatPercent(c.getValue())}
          </span>
        </span>
      ),
    }),
    col.accessor((r) => r.stats.rentRoll, {
      id: "rent",
      header: "Rent / month",
      enableSorting: false,
      cell: (c) => formatRWF(c.getValue()),
      meta: {
        numeric: true,
        footer: formatRWF(data?.totals.rent ?? 0),
      },
    }),
    col.accessor(
      (r) =>
        r.stats.month.due ? r.stats.month.collected / r.stats.month.due : 0,
      {
        id: "collected",
        header: "Collected",
        enableSorting: false,
        cell: (c) => formatPercent(c.getValue()),
        meta: { numeric: true, hideBelow: "md" },
      },
    ),
    col.accessor((r) => r.stats.overdueAmount, {
      id: "overdue",
      header: "Overdue",
      enableSorting: false,
      cell: (c) =>
        c.getValue() ? (
          <span className="font-medium text-danger tabular-nums">
            {formatRWF(c.getValue())}
          </span>
        ) : (
          "–"
        ),
      meta: {
        numeric: true,
        footer: formatRWF(data?.totals.overdue ?? 0),
      },
    }),
    col.accessor((r) => r.landlord?.name ?? "", {
      id: "landlord",
      header: "Landlord",
      enableSorting: false,
      cell: (c) => (
        <span className="flex items-center gap-2">
          <PersonAvatar name={c.getValue() || "?"} size="xs" />
          <span className="truncate">{c.getValue()}</span>
        </span>
      ),
      meta: { hideBelow: "xl" },
    }),
  ]);

  const unfinished = drafts.data?.[0];
  return (
    <>
      <ListPage
        title="Properties"
        count={summary?.active}
        description={
          summary
            ? `${summary.units} units · ${formatPercent(summary.units ? summary.occupied / summary.units : 0)} occupied · ${summary.vacant} vacant · ${formatCompactRWF(summary.overdue)} RWF overdue`
            : "Loading…"
        }
        actions={
          <>
            <ExportMenu
              title="Properties"
              module="real-estate"
              noun="properties"
              rows={() => everyPage(realEstateApi.pagePropertyCards, { ...filters, sort: q.sort })}
              count={list.total}
              columns={[
                { header: "Property", value: (r) => r.property.name },
                {
                  header: "Type",
                  value: (r) => PROPERTY_TYPE_LABEL[r.property.type],
                },
                { header: "Location", value: (r) => r.property.address },
                { header: "UPI", value: (r) => r.property.upi ?? "" },
                { header: "Units", value: (r) => r.stats.occupancy.total },
                {
                  header: "Occupied",
                  value: (r) => r.stats.occupancy.occupied,
                },
                { header: "Rent per month", value: (r) => r.stats.rentRoll },
                { header: "Overdue", value: (r) => r.stats.overdueAmount },
                { header: "Landlord", value: (r) => r.landlord?.name ?? "" },
              ]}
            />
            {canCreate ? (
              <>
                <Button variant="outline" asChild className="max-md:hidden">
                  <Link href="/settings/import/properties">
                    <FileUpIcon /> Import
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/real-estate/properties/new">
                    <PlusIcon />{" "}
                    <span className="max-sm:sr-only">Add property</span>
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
        banner={
          unfinished && canCreate ? (
            <Banner
              tone="info"
              action={
                <Button size="sm" variant="outline" asChild>
                  <Link
                    href={`/real-estate/properties/new?draft=${unfinished.id}`}
                  >
                    Continue
                  </Link>
                </Button>
              }
            >
              You have{" "}
              {drafts.data!.length === 1
                ? "an unfinished property"
                : `${drafts.data!.length} unfinished properties`}
              : {unfinished.value.name || "Untitled property"}.
            </Banner>
          ) : undefined
        }
        toolbar={
          <ListToolbar
            search={{
              value: q.q,
              onChange: (v) => setQ({ q: v }),
              placeholder: "Search name, area, landlord or UPI",
            }}
            chips={{
              value: q.type,
              onChange: (type) => setQ({ type }),
              options: TABS.map((t) => ({
                value: t,
                label:
                  t === "all"
                    ? "All"
                    : t === "archived"
                      ? "Archived"
                      : PROPERTY_TYPE_LABEL[t],
                count: tabCount(t),
              })),
            }}
            filters={[
              {
                key: "location",
                label: "Location",
                value: q.location,
                onChange: (location) => setQ({ location }),
                options: (summary?.locations ?? []).map((n) => ({ value: n, label: n })),
              },
              {
                key: "landlord",
                label: "Landlord",
                value: q.landlord,
                onChange: (landlord) => setQ({ landlord }),
                options: (summary?.landlords ?? []).map((l) => ({ value: l.id, label: l.name })),
              },
              {
                key: "vacancy",
                label: "Units (any of)",
                value: q.vacancy,
                onChange: (vacancy) => setQ({ vacancy }),
                options: VACANCY.map((v) => ({
                  value: v,
                  label:
                    v === "vacant"
                      ? "Has vacant units"
                      : v === "full"
                        ? "Fully let"
                        : v === "maintenance"
                          ? "Units in maintenance"
                          : "Units reserved",
                })),
              },
            ]}
            sort={{
              value: q.sort,
              onChange: (sort) => setQ({ sort }),
              options: [
                { value: "occupancy", label: "Occupancy" },
                { value: "name", label: "Name" },
                { value: "rent", label: "Monthly rent" },
                { value: "collected", label: "Collected %" },
                { value: "overdue", label: "Overdue amount" },
              ],
            }}
            view={{
              value: q.view,
              onChange: (view) => setQ({ view }),
              options: [
                {
                  value: "grid",
                  label: (
                    <span className="flex items-center gap-1.5">
                      <LayoutGridIcon className="size-3.5" />
                      <span className="max-sm:sr-only">Grid</span>
                    </span>
                  ),
                },
                {
                  value: "table",
                  label: (
                    <span className="flex items-center gap-1.5">
                      <TableIcon className="size-3.5" />
                      <span className="max-sm:sr-only">Table</span>
                    </span>
                  ),
                },
              ],
            }}
            resultCount={list.total}
            noun={list.total === 1 ? "property" : "properties"}
          />
        }
        error={list.error && !data ? list.error : undefined}
        onRetry={list.retry}
      >
        {!data ? (
          <CardGrid min={300}>
            {Array.from({ length: 6 }, (_, i) => (
              <PropertyCardSkeleton key={i} />
            ))}
          </CardGrid>
        ) : !list.total ? (
          <div className="rounded-card border border-line bg-surface">
            {summary?.active === 0 && q.type !== "archived" ? (
              <EmptyState
                icon={<Building2Icon />}
                title="No properties yet"
                description="Add your first property or import a list from Excel."
                action={
                  canCreate ? (
                    <Button asChild>
                      <Link href="/real-estate/properties/new">
                        Add property
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : q.type === "archived" && !tabCount("archived") ? (
              <EmptyState
                icon={<ArchiveIcon />}
                title="No archived properties."
              />
            ) : (
              <NoResultsState
                title="No properties match these filters."
                onClear={() =>
                  setQ({
                    q: null,
                    location: null,
                    landlord: null,
                    vacancy: null,
                  })
                }
              />
            )}
          </div>
        ) : q.view === "grid" ? (
          <>
            <CardGrid min={300}>
              {shown.map((r) => (
                <PropertyCard
                  key={r.property.id}
                  property={r.property}
                  landlord={r.landlord}
                  stats={r.stats}
                  actions={actionsFor(r)}
                />
              ))}
            </CardGrid>
            <CursorPager {...list.table.cursor} />
          </>
        ) : (
          <DataTable
            views="properties"
            exportName="Properties"
            data={shown}
            cursor={list.table.cursor}
            columns={columns}
            getRowId={(r) => r.property.id}
            onRowClick={(r) =>
              router.push(`/real-estate/properties/${r.property.slug}`)
            }
            showFooter
            stickyFirstColumn
            caption="Properties"
            mobileCard={(r) => (
              <PropertyCard
                property={r.property}
                landlord={r.landlord}
                stats={r.stats}
              />
            )}
          />
        )}
      </ListPage>
      <ConfirmDialog
        open={Boolean(archiving)}
        onOpenChange={(o) => !o && setArchiving(null)}
        danger
        title={`Archive ${archiving?.property.name}?`}
        description="It will be hidden from lists. Leases and history are kept."
        confirmLabel="Archive"
        onConfirm={() => {
          const r = archiving!;
          setArchiving(null);
          void archive(r, true);
        }}
      />
    </>
  );
}
