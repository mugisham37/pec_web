"use client";

import { IS_API } from "@/data/api/source";
import { http } from "@/data/http/client";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  DownloadIcon,
  ImagePlusIcon,
  MinusIcon,
  PlusIcon,
  RotateCwIcon,
  LockIcon,
  ShieldIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DetailGrid } from "@/components/blocks/cards";
import { DocumentViewer, PaperDocument } from "@/components/blocks/documents";
import { Modal, SidePanel } from "@/components/blocks/overlays";
import { EmptyState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FileTypeIcon } from "@/components/ui/identity";
import { Money } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { KeyValueRow } from "@/components/ui/rows";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PanelBoundary, type AsyncProps } from "../scaffold/overview-page";

export type PreviewFile = {
  id: string;
  name: string;
  /** Image or PDF URL; without it a paper placeholder with the file name is shown. */
  src?: string;
  sizeBytes?: number;
  uploadedAt?: string;
  uploader?: string;
  version?: number;
  locked?: boolean;
  confidential?: boolean;
  /** "Lease · LSE-2026-0102". */
  linkedTo?: ReactNode;
};

/**
 * Inline document preview with its facts (size, version, uploader, link, lock).
 * Used by S35 S40 S41 S48 S51 S52 (right pane) and inside FilePreviewPanel.
 */
export function DocumentPreviewPane({
  file,
  actions,
  className,
  ...state
}: AsyncProps & {
  file: PreviewFile | undefined;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      <PanelBoundary
        {...state}
        skeleton={<Skeleton className="aspect-[3/4] w-full rounded-card" />}
        isEmpty={!file}
        empty={
          <EmptyState
            title="Pick a file"
            description="Choose a file on the left to preview it here."
          />
        }
      >
        {file ? (
          <>
            <DocumentViewer
              src={file.src}
              fileName={file.name}
              onDownload={
                file.src
                  ? () => window.open(file.src, "_blank", "noopener")
                  : undefined
              }
              className="max-h-[70dvh]"
            >
              <PaperDocument className="mx-auto max-w-md">
                <div className="flex items-center gap-3">
                  <FileTypeIcon name={file.name} />
                  <span className="font-medium">{file.name}</span>
                </div>
                <div className="mt-6 flex flex-col gap-2" aria-hidden>
                  {[90, 75, 82, 60, 88, 40].map((w, i) => (
                    <span
                      key={i}
                      className="h-2 rounded bg-sunken"
                      style={{ width: `${w}%` }}
                    />
                  ))}
                </div>
                <p className="mt-6 text-xs text-ink-4">
                  Preview isn&apos;t available for this file. Download it to
                  read it.
                </p>
              </PaperDocument>
            </DocumentViewer>
            <div className="flex flex-wrap gap-1.5">
              {file.locked ? (
                <Chip tone="neutral">
                  <LockIcon className="size-3" /> Locked
                </Chip>
              ) : null}
              {file.confidential ? (
                <Chip tone="warning">
                  <ShieldIcon className="size-3" /> Confidential
                </Chip>
              ) : null}
            </div>
            <DetailGrid>
              {file.sizeBytes ? (
                <KeyValueRow label="Size">
                  {formatFileSize(file.sizeBytes)}
                </KeyValueRow>
              ) : null}
              {file.version ? (
                <KeyValueRow label="Version">v{file.version}</KeyValueRow>
              ) : null}
              {file.uploadedAt ? (
                <KeyValueRow label="Uploaded">
                  {formatDate(file.uploadedAt, "medium")}
                  {file.uploader ? ` · ${file.uploader}` : ""}
                </KeyValueRow>
              ) : null}
              {file.linkedTo ? (
                <KeyValueRow label="Linked to">{file.linkedTo}</KeyValueRow>
              ) : null}
            </DetailGrid>
            {actions ? (
              <div className="flex flex-wrap gap-2">{actions}</div>
            ) : null}
          </>
        ) : null}
      </PanelBoundary>
    </div>
  );
}

/** A file opened from a list in a SidePanel (full page on phones). Used by S52 and attachment lists. */
export function FilePreviewPanel({
  file,
  open,
  onOpenChange,
  actions,
}: {
  file: PreviewFile | undefined;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  actions?: ReactNode;
}) {
  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      fullPageOnMobile
      title={file?.name ?? "File"}
      description={file?.linkedTo}
    >
      <DocumentPreviewPane file={file} actions={actions} />
    </SidePanel>
  );
}

export type ReceiptImage = {
  id: string;
  src?: string;
  vendor: string;
  amount: number;
  date: string;
  status?: "submitted" | "accepted" | "rejected";
  /** Short tag shown on the thumbnail and linked from lines ("R1"). */
  label?: string;
  /** What the receipt says, line by line: rendered as the receipt and read by screen readers. */
  text?: string[];
};

/** A thermal-receipt rendering of the receipt text (the accessible alternative to a photo). */
function ReceiptPaper({ lines, small }: { lines: string[]; small?: boolean }) {
  return (
    <div className={cn("mx-auto w-full max-w-[22rem] bg-white font-mono text-[#2b2b2b] shadow-[0_1px_3px_rgb(0_0_0/0.12)]", small ? "p-1 text-[4px] leading-[6px]" : "p-5 text-[13px] leading-6")}>
      {lines.map((l, i) => (
        <div key={i} className={cn(i === 0 && "text-center font-semibold", /^TOTAL/.test(l) && "mt-1 border-t border-dashed border-[#999] pt-1 font-semibold", i === 1 && "border-b border-dashed border-[#999] pb-1 text-center")}>
          {l}
        </div>
      ))}
    </div>
  );
}

/**
 * Receipt photos: big view with zoom −/+, rotate and download, a labelled thumbnail strip,
 * ←/→ to move. Controlled (`index`/`onIndexChange`) so lines and receipts link both ways.
 * Used by S35 S41.
 */
export function ReceiptViewer({
  receipts,
  index,
  onIndexChange,
  ...state
}: AsyncProps & { receipts: ReceiptImage[] | undefined; index?: number; onIndexChange?: (i: number) => void }) {
  const [own, setOwn] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [turn, setTurn] = useState(0);
  const list = receipts ?? [];
  const i = Math.min(index ?? own, Math.max(0, list.length - 1));
  const setI = (n: number) => {
    setOwn(n);
    setZoom(1);
    setTurn(0);
    onIndexChange?.(n);
  };
  const r = list[i];
  const go = (d: number) => setI((i + d + list.length) % list.length);
  const download = () => {
    if (!r) return;
    const blob = new Blob([(r.text ?? [r.vendor, r.date, String(r.amount)]).join("\n")], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${r.label ?? "receipt"}-${r.vendor.replace(/\W+/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <PanelBoundary
      {...state}
      skeleton={<Skeleton className="aspect-[3/4] w-full rounded-card" />}
      isEmpty={list.length === 0}
      empty={
        <EmptyState
          title="No receipts yet"
          description="Receipts the requester uploads show up here."
        />
      }
    >
      {r ? (
        <div
          className="flex flex-col gap-3"
          tabIndex={0}
          role="group"
          aria-roledescription="carousel"
          aria-label="Receipts"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
          }}
        >
          <div className="overflow-auto rounded-card border border-line bg-subtle p-3" style={{ maxHeight: "28rem" }}>
            <div className="origin-top transition-transform" style={{ transform: `rotate(${turn}deg) scale(${zoom})`, transformOrigin: turn % 180 ? "center" : "top center" }}>
              {r.text?.length ? (
                <>
                  <ReceiptPaper lines={r.text} />
                  <span className="sr-only">{`Receipt ${r.label ?? i + 1} from ${r.vendor}: ${r.text.join(", ")}`}</span>
                </>
              ) : (
                <StockImage src={r.src} alt={`Receipt from ${r.vendor}, ${formatDate(r.date, "medium")}, ${r.amount.toLocaleString("en-US")} RWF`} ratio="3/4" fit="contain" sizes="600px" />
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <div className="min-w-0">
              <div className="truncate font-medium">{r.label ? `${r.label} · ` : ""}{r.vendor}</div>
              <div className="text-xs text-ink-4">
                {formatDate(r.date, "medium")} · {i + 1} of {list.length}
              </div>
            </div>
            <Money amount={r.amount} unit className="font-semibold whitespace-nowrap" />
            {r.status ? (
              <Chip tone={r.status === "accepted" ? "success" : r.status === "rejected" ? "danger" : "neutral"} dot>
                {r.status === "accepted" ? "Accepted" : r.status === "rejected" ? "Rejected" : "To check"}
              </Chip>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {list.length > 1 ? (
              <ul className="flex flex-1 gap-2 overflow-x-auto pb-1">
                {list.map((x, k) => (
                  <li key={x.id} className="shrink-0">
                    <button
                      type="button"
                      aria-label={`Receipt ${x.label ?? k + 1}: ${x.vendor}`}
                      aria-current={k === i || undefined}
                      onClick={() => setI(k)}
                      className={cn("flex w-14 flex-col items-center gap-1 rounded-[8px] border-2 p-0.5 text-xs font-medium", k === i ? "border-brand text-brand-ink" : "border-transparent text-ink-4 hover:border-line")}
                    >
                      <span className="block h-16 w-full overflow-hidden rounded-[6px] bg-subtle">{x.text?.length ? <ReceiptPaper lines={x.text} small /> : <StockImage src={x.src} alt="" ratio="3/4" sizes="56px" />}</span>
                      {x.label ?? k + 1}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="flex-1" />
            )}
            <div className="flex gap-1">
              <Button variant="outline" size="icon-sm" aria-label="Zoom out" disabled={zoom <= 0.6} onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}>
                <MinusIcon />
              </Button>
              <Button variant="outline" size="icon-sm" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((z) => Math.min(2, z + 0.2))}>
                <PlusIcon />
              </Button>
              <Button variant="outline" size="icon-sm" aria-label="Rotate" onClick={() => setTurn((t) => (t + 90) % 360)}>
                <RotateCwIcon />
              </Button>
              <Button variant="outline" size="icon-sm" aria-label="Download receipt" onClick={download}>
                <DownloadIcon />
              </Button>
              {list.length > 1 ? (
                <>
                  <Button variant="outline" size="icon-sm" aria-label="Previous receipt" onClick={() => go(-1)} className="max-sm:hidden">
                    <ArrowLeftIcon />
                  </Button>
                  <Button variant="outline" size="icon-sm" aria-label="Next receipt" onClick={() => go(1)} className="max-sm:hidden">
                    <ArrowRightIcon />
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </PanelBoundary>
  );
}

type Pending = {
  id: string;
  file: File;
  progress: number;
  error?: string;
  done?: boolean;
};

/**
 * Upload files with per-file progress and retry. `onUpload` stores one file (may throw).
 * `accept`/`maxSize` reject bad files with a reason. Used by S35 S40 S41 S48 S51 S52.
 */
export function UploadModal({
  open,
  onOpenChange,
  title = "Upload files",
  description,
  accept,
  maxSize,
  onUpload,
  extra,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title?: string;
  description?: ReactNode;
  /** e.g. "application/pdf,image/*". */
  accept?: string;
  maxSize?: number;
  onUpload: (file: File) => Promise<unknown>;
  /** Folder / link pickers above the drop zone. */
  extra?: ReactNode;
}) {
  const [items, setItems] = useState<Pending[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const busy = items.some((x) => !x.done && !x.error);
  const patch = (id: string, p: Partial<Pending>) =>
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const start = async (p: Pending) => {
    patch(p.id, { progress: 0.15, error: undefined });
    const tick = setInterval(
      () =>
        setItems((xs) =>
          xs.map((x) =>
            x.id === p.id && !x.done && !x.error
              ? { ...x, progress: Math.min(0.9, x.progress + 0.15) }
              : x,
          ),
        ),
      150,
    );
    try {
      await onUpload(p.file);
      patch(p.id, { progress: 1, done: true });
    } catch (e) {
      patch(p.id, { error: errorText(e) });
    } finally {
      clearInterval(tick);
    }
  };
  const add = (files: File[]) => {
    const ps = files.map((file, k) => ({
      id: `${file.name}-${file.size}-${Date.now()}-${k}`,
      file,
      progress: 0,
    }));
    setItems((xs) => [...xs, ...ps]);
    ps.forEach((p) => void start(p));
  };
  const close = (o: boolean) => {
    if (!o) {
      const n = items.filter((x) => x.done).length;
      if (n) notify.success(`${n} file${n === 1 ? "" : "s"} uploaded`);
      setItems([]);
      setRejected([]);
    }
    onOpenChange(o);
  };

  return (
    <Modal
      open={open}
      onOpenChange={close}
      size="md"
      title={title}
      description={description}
      footer={
        <Button onClick={() => close(false)} disabled={busy}>
          {busy ? "Uploading…" : "Done"}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {extra}
        <UploadDropzone
          onFiles={add}
          accept={accept}
          maxSize={maxSize}
          onReject={(f, reason) => setRejected((r) => [...r, `${f.name} (${reason.toLowerCase()})`])} />
        {rejected.length ? (
          <Callout tone="danger">
            Couldn&apos;t add {rejected.join(", ")}.
          </Callout>
        ) : null}
        {items.length ? (
          <ul className="flex flex-col gap-2" aria-live="polite">
            {items.map((x) => (
              <li
                key={x.id}
                className="flex items-center gap-3 rounded-[12px] border border-line px-3 py-2"
              >
                <FileTypeIcon name={x.file.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">
                    {x.file.name}
                  </div>
                  {x.error ? (
                    <div className="text-xs text-danger">{x.error}</div>
                  ) : (
                    <ProgressBar
                      value={x.progress}
                      tone={x.done ? "success" : "brand"}
                      label={`Uploading ${x.file.name}`}
                      className="mt-1.5 h-1.5"
                    />
                  )}
                </div>
                <span className="text-xs text-ink-4 tabular-nums">
                  {x.done ? "Done" : formatFileSize(x.file.size)}
                </span>
                {x.error ? (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => void start(x)}
                  >
                    Retry
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Modal>
  );
}

export type Photo = { id: string; src: string; alt?: string };

/**
 * Photo gallery editor: add images, remove, make cover (first), move left/right (the
 * keyboard alternative to dragging). Object URLs are revoked on remove. Used by S10 S21 S29.
 */
export function PhotoUploader({
  photos,
  onChange,
  max = 12,
  label = "Photos",
}: {
  photos: Photo[];
  onChange: (p: Photo[]) => void;
  max?: number;
  label?: string;
}) {
  const created = useRef(new Set<string>());
  useEffect(() => {
    const urls = created.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  const add = (files: File[]) => {
    const room = max - photos.length;
    const next = files.slice(0, room).map((f, k) => {
      const src = URL.createObjectURL(f);
      created.current.add(src);
      return { id: `${Date.now()}-${k}`, src, alt: f.name };
    });
    if (files.length > room)
      notify.info(
        `Only ${max} photos fit. ${files.length - room} were not added.`,
      );
    onChange([...photos, ...next]);
  };
  const move = (i: number, d: number) => {
    const p = [...photos];
    const [x] = p.splice(i, 1);
    p.splice(i + d, 0, x!);
    onChange(p);
  };
  const remove = (ph: Photo) => {
    if (created.current.has(ph.src)) {
      URL.revokeObjectURL(ph.src);
      created.current.delete(ph.src);
    }
    onChange(photos.filter((x) => x.id !== ph.id));
  };
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-medium">
        {label}{" "}
        <span className="font-normal text-ink-4">
          ({photos.length} of {max}; the first is the cover)
        </span>
      </legend>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((ph, i) => (
          <li
            key={ph.id}
            className="group relative overflow-hidden rounded-[12px] border border-line"
          >
            <StockImage
              src={ph.src}
              alt={ph.alt ?? `Photo ${i + 1}`}
              ratio="4/3"
              sizes="200px"
            />
            {i === 0 ? (
              <Chip tone="brand" className="absolute top-2 left-2">
                <StarIcon className="size-3" /> Cover
              </Chip>
            ) : null}
            <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-gradient-to-t from-ink/60 p-1.5">
              <div className="flex gap-1">
                <Button
                  size="icon-xs"
                  variant="secondary"
                  aria-label={`Move photo ${i + 1} left`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowLeftIcon />
                </Button>
                <Button
                  size="icon-xs"
                  variant="secondary"
                  aria-label={`Move photo ${i + 1} right`}
                  disabled={i === photos.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowRightIcon />
                </Button>
                {i > 0 ? (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => move(i, -i)}
                  >
                    Make cover
                  </Button>
                ) : null}
              </div>
              <Button
                size="icon-xs"
                variant="secondary"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => remove(ph)}
              >
                <Trash2Icon />
              </Button>
            </div>
          </li>
        ))}
        {photos.length < max ? (
          <li className="col-span-2 sm:col-span-1">
            <UploadDropzone
              compact
              onFiles={add}
              accept="image/*"
              title="Add photos"
              hint="JPG or PNG, up to 10 MB"
            />
          </li>
        ) : null}
      </ul>
      {photos.length === 0 ? (
        <p className="flex items-center gap-2 text-xs text-ink-4">
          <ImagePlusIcon className="size-3.5" aria-hidden /> Listings with 3+
          photos get more interest.
        </p>
      ) : null}
    </fieldset>
  );
}


/**
 * Downloads a stored document. shortcut: the demo store keeps no file bytes, so this saves a
 * stand-in with the real name and metadata; swap for the file URL when storage is wired.
 */
export function downloadDocument(doc: {
  name: string;
  version?: number;
  uploadedAt?: string;
  id?: string;
}) {
  if (IS_API && doc.id) {
    void http.get<{ url: string }>(`/documents/${doc.id}/download`).then(
      ({ data }) => Object.assign(document.createElement("a"), { href: data.url, download: doc.name, rel: "noopener" }).click(),
      (e) => notify.error("Couldn't download the file.", { description: errorText(e) }),
    );
    return;
  }
  const body = `${doc.name}\nVersion ${doc.version ?? 1}${doc.uploadedAt ? `\nUploaded ${doc.uploadedAt}` : ""}\n`;
  const url = URL.createObjectURL(new Blob([body], { type: "text/plain" }));
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: doc.name,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
