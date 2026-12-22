"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { PixelMark } from "./identity";

const ratios = { "16/9": "aspect-video", "4/3": "aspect-[4/3]", "1/1": "aspect-square", "3/4": "aspect-[3/4]", fill: "h-full" } as const;

/**
 * Photo slot (property, event, product, receipt). Serves local files through next/image and
 * falls back to the PixelMark pattern on --sunken when the file is missing or fails, so a
 * missing image never breaks the layout. `blob:`/`data:` previews (uploads) skip optimisation.
 */
export function StockImage({
  src,
  alt,
  ratio = "16/9",
  sizes = "(max-width: 768px) 100vw, 400px",
  priority,
  fit = "cover",
  className,
}: {
  src?: string | null;
  alt: string;
  ratio?: keyof typeof ratios;
  sizes?: string;
  priority?: boolean;
  fit?: "cover" | "contain";
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const broken = !src || failed === src;
  return (
    <div className={cn("relative overflow-hidden bg-sunken", ratios[ratio], className)}>
      {broken ? (
        <div role="img" aria-label={alt} className="absolute inset-0 grid place-items-center">
          <PixelMark className="size-8 opacity-60" />
        </div>
      ) : (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized={src.startsWith("blob:") || src.startsWith("data:")}
          onError={() => setFailed(src)}
          className={fit === "cover" ? "object-cover" : "object-contain"}
        />
      )}
    </div>
  );
}
