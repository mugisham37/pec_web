"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ClockIcon,
  DownloadIcon,
  FileWarningIcon,
  FolderIcon,
  FolderInputIcon,
  LayoutGridIcon,
  LinkIcon,
  ListIcon,
  RefreshCwIcon,
  TagIcon,
  Trash2Icon,
  UploadIcon,
  UsersIcon,
  CalendarClockIcon,
  FilesIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { BulkActionBar } from "@/components/blocks/bars";
import { CardGrid, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { PageHeader } from "@/components/blocks/entity-header";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoResultsState,
} from "@/components/blocks/states";
import { ListToolbar } from "@/components/sections/scaffold/list-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import {
  downloadDocument,
  DocumentPreviewPane,
  FilePreviewPanel,
  UploadModal,
  type PreviewFile,
} from "@/components/sections/shared/files";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { FileTypeIcon, PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { recordsApi, useDb, useQuery } from "@/data/api";
import type { UploadInput } from "@/data/api/records";
import {
  deleteBlock,
  docDepartment,
  docTags,
  FOLDER_LABEL,
  FOLDERS,
  isExpiring,
  isRecent,
  missingDocuments,
  retainUntil,
  SMART,
  SMART_LABEL,
  type DocFolder,
  type MissingDoc,
  type SmartFolder,
} from "@/data/selectors/records";
import { taxReturnHref } from "@/data/selectors/compliance";
import type { DB } from "@/data/schema";
import type { Document } from "@/domain/index";
import { check } from "@/domain/permissions";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatFileSize } from "@/lib/format";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";

type FolderKey = "all" | DocFolder | SmartFolder;
const FOLDER_KEYS = ["all", ...FOLDERS, ...SMART] as const;
const SPEC = {
  folder: { ...parseAsEnum(FOLDER_KEYS), default: "all" as FolderKey },
  file: { ...parseAsString, default: "", history: "push" as const },
  q: { ...parseAsString, default: "" },
  tag: { ...parseAsString, default: "" },
  view: {
    ...parseAsEnum(["list", "grid"] as const),
    default: "list" as "list" | "grid",
  },
};
/** shortcut: fixed demo quota, read the real one from storage when pec_server exists. */
const QUOTA_BYTES = 5 * 1024 ** 3;
const DEPT_LABEL: Record<string, string> = {
  "real-estate": "Real Estate team",
  events: "Events team",
  ecommerce: "E-commerce team",
  finance: "Finance team",
  admin: "Admin",
};

const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "Africa/Kigali",
});
const XL = "(min-width: 1280px)";
const subXl = (cb: () => void) => {
  const m = window.matchMedia(XL);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useXl = () =>
  useSyncExternalStore(
    subXl,
    () => window.matchMedia(XL).matches,
    () => true,
  );

/** "VAT return · 2026-11" and where it lives, for a file's link. */
export function linkOf(
  db: DB,
  link: Document["link"],
): { label: string; href?: string } | undefined {
  if (!link) return undefined;
  switch (link.type) {
    case "contract": {
      const c = db.contracts.find((x) => x.id === link.id);
      return c && { label: `Contract · ${c.ref}`, href: `/contracts/${c.ref}` };
    }
    case "requisition": {
      const r = db.requisitions.find((x) => x.id === link.id);
      return (
        r && { label: `Requisition · ${r.ref}`, href: `/requisitions/${r.ref}` }
      );
    }
    case "tax-return": {
      const t = db.taxReturns.find((x) => x.id === link.id);
      return (
        t && {
          label: `${t.type.toUpperCase()} return · ${t.period}`,
          href: taxReturnHref(t),
        }
      );
    }
    case "event": {
      const e = db.events.find((x) => x.id === link.id);
      return e && { label: `Event · ${e.name}`, href: `/events/${e.slug}` };
    }
    case "lease": {
      const l = db.leases.find((x) => x.id === link.id);
      return (
        l && { label: `Lease · ${l.ref}`, href: `/real-estate/leases/${l.ref}` }
      );
    }
    case "bill": {
      const b = db.bills.find((x) => x.id === link.id);
      return (
        b && {
          label: `Bill · ${b.supplierName}${b.supplierRef ? ` ${b.supplierRef}` : ""}`,
          href: `/finance/bills?status=all&bill=${b.ref}`,
        }
      );
    }
    case "invoice": {
      const i = db.invoices.find((x) => x.id === link.id);
      return (
        i && { label: `Invoice · ${i.ref}`, href: `/finance/invoices/${i.ref}` }
      );
    }
    default:
      return { label: link.type };
  }
}

const col = createColumnHelper<typeof dataTableFeatures, Document>();

/** S52 company file store (?folder=&file=&q=&tag=&view=). */
export function DocumentsPage() {
  const db = useDb();
  const { user } = useSession();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => recordsApi.listDocuments(), []);
  const canUpload = useCan("documents", "create");
  const xl = useXl();
  const [sel, setSel] = useState<Record<string, true>>({});
  const [upload, setUpload] = useState<{
    folder: DocFolder;
    link?: MissingDoc["link"];
    title?: string;
  }>();
  const [replace, setReplace] = useState<Document>();
  const [move, setMove] = useState<Document[]>();
  const [del, setDel] = useState<Document[]>();

  const all = data.data ?? [];
  const nameOf = (id: string) =>
    db.users.find((u) => u.id === id)?.name ?? "Someone";
  const inFolder = (d: Document, f: FolderKey) =>
    f === "all"
      ? true
      : f === "recent"
        ? isRecent(d)
        : f === "expiring"
          ? isExpiring(db, d)
          : f === "missing"
            ? false
            : d.folder === f;
  const needle = q.q.trim().toLowerCase();
  const rows = all
    .filter(
      (d) =>
        inFolder(d, q.folder) &&
        (!q.tag || docTags(d).includes(q.tag)) &&
        (!needle ||
          `${d.name} ${linkOf(db, d.link)?.label ?? ""} ${docTags(d).join(" ")}`
            .toLowerCase()
            .includes(needle)),
    )
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const missing = missingDocuments(db);
  const used = all.reduce((s, d) => s + d.sizeBytes, 0);
  const tags = [...new Set(all.flatMap(docTags))].sort();
  const open = all.find((d) => d.id === q.file);
  const selected = rows.filter((d) => sel[d.id]);
  const folderTitle =
    q.folder === "all"
      ? "All files"
      : q.folder in FOLDER_LABEL
        ? FOLDER_LABEL[q.folder as DocFolder]
        : SMART_LABEL[q.folder as SmartFolder];

  const canDo = (d: Document, action: "edit" | "delete") =>
    !!user &&
    check(user, "documents", action, {
      ownerId: d.uploaderId,
      department: docDepartment(db, d),
    }).ok;
  const download = (docs: Document[]) => {
    docs.forEach(downloadDocument);
    notify.success(
      docs.length === 1
        ? `Downloaded ${docs[0].name}`
        : `Downloaded ${docs.length} files`,
    );
  };
  const share = async (d: Document) => {
    try {
      const url = await recordsApi.shareLink(d.id, window.location.origin);
      await navigator.clipboard?.writeText(url);
      notify.success("Link copied — works for signed-in PEC users for 7 days");
    } catch (e) {
      notify.error("Couldn't copy the link.", { description: errorText(e) });
    }
  };
  const blockOf = (d: Document) =>
    deleteBlock(d) ??
    (canDo(d, "delete")
      ? undefined
      : "You can't delete this file. Ask Finance.");
  const actionsFor = (d: Document) => {
    const block = blockOf(d);
    return [
      {
        label: "Download",
        icon: <DownloadIcon />,
        onSelect: () => download([d]),
      },
      {
        label: "Copy share link",
        icon: <LinkIcon />,
        onSelect: () => share(d),
      },
      {
        label: "Replace (new version)",
        icon: <RefreshCwIcon />,
        onSelect: () => setReplace(d),
        disabled: !canDo(d, "edit") || d.locked,
      },
      {
        label: "Move",
        icon: <FolderInputIcon />,
        onSelect: () => setMove([d]),
        disabled: !canDo(d, "edit"),
      },
      "separator" as const,
      {
        label: block ? "Delete (kept)" : "Delete",
        icon: <Trash2Icon />,
        danger: true,
        disabled: !!block,
        onSelect: () => setDel([d]),
      },
    ];
  };

  const columns = col.columns([
    col.accessor("name", {
      header: "Name",
      cell: (c) => (
        <span className="flex min-w-56 items-center gap-3">
          <FileTypeIcon name={c.getValue()} />
          <span className="min-w-0">
            <span className="line-clamp-2 font-medium">{c.getValue()}</span>
            <span className="mt-1 flex flex-wrap gap-1">
              {docTags(c.row.original).map((t) => (
                <Chip
                  key={t}
                  tone={t === "signed" ? "success" : "neutral"}
                  className="text-[11px]"
                >
                  {t}
                </Chip>
              ))}
            </span>
            {c.row.original.version > 1 ? (
              <span className="text-xs text-ink-4">
                v{c.row.original.version}
              </span>
            ) : null}
          </span>
        </span>
      ),
    }),
    col.display({
      id: "link",
      header: "Linked to",
      cell: (c) => {
        const l = linkOf(db, c.row.original.link);
        return l ? (
          l.href ? (
            <Link
              href={l.href}
              onClick={(e) => e.stopPropagation()}
              className="inline-block max-w-44 rounded-md bg-sunken px-2 py-1 text-xs leading-snug text-ink-2 hover:bg-brand-tint hover:text-brand-ink"
            >
              {l.label}
            </Link>
          ) : (
            <span className="text-xs text-ink-3">{l.label}</span>
          )
        ) : (
          <span className="text-xs text-ink-4">
            {FOLDER_LABEL[c.row.original.folder]}
          </span>
        );
      },
      meta: { hideBelow: "lg" },
    }),
    col.accessor("uploadedAt", {
      header: "Uploaded",
      cell: (c) => (
        <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-ink-3">
          <PersonAvatar name={nameOf(c.row.original.uploaderId)} size="xs" />
          {formatDate(c.getValue(), "short")}
        </span>
      ),
    }),
    col.accessor("sizeBytes", {
      header: "Size",
      cell: (c) => (
        <span className="whitespace-nowrap tabular-nums text-ink-3">
          {formatFileSize(c.getValue())}
        </span>
      ),
      meta: { numeric: true, hideBelow: "md" },
    }),
    col.display({
      id: "menu",
      header: () => <span className="sr-only">Actions</span>,
      cell: (c) => (
        <span onClick={(e) => e.stopPropagation()}>
          <ActionMenu
            label={`Actions for ${c.row.original.name}`}
            items={actionsFor(c.row.original)}
          />
        </span>
      ),
    }),
  ]);

  const preview = (d: Document): PreviewFile => {
    const l = linkOf(db, d.link);
    return {
      id: d.id,
      name: d.name,
      sizeBytes: d.sizeBytes,
      uploadedAt: d.uploadedAt,
      uploader: nameOf(d.uploaderId),
      version: d.version,
      locked: d.locked,
      confidential: d.confidential,
      linkedTo: l ? (
        l.href ? (
          <Link className="text-brand-ink hover:underline" href={l.href}>
            {l.label}
          </Link>
        ) : (
          l.label
        )
      ) : (
        FOLDER_LABEL[d.folder]
      ),
    };
  };
  const previewActions = (d: Document) => {
    const block = blockOf(d);
    return (
      <>
        <Button size="sm" variant="outline" onClick={() => download([d])}>
          <DownloadIcon /> Download
        </Button>
        <Button size="sm" variant="outline" onClick={() => share(d)}>
          <LinkIcon /> Share link
        </Button>
        {canDo(d, "edit") && !d.locked ? (
          <Button size="sm" variant="outline" onClick={() => setReplace(d)}>
            <RefreshCwIcon /> Replace
          </Button>
        ) : null}
        {canDo(d, "edit") ? (
          <Button size="sm" variant="outline" onClick={() => setMove([d])}>
            <FolderInputIcon /> Move
          </Button>
        ) : null}
        {block ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0}>
                <Button size="sm" variant="outline" disabled>
                  <Trash2Icon /> Delete
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{block}</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="text-danger"
            onClick={() => setDel([d])}
          >
            <Trash2Icon /> Delete
          </Button>
        )}
      </>
    );
  };
  const previewExtra = (d: Document) => {
    const until = retainUntil(d);
    const dept = docDepartment(db, d);
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {docTags(d).map((t) => (
            <Chip key={t} tone="neutral">
              <TagIcon className="size-3" /> {t}
            </Chip>
          ))}
        </div>
        {until ? (
          <Callout tone="info">
            Keep until {formatDate(until, "medium")} — tax and accounting
            records are kept 10 years. Can&apos;t be deleted before then.
          </Callout>
        ) : null}
        <p className="flex items-center gap-2 text-sm text-ink-3">
          <UsersIcon className="size-4" aria-hidden /> Access:{" "}
          {d.confidential
            ? "CEO · Finance manager"
            : `${(dept && DEPT_LABEL[dept]) ?? "Everyone with Documents access"} · CEO`}
        </p>
      </div>
    );
  };

  const folderNav = (
    <nav aria-label="Folders" className="flex flex-col gap-4 text-sm">
      <FolderLink
        active={q.folder === "all"}
        onClick={() => setQ({ folder: "all", file: "" })}
        icon={<FilesIcon />}
        label="All files"
        count={all.length}
      />
      <div>
        <p className="mb-1 px-2 text-xs font-medium tracking-wide text-ink-4 uppercase">
          Folders
        </p>
        {FOLDERS.map((f) => (
          <FolderLink
            key={f}
            active={q.folder === f}
            onClick={() => setQ({ folder: f, file: "" })}
            icon={<FolderIcon />}
            label={FOLDER_LABEL[f]}
            count={all.filter((d) => d.folder === f).length}
          />
        ))}
      </div>
      <div>
        <p className="mb-1 px-2 text-xs font-medium tracking-wide text-ink-4 uppercase">
          Smart
        </p>
        <FolderLink
          active={q.folder === "recent"}
          onClick={() => setQ({ folder: "recent", file: "" })}
          icon={<ClockIcon />}
          label={SMART_LABEL.recent}
          count={all.filter((d) => isRecent(d)).length}
        />
        <FolderLink
          active={q.folder === "missing"}
          onClick={() => setQ({ folder: "missing", file: "" })}
          icon={<FileWarningIcon />}
          label={SMART_LABEL.missing}
          count={missing.length}
          warn
        />
        <FolderLink
          active={q.folder === "expiring"}
          onClick={() => setQ({ folder: "expiring", file: "" })}
          icon={<CalendarClockIcon />}
          label={SMART_LABEL.expiring}
          count={all.filter((d) => isExpiring(db, d)).length}
          warn
        />
      </div>
      {tags.length ? (
        <div>
          <p className="mb-2 px-2 text-xs font-medium tracking-wide text-ink-4 uppercase">
            Tags
          </p>
          <div className="flex flex-wrap gap-1.5 px-1">
            {tags.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={q.tag === t}
                onClick={() => setQ({ tag: q.tag === t ? "" : t })}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs",
                  q.tag === t
                    ? "border-brand bg-brand-tint text-brand-ink"
                    : "border-line text-ink-3 hover:bg-sunken",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </nav>
  );

  const mobileCard = (d: Document) => (
    <div className="flex items-start gap-3">
      <FileTypeIcon name={d.name} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-medium">{d.name}</p>
        <p className="text-xs text-ink-4">
          {nameOf(d.uploaderId)
            .split(" ")
            .map((x) => x[0])
            .join("")}{" "}
          · {formatDate(d.uploadedAt, "short")} · {formatFileSize(d.sizeBytes)}
        </p>
        {linkOf(db, d.link) ? (
          <p className="mt-0.5 truncate text-xs text-ink-3">
            {linkOf(db, d.link)!.label}
          </p>
        ) : null}
      </div>
    </div>
  );

  const list =
    q.folder === "missing" ? (
      <MissingList
        items={missing}
        canUpload={canUpload}
        onUpload={(m) =>
          setUpload({
            folder: m.folder,
            link: m.link,
            title: `Upload · ${m.label}`,
          })
        }
      />
    ) : q.view === "grid" ? (
      data.loading && !data.data ? (
        <LinesSkeleton rows={6} />
      ) : rows.length ? (
        <CardGrid min={170}>
          {rows.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setQ({ file: d.id })}
              className={cn(
                "flex flex-col gap-3 rounded-card border bg-surface p-4 text-left shadow-xs hover:border-brand",
                q.file === d.id
                  ? "border-brand ring-2 ring-brand/20"
                  : "border-line",
              )}
            >
              <span className="grid aspect-[4/3] place-items-center rounded-md bg-sunken">
                <FileTypeIcon name={d.name} />
              </span>
              <span className="line-clamp-2 text-sm font-medium">{d.name}</span>
              <span className="text-xs text-ink-4">
                {formatDate(d.uploadedAt, "short")} ·{" "}
                {formatFileSize(d.sizeBytes)}
              </span>
            </button>
          ))}
        </CardGrid>
      ) : (
        <EmptyFolder />
      )
    ) : (
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(d) => d.id}
        activeRowId={q.file || undefined}
        onRowClick={(d) => setQ({ file: d.id })}
        selection={sel}
        onSelectionChange={setSel}
        groupBy={(d) => MONTH.format(new Date(d.uploadedAt))}
        loading={data.loading && !data.data}
        skeletonRows={8}
        pageSize={25}
        mobileCard={mobileCard}
        caption={`${folderTitle} files`}
        empty={<EmptyFolder />}
      />
    );

  function EmptyFolder() {
    return needle || q.tag ? (
      <NoResultsState
        title={`No files match ${needle ? `“${q.q}”` : `tag “${q.tag}”`}`}
        description="Searched file names, links and tags in this folder."
        onClear={() => setQ({ q: "", tag: "" })}
      />
    ) : (
      <EmptyState
        icon={<FolderIcon />}
        title={`No files in ${folderTitle} yet`}
        description="Upload the first one — PDF, images, Excel or Word up to 20 MB."
        action={
          canUpload ? (
            <Button
              onClick={() =>
                setUpload({
                  folder:
                    q.folder in FOLDER_LABEL
                      ? (q.folder as DocFolder)
                      : "company",
                })
              }
            >
              <UploadIcon /> Upload
            </Button>
          ) : undefined
        }
      />
    );
  }

  const confirmDelete = async () => {
    if (!del) return;
    try {
      const r = await recordsApi.deleteDocuments(del.map((d) => d.id));
      setDel(undefined);
      setSel({});
      if (q.file && r.removed.some((d) => d.id === q.file)) setQ({ file: "" });
      toastUndo(
        `${r.removed.length === 1 ? r.removed[0].name : `${r.removed.length} files`} deleted${r.kept.length ? ` · ${r.kept.length} kept by retention` : ""}`,
        () => recordsApi.restoreDocuments(r.removed),
      );
    } catch (e) {
      notify.error("Couldn't delete.", { description: errorText(e) });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Documents"
        kpis={
          <div className="-mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-4">
            <span>
              {all.length.toLocaleString("en-US")} files ·{" "}
              {formatFileSize(used)} of 5 GB used
            </span>
            <ProgressBar
              value={used / QUOTA_BYTES}
              label="Storage used"
              className="w-40"
            />
          </div>
        }
        actions={
          <>
            <SegmentedControl
              aria-label="View"
              size="sm"
              value={q.view}
              onChange={(v) => setQ({ view: v })}
              segments={[
                {
                  value: "list",
                  label: (
                    <>
                      <ListIcon className="size-4" /> List
                    </>
                  ),
                },
                {
                  value: "grid",
                  label: (
                    <>
                      <LayoutGridIcon className="size-4" /> Grid
                    </>
                  ),
                },
              ]}
            />
            {canUpload ? (
              <Button
                onClick={() =>
                  setUpload({
                    folder:
                      q.folder in FOLDER_LABEL
                        ? (q.folder as DocFolder)
                        : "company",
                  })
                }
              >
                <UploadIcon /> Upload
              </Button>
            ) : null}
          </>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_340px]">
        <Panel className="max-lg:hidden">{folderNav}</Panel>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="lg:hidden">
            <SimpleSelect
              aria-label="Folder"
              value={q.folder}
              onChange={(f) => setQ({ folder: f, file: "" })}
              options={FOLDER_KEYS.map((f) => ({
                value: f,
                label:
                  f === "all"
                    ? `All files (${all.length})`
                    : f in FOLDER_LABEL
                      ? FOLDER_LABEL[f as DocFolder]
                      : SMART_LABEL[f as SmartFolder],
                group:
                  f === "all" ? "" : f in FOLDER_LABEL ? "Folders" : "Smart",
              }))}
            />
          </div>
          {q.folder !== "missing" ? (
            <ListToolbar
              search={{
                value: q.q,
                onChange: (v) => setQ({ q: v }),
                placeholder: `Search ${folderTitle.toLowerCase()}`,
              }}
              filters={
                tags.length
                  ? [
                      {
                        key: "tag",
                        label: "Tag",
                        options: tags.map((t) => ({ value: t, label: t })),
                        value: q.tag ? [q.tag] : [],
                        onChange: (v) => setQ({ tag: v.at(-1) ?? "" }),
                      },
                    ]
                  : []
              }
              exportMenu={
                <ExportMenu
                  title={`Documents – ${folderTitle}`}
                  module="documents"
                  noun="files"
                  rows={rows}
                  columns={[
                    { header: "Name", value: (d) => d.name },
                    { header: "Folder", value: (d) => FOLDER_LABEL[d.folder] },
                    {
                      header: "Linked to",
                      value: (d) => linkOf(db, d.link)?.label ?? "",
                    },
                    {
                      header: "Uploaded",
                      value: (d) => d.uploadedAt.slice(0, 10),
                    },
                    { header: "By", value: (d) => nameOf(d.uploaderId) },
                    { header: "Size (bytes)", value: (d) => d.sizeBytes },
                    { header: "Version", value: (d) => d.version },
                  ]}
                />
              }
              resultCount={data.data ? rows.length : undefined}
              noun="files"
            />
          ) : null}
          {data.error && !data.data ? (
            <div className="rounded-card border border-line bg-surface shadow-xs">
              <ErrorState
                title="Couldn't load documents"
                description={data.error.message}
                onRetry={data.retry}
              />
            </div>
          ) : (
            list
          )}
        </div>
        {xl ? (
          <Panel
            title={
              open ? (
                <span className="line-clamp-2">{open.name}</span>
              ) : (
                "Preview"
              )
            }
            icon={open ? <FileTypeIcon name={open.name} /> : <FilesIcon />}
            className="sticky top-20"
          >
            {open ? (
              <div className="flex flex-col gap-4">
                <DocumentPreviewPane
                  file={preview(open)}
                  actions={previewActions(open)}
                />
                {previewExtra(open)}
              </div>
            ) : (
              <EmptyState
                title="Pick a file"
                description="Choose a file to preview it, see where it's linked and who can open it."
              />
            )}
          </Panel>
        ) : null}
      </div>

      {!xl ? (
        <FilePreviewPanel
          open={!!open}
          onOpenChange={(o) => !o && setQ({ file: "" })}
          file={open && preview(open)}
          actions={
            open ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2">
                  {previewActions(open)}
                </div>
                {previewExtra(open)}
              </div>
            ) : undefined
          }
        />
      ) : null}

      <BulkActionBar count={selected.length} onClear={() => setSel({})}>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => download(selected)}
        >
          <DownloadIcon /> Download
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setMove(selected)}
          disabled={!selected.every((d) => canDo(d, "edit"))}
        >
          <FolderInputIcon /> Move
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setDel(selected)}
          disabled={selected.every((d) => !!blockOf(d))}
        >
          <Trash2Icon /> Delete
        </Button>
      </BulkActionBar>

      {upload ? (
        <UploadDocuments
          key={`${upload.folder}-${upload.link?.id ?? ""}`}
          init={upload}
          onClose={() => setUpload(undefined)}
        />
      ) : null}
      {replace ? (
        <UploadModal
          open
          onOpenChange={(o) => !o && setReplace(undefined)}
          title={`Replace ${replace.name}`}
          description={`Saves version v${replace.version + 1}. The current version stays in the history.`}
          accept=".pdf,.jpg,.jpeg,.png,.xlsx,.docx"
          maxSize={20 * 1024 ** 2}
          onUpload={async (f) => {
            const v = await recordsApi.replaceDocument(replace.id, {
              name: f.name,
              sizeBytes: f.size,
            });
            notify.info(`New version v${v} saved`);
          }}
        />
      ) : null}
      {move ? (
        <MoveModal
          docs={move}
          onClose={() => (setMove(undefined), setSel({}))}
        />
      ) : null}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(undefined)}
        danger
        title={
          del?.length === 1
            ? `Delete ${del[0].name}?`
            : `Delete ${del?.length ?? 0} files?`
        }
        description={
          del && del.some((d) => blockOf(d))
            ? `${del.filter((d) => blockOf(d)).length} of them are kept by retention or locked and will stay. The rest are removed for everyone.`
            : "Removed for everyone. You can undo for 10 seconds."
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function FolderLink({
  active,
  onClick,
  icon,
  label,
  count,
  warn,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  count: number;
  warn?: boolean;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-ink-2 hover:bg-sunken [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-4",
        active &&
          "bg-brand-tint font-medium text-brand-ink [&_svg]:text-brand-ink",
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span
        className={cn(
          "text-xs tabular-nums",
          warn && count
            ? "rounded-full bg-warning-tint px-1.5 font-medium text-warning"
            : "text-ink-4",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function MissingList({
  items,
  canUpload,
  onUpload,
}: {
  items: MissingDoc[];
  canUpload: boolean;
  onUpload: (m: MissingDoc) => void;
}) {
  if (!items.length)
    return (
      <EmptyState
        icon={<FilesIcon />}
        title="Nothing missing"
        description="Every paid requisition, filed return and active contract has its file."
      />
    );
  return (
    <section className="rounded-card border border-line bg-surface shadow-xs">
      <p className="border-b border-line px-4 py-3 text-sm text-ink-3">
        These records need a file. Upload it here and it links itself.
      </p>
      <ul className="divide-y divide-line">
        {items.map((m) => (
          <li
            key={m.key}
            className="flex flex-wrap items-center gap-3 px-4 py-3"
          >
            <FileWarningIcon className="size-4 text-warning" aria-hidden />
            <span className="min-w-0 flex-1">
              <Link
                href={m.href}
                className="block text-sm font-medium hover:underline"
              >
                {m.label}
              </Link>
              <span className="block truncate text-xs text-ink-4">
                {m.detail}
              </span>
            </span>
            <Chip tone="neutral">{FOLDER_LABEL[m.folder]}</Chip>
            {canUpload ? (
              <Button size="sm" variant="outline" onClick={() => onUpload(m)}>
                <UploadIcon /> Upload
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function UploadDocuments({
  init,
  onClose,
}: {
  init: { folder: DocFolder; link?: UploadInput["link"]; title?: string };
  onClose: () => void;
}) {
  const [folder, setFolder] = useState<DocFolder>(init.folder);
  const [tags, setTags] = useState("");
  return (
    <UploadModal
      open
      onOpenChange={(o) => !o && onClose()}
      title={init.title ?? "Upload files"}
      description="PDF, JPG, PNG, XLSX or DOCX, up to 20 MB each."
      accept=".pdf,.jpg,.jpeg,.png,.xlsx,.docx"
      maxSize={20 * 1024 ** 2}
      extra={
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Folder" htmlFor="up-folder">
            <SimpleSelect
              id="up-folder"
              value={folder}
              onChange={setFolder}
              options={FOLDERS.map((f) => ({
                value: f,
                label: FOLDER_LABEL[f],
              }))}
              disabled={!!init.link}
            />
          </FormField>
          <FormField
            label="Tags"
            htmlFor="up-tags"
            helper="Comma separated, e.g. receipt, EBM"
          >
            <Input
              id="up-tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              maxLength={120}
            />
          </FormField>
        </div>
      }
      onUpload={(f) =>
        recordsApi.uploadDocument({
          name: f.name,
          sizeBytes: f.size,
          folder,
          link: init.link,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter((t) => t && t.length <= 30),
        })
      }
    />
  );
}

function MoveModal({
  docs,
  onClose,
}: {
  docs: Document[];
  onClose: () => void;
}) {
  const [folder, setFolder] = useState<DocFolder | "">("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!folder) return;
    setBusy(true);
    try {
      const before = await recordsApi.moveDocuments(
        docs.map((d) => d.id),
        folder,
      );
      onClose();
      toastUndo(
        `Moved ${docs.length === 1 ? docs[0].name : `${docs.length} files`} to ${FOLDER_LABEL[folder]}`,
        () => recordsApi.restoreFolders(before),
      );
    } catch (e) {
      notify.error("Couldn't move.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={
        docs.length === 1 ? `Move ${docs[0].name}` : `Move ${docs.length} files`
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={go} loading={busy} disabled={!folder}>
            Move
          </Button>
        </>
      }
    >
      <FormField label="To folder" htmlFor="move-folder">
        <SimpleSelect
          id="move-folder"
          value={folder}
          onChange={setFolder}
          placeholder="Pick a folder"
          options={FOLDERS.map((f) => ({ value: f, label: FOLDER_LABEL[f] }))}
        />
      </FormField>
    </Modal>
  );
}
