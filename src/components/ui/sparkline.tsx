import { cn } from "@/lib/utils";

/** Tiny SVG trend line for KPI cards. Pure SVG: no chart library cost per card. */
export function Sparkline({
  data,
  color = "var(--brand)",
  area = true,
  className,
}: {
  data: number[];
  color?: string;
  area?: boolean;
  className?: string;
}) {
  if (data.length < 2) return null;
  const w = 100;
  const h = 32;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map(
    (v, i) =>
      [
        (i / (data.length - 1)) * w,
        h - 2 - ((v - min) / span) * (h - 4),
      ] as const,
  );
  const line = pts
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden
      className={cn("h-8 w-24", className)}
    >
      {area ? (
        <path d={`${line} L${w},${h} L0,${h} Z`} fill={color} opacity={0.1} />
      ) : null}
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}
