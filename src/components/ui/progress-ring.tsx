/** Small SVG progress ring (sell-through, occupancy, check-in rate). `value` is 0–1. */
export function ProgressRing({
  value,
  size = 44,
  tone = "var(--viz-1)",
}: {
  value: number;
  size?: number;
  tone?: string;
}) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden
      className="shrink-0 -rotate-90"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--sunken)"
        strokeWidth={5}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={tone}
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={`${Math.max(0, Math.min(1, value)) * c} ${c}`}
      />
    </svg>
  );
}
