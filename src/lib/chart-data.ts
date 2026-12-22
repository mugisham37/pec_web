export type WaterfallInput = { label: string; value: number; total?: boolean };
export type WaterfallBar = {
  label: string;
  base: number;
  value: number;
  kind: "up" | "down" | "total";
};

/**
 * Turn "Opening 10M, +Income 6M, −Rent 2M, Closing (total)" into floating bars:
 * `base` is the invisible offset, `value` the visible height (always ≥ 0).
 */
export function waterfallBars(steps: WaterfallInput[]): WaterfallBar[] {
  let running = 0;
  return steps.map((s) => {
    if (s.total) {
      running = s.value === 0 ? running : s.value;
      return {
        label: s.label,
        base: Math.min(0, running),
        value: Math.abs(running),
        kind: "total",
      };
    }
    const start = running;
    running += s.value;
    return {
      label: s.label,
      base: Math.min(start, running),
      value: Math.abs(s.value),
      kind: s.value >= 0 ? "up" : "down",
    };
  });
}
