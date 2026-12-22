"use client";

import {
  DownloadIcon,
  PaperclipIcon,
  PrinterIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import QRCode from "react-qr-code";
import { Button } from "@/components/ui/button";
import { FileTypeIcon } from "@/components/ui/identity";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Scannable code for tickets, receipts and RRA invoice verification. */
export function QrCode({
  value,
  size = 128,
  label,
  className,
}: {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <figure
      className={cn("inline-flex flex-col items-center gap-2", className)}
    >
      <div className="rounded-[12px] border border-line bg-white p-2">
        <QRCode
          value={value}
          size={size}
          fgColor="#26251E"
          aria-label={label ?? "QR code"}
        />
      </div>
      {label ? (
        <figcaption className="text-xs text-ink-4">{label}</figcaption>
      ) : null}
    </figure>
  );
}

/**
 * A4 "paper" preview: invoices, contracts, receipts, statements. Print-safe: on print only the
 * paper shows, at full width, without shadow.
 */
export function PaperDocument({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "mx-auto aspect-[1/1.414] w-full max-w-[794px] bg-white p-8 text-[13px] text-ink shadow-raised md:p-12",
        "print:aspect-auto print:max-w-none print:p-0 print:shadow-none",
        className,
      )}
    >
      {children}
    </article>
  );
}

/** Grey stage around a document or image, with zoom, print and download. */
export function DocumentViewer({
  children,
  src,
  fileName,
  onDownload,
  className,
}: {
  /** Rendered document (e.g. a PaperDocument). Ignored when `src` is given. */
  children?: ReactNode;
  /** Image or PDF URL. */
  src?: string;
  fileName?: string;
  onDownload?: () => void;
  className?: string;
}) {
  const [zoom, setZoom] = useState(1);
  const isPdf = src?.toLowerCase().endsWith(".pdf");
  return (
    <div
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-subtle",
        className,
      )}
    >
      <div className="flex items-center gap-1 border-b border-line bg-surface px-3 py-2 print:hidden">
        <span className="flex-1 truncate text-sm font-medium">{fileName}</span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
        >
          <ZoomOutIcon />
        </Button>
        <span className="w-12 text-center text-xs text-ink-4 tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(2, z + 0.25))}
        >
          <ZoomInIcon />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Print"
          onClick={() => window.print()}
        >
          <PrinterIcon />
        </Button>
        {onDownload ? (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Download"
            onClick={onDownload}
          >
            <DownloadIcon />
          </Button>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4 md:p-8">
        <div
          style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}
          className="transition-transform"
        >
          {src ? (
            isPdf ? (
              <iframe
                src={src}
                title={fileName ?? "Document"}
                className="mx-auto h-[80dvh] w-full max-w-[794px] bg-white"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- user uploads of unknown size
              <img
                src={src}
                alt={fileName ?? "Document"}
                className="mx-auto max-w-full bg-white shadow-raised"
              />
            )
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}

export type Attachment = {
  id: string;
  name: string;
  size: number;
  href?: string;
};

/** "Attachments (3)" list with type icons, size, and open links. */
export function AttachmentList({
  items,
  onRemove,
  className,
}: {
  items: Attachment[];
  onRemove?: (id: string) => void;
  className?: string;
}) {
  if (items.length === 0) {
    return (
      <p
        className={cn("flex items-center gap-2 text-sm text-ink-4", className)}
      >
        <PaperclipIcon className="size-4" /> No attachments
      </p>
    );
  }
  return (
    <ul className={cn("flex flex-col gap-2", className)}>
      {items.map((a) => (
        <li
          key={a.id}
          className="flex items-center gap-3 rounded-[12px] border border-line bg-surface px-3 py-2"
        >
          <FileTypeIcon name={a.name} />
          <div className="min-w-0 flex-1">
            {a.href ? (
              <a
                href={a.href}
                target="_blank"
                rel="noreferrer"
                className="block truncate text-sm font-medium hover:text-brand-ink hover:underline"
              >
                {a.name}
              </a>
            ) : (
              <span className="block truncate text-sm font-medium">
                {a.name}
              </span>
            )}
            <span className="text-xs text-ink-4">{formatFileSize(a.size)}</span>
          </div>
          {onRemove ? (
            <Button size="sm" variant="ghost" onClick={() => onRemove(a.id)}>
              Remove
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
