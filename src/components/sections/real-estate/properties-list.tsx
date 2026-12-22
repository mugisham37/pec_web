"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Building2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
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
import { useMemo, useState } from "react";
import { useCan, useCheck } from "@/components/auth/session";
import { CardGrid } from "@/components/blocks/cards";
import {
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
import { imageFor } from "@/data/media";
import { PROPERTY_TYPE_LABEL } from "@/data/selectors";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatCompactRWF, formatPercent, formatRWF } from "@/lib/format";
import { toneText } from "@/lib/tones";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsInteger,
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
  page: { ...parseAsInteger, default: 1 },
};
const PER_PAGE = 9;

type Row = Awaited<ReturnType<typeof realEstateApi.listPropertyCards>>[number];
const col = createColumnHelper<typeof dataTableFeatures, Row>();

/** S09 properties: type tabs, search + filters + sort in the URL, grid or table, archive with Undo. */
export function PropertiesList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const list = useQuery(() => realEstateApi.listPropertyCards(), []);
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
  const rows = list.data;

  const live = useMemo(
    () =>
      (rows ?? []).filter((r) =>
        q.type === "archived"
          ? r.property.status === "archived"
          : r.property.status === "active" &&
            (q.type === "all" || r.property.type === q.type),
      ),
    [rows, q.type],
  );
  const filtered = useMemo(() => {
    const needle = q.q.trim().toLowerCase();
    const out = live.filter(
      (r) =>
        (!needle ||
          [
            r.property.name,
            r.property.neighbourhood,
            r.property.address,
            r.landlord?.name,
            r.property.upi,
          ].some((x) => x?.toLowerCase().includes(needle))) &&
        (!q.location.length || q.location.includes(r.property.neighbourhood)) &&
        (!q.landlord.length || q.landlord.includes(r.property.landlordId)) &&
        (!q.vacancy.length ||
          q.vacancy.some((v) =>
            v === "vacant"
              ? r.stats.occupancy.vacant > 0
              : v === "full"
                ? r.stats.occupancy.total > 0 &&
                  r.stats.occupancy.occupied === r.stats.occupancy.total
                : v === "maintenance"
                  ? r.stats.occupancy.maintenance > 0
                  : r.stats.occupancy.reserved > 0,
          )),
    );
    const rate = (r: Row) =>
      r.stats.month.due ? r.stats.month.collected / r.stats.month.due : 0;
    const by: Record<(typeof SORTS)[number], (a: Row, b: Row) => number> = {
      occupancy: (a, b) => b.stats.occupancy.rate - a.stats.occupancy.rate,
      name: (a, b) => a.property.name.localeCompare(b.property.name),
      rent: (a, b) => b.stats.rentRoll - a.stats.rentRoll,
      collected: (a, b) => rate(b) - rate(a),
      overdue: (a, b) => b.stats.overdueAmount - a.stats.overdueAmount,
    };
    return out.sort(by[q.sort]);
  }, [live, q.q, q.location, q.landlord, q.vacancy, q.sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(q.page, pages);
  const shown =
    q.view === "grid"
      ? filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)
      : filtered;
  const active = (rows ?? []).filter((r) => r.property.status === "active");
  const units = active.reduce((s, r) => s + r.stats.occupancy.total, 0);
  const occupied = active.reduce((s, r) => s + r.stats.occupancy.occupied, 0);
  const vacant = active.reduce((s, r) => s + r.stats.occupancy.vacant, 0);
  const overdue = active.reduce((s, r) => s + r.stats.overdueAmount, 0);
  const tabCount = (t: (typeof TABS)[number]) =>
    (rows ?? []).filter((r) =>
      t === "archived"
        ? r.property.status === "archived"
        : r.property.status === "active" &&
          (t === "all" || r.property.type === t),
    ).length;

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
      meta: { hideBelow: "lg" },
    }),
    col.accessor((r) => r.stats.occupancy.rate, {
      id: "occupancy",
      header: "Occupancy",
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
      cell: (c) => formatRWF(c.getValue()),
      meta: {
        numeric: true,
        footer: formatRWF(filtered.reduce((s, r) => s + r.stats.rentRoll, 0)),
      },
    }),
    col.accessor(
      (r) =>
        r.stats.month.due ? r.stats.month.collected / r.stats.month.due : 0,
      {
        id: "collected",
        header: "Collected",
        cell: (c) => formatPercent(c.getValue()),
        meta: { numeric: true, hideBelow: "md" },
      },
    ),
    col.accessor((r) => r.stats.overdueAmount, {
      id: "overdue",
      header: "Overdue",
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
        footer: formatRWF(
          filtered.reduce((s, r) => s + r.stats.overdueAmount, 0),
        ),
      },
    }),
    col.accessor((r) => r.landlord?.name ?? "", {
      id: "landlord",
      header: "Landlord",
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
        count={rows ? active.length : undefined}
        description={
          rows
            ? `${units} units · ${formatPercent(units ? occupied / units : 0)} occupied · ${vacant} vacant · ${formatCompactRWF(overdue)} RWF overdue`
            : "Loading…"
        }
        actions={
          <>
            <ExportMenu
              title="Properties"
              module="real-estate"
              noun="properties"
              rows={filtered}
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
              onChange: (v) => setQ({ q: v, page: 1 }),
              placeholder: "Search name, area, landlord or UPI",
            }}
            chips={{
              value: q.type,
              onChange: (type) => setQ({ type, page: 1 }),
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
                onChange: (location) => setQ({ location, page: 1 }),
                options: [
                  ...new Set(active.map((r) => r.property.neighbourhood)),
                ]
                  .sort()
                  .map((n) => ({ value: n, label: n })),
              },
              {
                key: "landlord",
                label: "Landlord",
                value: q.landlord,
                onChange: (landlord) => setQ({ landlord, page: 1 }),
                options: [
                  ...new Map(
                    active
                      .filter((r) => r.landlord)
                      .map((r) => [r.landlord!.id, r.landlord!.name]),
                  ).entries(),
                ].map(([value, label]) => ({ value, label })),
              },
              {
                key: "vacancy",
                label: "Units (any of)",
                value: q.vacancy,
                onChange: (vacancy) => setQ({ vacancy, page: 1 }),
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
            resultCount={rows ? filtered.length : undefined}
            noun={filtered.length === 1 ? "property" : "properties"}
          />
        }
        error={list.error && !rows ? list.error : undefined}
        onRetry={list.retry}
      >
        {!rows ? (
          <CardGrid min={300}>
            {Array.from({ length: 6 }, (_, i) => (
              <PropertyCardSkeleton key={i} />
            ))}
          </CardGrid>
        ) : !filtered.length ? (
          <div className="rounded-card border border-line bg-surface">
            {active.length === 0 && q.type !== "archived" ? (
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
                    page: null,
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
            {pages > 1 ? (
              <nav
                aria-label="Pages"
                className="flex items-center justify-between gap-3 text-sm text-ink-4"
              >
                <span className="tabular-nums">
                  {(page - 1) * PER_PAGE + 1}–
                  {Math.min(page * PER_PAGE, filtered.length)} of{" "}
                  {filtered.length}
                </span>
                <span className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setQ({ page: page - 1 })}
                  >
                    <ChevronLeftIcon /> Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pages}
                    onClick={() => setQ({ page: page + 1 })}
                  >
                    Next <ChevronRightIcon />
                  </Button>
                </span>
              </nav>
            ) : null}
          </>
        ) : (
          <DataTable
            data={shown}
            columns={columns}
            getRowId={(r) => r.property.id}
            onRowClick={(r) =>
              router.push(`/real-estate/properties/${r.property.slug}`)
            }
            showFooter
            stickyFirstColumn
            pageSize={20}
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
