/** Shared colour vocabulary so status, department and chart colours stay identical everywhere. */
export type StatusTone =
  "success" | "warning" | "danger" | "info" | "neutral" | "brand";
export type Department =
  "real-estate" | "events" | "ecommerce" | "finance" | "admin" | "tax";

export const toneText: Record<StatusTone, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
  neutral: "text-neutral",
  brand: "text-brand-ink",
};

export const toneBg: Record<StatusTone, string> = {
  success: "bg-success",
  warning: "bg-warning-fill",
  danger: "bg-danger",
  info: "bg-info",
  neutral: "bg-ink-5",
  brand: "bg-brand",
};

export const toneTint: Record<StatusTone, string> = {
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  info: "bg-info-tint text-info",
  neutral: "bg-neutral-tint text-neutral",
  brand: "bg-brand-tint text-brand-ink",
};

export const departments: Record<
  Department,
  { label: string; color: string; tint: string }
> = {
  "real-estate": {
    label: "Real Estate",
    color: "var(--dept-real-estate)",
    tint: "var(--dept-real-estate-tint)",
  },
  events: {
    label: "Events & Ticketing",
    color: "var(--dept-events)",
    tint: "var(--dept-events-tint)",
  },
  ecommerce: {
    label: "E-commerce",
    color: "var(--dept-ecommerce)",
    tint: "var(--dept-ecommerce-tint)",
  },
  finance: {
    label: "Finance",
    color: "var(--dept-finance)",
    tint: "var(--dept-finance-tint)",
  },
  admin: {
    label: "Admin",
    color: "var(--dept-admin)",
    tint: "var(--dept-admin-tint)",
  },
  tax: { label: "Tax", color: "var(--dept-tax)", tint: "var(--dept-tax-tint)" },
};

/** Raw colours for charts (SVG fills need values, not classes). Orange leads, complements follow. */
export const chartColor = {
  brand: "var(--viz-1)",
  navy: "var(--viz-2)",
  blue: "var(--viz-3)",
  teal: "var(--viz-4)",
  sand: "var(--viz-5)",
  brandLight: "var(--brand-light)",
  muted: "var(--viz-muted)",
  success: "var(--success)",
  warning: "var(--warning-fill)",
  danger: "var(--danger)",
  info: "var(--info)",
  neutral: "var(--line-strong)",
  grid: "var(--divider)",
  axis: "var(--ink-5)",
} as const;

/** Default series order for multi-series charts. */
export const seriesPalette = [chartColor.brand, chartColor.navy, chartColor.blue, chartColor.teal, chartColor.sand] as const;
