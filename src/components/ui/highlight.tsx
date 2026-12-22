import { highlightParts } from "@/lib/highlight";
import { cn } from "@/lib/utils";

/** Bolds the words of `query` inside `text`. Plain React text nodes: safe for any input. */
export function Highlight({
  text,
  query,
  className,
}: {
  text: string;
  query: string;
  className?: string;
}) {
  return (
    <span className={className}>
      {highlightParts(text, query).map((p, i) =>
        p.match ? (
          <mark
            key={i}
            className={cn("bg-transparent font-semibold text-ink")}
          >
            {p.text}
          </mark>
        ) : (
          p.text
        ),
      )}
    </span>
  );
}
