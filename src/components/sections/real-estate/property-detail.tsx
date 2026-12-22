"use client";

import {
  ArchiveIcon,
  ArrowRightIcon,
  CalendarIcon,
  FileTextIcon,
  ImagesIcon,
  LayoutGridIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  UserPlusIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useCan, useCheck } from "@/components/auth/session";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { ErrorState, NoAccess } from "@/components/blocks/states";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { realEstateApi, useQuery, type ApiError } from "@/data/api";
import { galleryFor } from "@/data/media";
import { PROPERTY_TYPE_LABEL } from "@/data/selectors";
import { useIsMobile } from "@/hooks/use-mobile";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatDate,
  formatPercent,
  formatRWF,
} from "@/lib/format";
import { toneText } from "@/lib/tones";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { guardPanel } from "@/lib/panel-guard";
import { cn } from "@/lib/utils";
import { LEASE_STEPS, NewLeaseFlow, type LeaseStep } from "./new-lease";
import { occupancyTone } from "./status";
import { UnitPanel } from "./unit-panel";

type Detail = Awaited<ReturnType<typeof realEstateApi.getPropertyDetail>>;
type Ctx = {
  data: Detail;
  openUnit: (label: string, pay?: boolean) => void;
  newLease: (label?: string) => void;
};
const PropertyCtx = createContext<Ctx | null>(null);
/** The open property for its tab pages (loaded once by PropertyDetailShell). */
export function useProperty(): Ctx {
  const c = useContext(PropertyCtx);
  if (!c) throw new Error("useProperty must be inside PropertyDetailShell");
  return c;
}

const SPEC = {
  unit: { ...parseAsString, default: "" },
  pay: { ...parseAsString, default: "" },
  newLease: { ...parseAsString, default: "" },
  step: { ...parseAsEnum(LEASE_STEPS), default: "tenant" as LeaseStep },
};

function Gallery({
  id,
  name,
  open,
  onOpenChange,
}: {
  id: string;
  name: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const photos = galleryFor("properties", id, 6);
  const [i, setI] = useState(0);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={`${name} · photos`}
      description={`${i + 1} of ${photos.length}`}
    >
      <div className="flex flex-col gap-3">
        <div className="overflow-hidden rounded-[12px]">
          <StockImage
            src={photos[i]}
            alt={`${name} photo ${i + 1}`}
            ratio="16/9"
            sizes="780px"
          />
        </div>
        <div className="grid grid-cols-6 gap-2">
          {photos.map((p, k) => (
            <button
              key={p}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Photo ${k + 1}`}
              aria-pressed={k === i}
              className={cn(
                "overflow-hidden rounded-[8px] ring-brand outline-none focus-visible:ring-2",
                k === i && "ring-2",
              )}
            >
              <StockImage src={p} alt="" ratio="4/3" sizes="120px" />
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function EditModal({
  d,
  open,
  onOpenChange,
}: {
  d: Detail;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [name, setName] = useState(d.property.name);
  const [address, setAddress] = useState(d.property.address);
  const [description, setDescription] = useState(d.property.description);
  const [pct, setPct] = useState<number | null>(d.stats.month.bps / 100);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await realEstateApi.updateProperty(d.property.id, {
        name,
        address,
        description,
        commissionPct:
          pct === (d.landlord?.commissionBps ?? 0) / 100 ? null : pct,
      });
      notify.success(`${name} updated.`);
      onOpenChange(false);
    } catch (e) {
      notify.error("Couldn't save the changes.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Edit property details"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save} disabled={!name.trim()}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Name"
          htmlFor="pe-name"
          required
          error={!name.trim() ? "Enter a property name." : undefined}
        >
          <Input
            id="pe-name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField
          label="Address"
          htmlFor="pe-addr"
          helper="Used on leases and receipts."
        >
          <Input
            id="pe-addr"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </FormField>
        <FormField
          label="Commission (% of collected rent)"
          htmlFor="pe-pct"
          helper={`${d.landlord?.name ?? "Landlord"} default: ${(d.landlord?.commissionBps ?? 0) / 100}%`}
        >
          <Input
            id="pe-pct"
            type="number"
            min={0}
            max={30}
            step={0.5}
            className="w-28"
            value={pct ?? ""}
            onChange={(e) =>
              setPct(e.target.value === "" ? null : Number(e.target.value))
            }
          />
        </FormField>
        <FormField
          label="Description"
          htmlFor="pe-desc"
          aside={<span className="tabular-nums">{description.length}/500</span>}
        >
          <Textarea
            id="pe-desc"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  );
}

/** Photo, identity, landlord and the KPI strip for one property (S11). */
function PropertyHeader({
  d,
  onAddTenant,
  compact,
}: {
  d: Detail;
  onAddTenant: () => void;
  /** Phone, on a sub-tab: drop photo and stats so the tab content is above the fold. */
  compact?: boolean;
}) {
  const router = useRouter();
  const canEdit = useCan("real-estate", "edit", { department: "real-estate" });
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const archiveCheck = useCheck("real-estate", "delete", {
    department: "real-estate",
  });
  const [gallery, setGallery] = useState(false);
  const [edit, setEdit] = useState(false);
  const [archive, setArchive] = useState(false);
  const { property: p, stats: s, landlord } = d;
  const base = `/real-estate/properties/${p.slug}`;
  const collected = s.month.due ? s.month.collected / s.month.due : 0;
  const net = s.month.commission - s.month.expenses;
  const archived = p.status === "archived";
  const doArchive = async (on: boolean) => {
    try {
      await realEstateApi.setPropertyArchived(p.id, on);
      if (on)
        toastUndo(`${p.name} archived.`, () =>
          realEstateApi.setPropertyArchived(p.id, false),
        );
      else notify.success(`${p.name} restored.`);
    } catch (e) {
      notify.error(`Couldn't ${on ? "archive" : "restore"} ${p.name}.`, {
        description: errorText(e),
      });
    }
  };
  return (
    <header className="grid overflow-hidden rounded-card border border-line bg-surface shadow-xs lg:grid-cols-[340px_minmax(0,1fr)]">
      <button
        type="button"
        onClick={() => setGallery(true)}
        className={cn(
          compact && "max-md:hidden",
          "group relative block text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-ring",
        )}
        aria-label={`Open ${p.name} photos`}
      >
        <StockImage
          src={galleryFor("properties", p.id, 1)[0]}
          alt={`${p.name} exterior`}
          ratio="4/3"
          priority
          sizes="(max-width: 1024px) 100vw, 340px"
          className="max-lg:aspect-[16/7] lg:aspect-auto lg:h-full"
        />
        <Chip
          tone={s.occupancy.vacant ? "success" : "neutral"}
          className="absolute top-3 left-3 bg-surface/95 shadow-xs"
        >
          {archived
            ? "Archived"
            : s.occupancy.vacant
              ? `${s.occupancy.vacant} vacant`
              : "Fully let"}
        </Chip>
        <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-ink/70 px-2.5 py-1 text-xs text-white">
          <ImagesIcon className="size-3.5" /> 1 / 6 photos
        </span>
      </button>
      <div className="flex min-w-0 flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="outline">{PROPERTY_TYPE_LABEL[p.type]}</Chip>
              <Chip tone={archived ? "neutral" : "success"} dot>
                {archived ? "Archived" : "Active"}
              </Chip>
              {p.upi ? (
                <span className="font-mono text-xs text-ink-4">
                  UPI {p.upi}
                </span>
              ) : null}
            </div>
            <h1 className="mt-2 text-[24px] leading-tight font-semibold text-balance md:text-[30px]">
              {p.name}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-4">
              <span className="flex items-center gap-1">
                <MapPinIcon className="size-3.5" />
                {p.address}
              </span>
              <span className="flex items-center gap-1">
                <LayoutGridIcon className="size-3.5" />
                {s.occupancy.total} units on {s.floors}{" "}
                {p.type === "houses"
                  ? "plots"
                  : s.floors === 1
                    ? "floor"
                    : "floors"}
              </span>
              <span className="flex items-center gap-1">
                <CalendarIcon className="size-3.5" /> Managed since{" "}
                {formatDate(p.createdAt, "medium").replace(/^\d+ /, "")}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-md:hidden">
            {canEdit ? (
              <Button variant="outline" onClick={() => setEdit(true)}>
                <PencilIcon /> Edit
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href={`${base}/documents`}>
                <FileTextIcon /> Documents{" "}
                <span className="text-ink-4 tabular-nums">
                  {d.documents.length}
                </span>
              </Link>
            </Button>
            <ActionMenu
              label={`More for ${p.name}`}
              items={[
                ...(canCreate
                  ? [
                      {
                        label: "Add units",
                        icon: <PlusIcon />,
                        onSelect: () => router.push(`${base}/units?add=1`),
                      },
                    ]
                  : []),
                {
                  label: "Print property report",
                  icon: <PrinterIcon />,
                  onSelect: () => window.print(),
                },
                ...(archiveCheck.ok
                  ? [
                      "separator" as const,
                      archived
                        ? {
                            label: "Restore property",
                            icon: <ArchiveIcon />,
                            onSelect: () => void doArchive(false),
                          }
                        : {
                            label: s.occupancy.occupied
                              ? `Archive (end ${s.occupancy.occupied} leases first)`
                              : "Archive property",
                            icon: <ArchiveIcon />,
                            danger: true,
                            disabled: s.occupancy.occupied > 0,
                            onSelect: () => setArchive(true),
                          },
                    ]
                  : []),
              ]}
            />
            {canCreate && !archived ? (
              <Button onClick={onAddTenant} disabled={!s.occupancy.vacant}>
                <UserPlusIcon /> Add tenant
              </Button>
            ) : null}
          </div>
        </div>
        {landlord ? (
          <div
            className={cn(
              compact && "max-md:hidden",
              "flex items-center gap-3 border-y border-divider py-3",
            )}
          >
            <PersonAvatar name={landlord.name} size="md" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{landlord.name}</div>
              <div className="text-xs text-ink-4">
                Landlord ·{" "}
                {formatPercent(s.month.bps / 10_000, s.month.bps % 100 ? 1 : 0)}{" "}
                commission on collected rent
              </div>
            </div>
            <Link
              href={`/real-estate/landlords/${landlord.slug}`}
              className="flex items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline"
            >
              View landlord <ArrowRightIcon className="size-3.5" />
            </Link>
          </div>
        ) : null}
        <dl
          className={cn(
            compact && "max-md:hidden",
            "grid grid-cols-2 gap-4 md:grid-cols-4",
          )}
        >
          <div className="flex items-center gap-3">
            <ProgressRing value={s.occupancy.rate} />
            <div>
              <dt className="sr-only">Occupancy</dt>
              <dd
                className={cn(
                  "text-xl font-semibold tabular-nums",
                  toneText[occupancyTone(s.occupancy.rate)],
                )}
              >
                {formatPercent(s.occupancy.rate)}
              </dd>
              <dd className="text-xs text-ink-4">
                {s.occupancy.occupied} of {s.occupancy.total} occupied
              </dd>
            </div>
          </div>
          <div>
            <dt className="text-xs text-ink-4">Rent due this month</dt>
            <dd
              className="text-xl font-semibold tabular-nums"
              title={`${formatRWF(s.month.due)} RWF`}
            >
              {formatCompactRWF(s.month.due)}{" "}
              <span className="text-sm font-medium text-ink-4">RWF</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-4">Collected</dt>
            <dd className="text-xl font-semibold tabular-nums">
              {formatPercent(collected)}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-ink-4">
              <Tooltip>
                <TooltipTrigger className="underline decoration-dotted underline-offset-2">
                  PEC net this month
                </TooltipTrigger>
                <TooltipContent>
                  Commission earned minus maintenance spent on this property
                </TooltipContent>
              </Tooltip>
            </dt>
            <dd
              className={cn(
                "text-xl font-semibold tabular-nums",
                net < 0 && "text-danger",
              )}
            >
              {formatCompactRWF(net)}{" "}
              <span className="text-sm font-medium text-ink-4">RWF</span>
            </dd>
          </div>
        </dl>
      </div>
      <Gallery
        id={p.id}
        name={p.name}
        open={gallery}
        onOpenChange={setGallery}
      />
      {edit ? <EditModal d={d} open={edit} onOpenChange={setEdit} /> : null}
      <ConfirmDialog
        open={archive}
        onOpenChange={setArchive}
        danger
        title={`Archive ${p.name}?`}
        description="It will be hidden from lists. Leases and history are kept. Type the name to confirm."
        confirmText={p.name}
        confirmLabel="Archive"
        onConfirm={() => {
          setArchive(false);
          void doArchive(true);
        }}
      />
    </header>
  );
}

function HeaderSkeleton() {
  return (
    <div
      className="grid gap-4 rounded-card border border-line bg-surface p-4 lg:grid-cols-[340px_1fr]"
      role="status"
      aria-label="Loading property"
    >
      <Skeleton className="aspect-[4/3] w-full" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}

/**
 * S11 property layout: header, route tabs, the tab page, and the URL-driven panels
 * (`?unit=` UnitPanel, `&pay=1` payment, `?newLease=1&step=` lease flow; a page on phones).
 */
export function PropertyDetailShell({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const mobile = useIsMobile();
  const [q, setQ] = useQueryStates(SPEC);
  const detail = useQuery(() => realEstateApi.getPropertyDetail(slug), [slug]);
  const d = detail.data;
  const base = `/real-estate/properties/${slug}`;

  // Phones get the full-page lease flow (S12 §3).
  useEffect(() => {
    if (mobile && q.newLease)
      router.replace(
        `/real-estate/leases/new?property=${slug}${q.unit ? `&unit=${encodeURIComponent(q.unit)}` : ""}&step=${q.step}`,
      );
  }, [mobile, q.newLease, q.unit, q.step, router, slug]);

  if (detail.error && !d) {
    const nf = (detail.error as ApiError).code === "not-found";
    if ((detail.error as ApiError).code === "forbidden")
      return (
        <NoAccess
          module="Real estate"
          title="You don't have access to this property"
          description="Ask a Real Estate manager."
        />
      );
    return (
      <ErrorState
        title={
          nf
            ? "This property doesn't exist or was archived."
            : `We couldn't load this property.`
        }
        description={nf ? undefined : errorText(detail.error)}
        onRetry={nf ? undefined : detail.retry}
        action={
          nf ? (
            <Button asChild variant="outline">
              <Link href="/real-estate/properties">Back to properties</Link>
            </Button>
          ) : undefined
        }
      />
    );
  }
  if (!d)
    return (
      <div className="flex flex-col gap-6">
        <HeaderSkeleton />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );

  const openUnit = (label: string, pay?: boolean) =>
    guardPanel(() => {
      const row = d.rows.find((r) => r.unit.label === label);
      if (row?.status === "vacant" && !pay)
        setQ({ newLease: "1", unit: label, step: null, pay: null }, "push");
      else setQ({ unit: label, pay: pay ? "1" : null, newLease: null }, "push");
    });
  const newLease = (label?: string) =>
    setQ({ newLease: "1", unit: label ?? null, step: null, pay: null }, "push");
  const open = d.stats.openTickets;

  return (
    <PropertyCtx.Provider value={{ data: d, openUnit, newLease }}>
      <DetailPage
        header={
          <PropertyHeader
            d={d}
            onAddTenant={() => newLease()}
            compact={pathname !== base}
          />
        }
        tabsLabel="Property sections"
        tabs={[
          { href: base, label: "Overview" },
          {
            href: `${base}/units`,
            label: "Units",
            count: d.stats.occupancy.total,
          },
          {
            href: `${base}/leases`,
            label: "Leases",
            count: d.rows.filter((r) => r.lease).length,
          },
          { href: `${base}/money`, label: "Money" },
          {
            href: `${base}/maintenance`,
            label: "Maintenance",
            count: open || undefined,
          },
          {
            href: `${base}/documents`,
            label: "Documents",
            count: d.documents.length || undefined,
          },
        ]}
        mobileActions={
          d.property.status === "active" && d.stats.occupancy.vacant ? (
            <Button onClick={() => newLease()}>
              <UserPlusIcon /> Add tenant
            </Button>
          ) : undefined
        }
      >
        {children}
      </DetailPage>
      {q.unit && !q.newLease ? (
        <UnitPanel
          key={q.unit}
          propertySlug={slug}
          unitLabel={q.unit}
          pay={q.pay === "1"}
          onPayChange={(p) => setQ({ pay: p ? "1" : null })}
          onClose={() => setQ({ unit: null, pay: null })}
          onNewLease={() => newLease(q.unit)}
        />
      ) : null}
      {q.newLease && !mobile ? (
        <NewLeaseFlow
          variant="panel"
          scopeProperty={slug}
          propertySlug={q.unit ? slug : undefined}
          unitLabel={q.unit || undefined}
          step={q.step}
          onStepChange={(step) => setQ({ step }, "push")}
          onUnitChange={(_, label) => setQ({ unit: label, step: null })}
          onClose={() => setQ({ newLease: null, step: null, unit: null })}
          onCreated={(r) =>
            setQ({
              newLease: null,
              step: null,
              unit: r.unitLabel,
              pay: r.collectNow ? "1" : null,
            })
          }
        />
      ) : null}
    </PropertyCtx.Provider>
  );
}
