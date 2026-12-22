"use client";

import { UploadCloudIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type UploadDropzoneProps = {
  onFiles: (files: File[]) => void;
  /** e.g. "application/pdf,image/*" */
  accept?: string;
  multiple?: boolean;
  /** Bytes. Larger files are rejected with `onReject`. */
  maxSize?: number;
  onReject?: (file: File, reason: string) => void;
  title?: string;
  hint?: string;
  compact?: boolean;
  className?: string;
};

/** Dashed drop area + click to browse. Validates type and size before handing files over. */
export function UploadDropzone({
  onFiles,
  accept,
  multiple = true,
  maxSize = 10 * 1024 * 1024,
  onReject,
  title = "Drag files here or browse",
  hint = "PDF, JPG or PNG, up to 10 MB each",
  compact,
  className,
}: UploadDropzoneProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const accepts = (f: File) => {
    if (!accept) return true;
    return accept.split(",").some((a) => {
      const t = a.trim();
      return t.endsWith("/*")
        ? f.type.startsWith(t.slice(0, -1))
        : t.startsWith(".")
          ? f.name.toLowerCase().endsWith(t)
          : f.type === t;
    });
  };

  const handle = (list: FileList | null) => {
    const ok: File[] = [];
    for (const f of Array.from(list ?? [])) {
      if (!accepts(f)) onReject?.(f, "File type not allowed");
      else if (f.size > maxSize) onReject?.(f, "File is too large");
      else ok.push(f);
    }
    if (ok.length) onFiles(multiple ? ok : ok.slice(0, 1));
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        handle(e.dataTransfer.files);
      }}
      className={cn(
        "flex self-start flex-col items-center justify-center gap-1 rounded-[12px] border-[1.5px] border-dashed text-center transition-colors",
        over
          ? "border-brand bg-brand-tint"
          : "border-line-strong bg-subtle hover:border-brand-light",
        compact ? "px-4 py-4" : "px-6 py-8",
        className,
      )}
    >
      <UploadCloudIcon className="size-6 text-brand-ink" aria-hidden />
      <label htmlFor={id} className="cursor-pointer text-sm text-ink-2">
        {title.replace("browse", "")}
        <span className="font-medium text-brand-ink underline-offset-2 hover:underline">
          browse
        </span>
      </label>
      <p className="text-xs text-ink-5">{hint}</p>
      <input
        ref={input}
        id={id}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
