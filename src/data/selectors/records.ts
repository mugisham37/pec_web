import type { Document, Notification, User } from "../../domain/index.ts";
import { grantFor } from "../../domain/permissions.ts";
import { addDays, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { contractState } from "./compliance.ts";

/* ------------------------------------------------------------------ documents (S52) */

export type DocFolder = Document["folder"];
export const FOLDER_LABEL: Record<DocFolder, string> = {
  property: "Real estate",
  events: "Events",
  contracts: "Contracts",
  receipts: "Receipts",
  invoices: "Invoices",
  tax: "Tax (RRA)",
  hr: "HR",
  company: "Company",
};
export const FOLDERS = Object.keys(FOLDER_LABEL) as DocFolder[];
export const SMART = ["recent", "missing", "expiring"] as const;
export type SmartFolder = (typeof SMART)[number];
export const SMART_LABEL: Record<SmartFolder, string> = {
  recent: "Recently added",
  missing: "Missing documents",
  expiring: "Expiring soon",
};

/** Rwanda keeps tax and accounting records 10 years. */
export const RETAIN_YEARS = 10;
const RETAINED: DocFolder[] = ["tax", "receipts", "invoices"];
export const MAX_UPLOAD_BYTES = 20 * 1024 ** 2;
export const ALLOWED_MIME: Record<string, Document["mime"]> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
export const mimeFor = (name: string) =>
  ALLOWED_MIME[name.split(".").pop()?.toLowerCase() ?? ""];

/** Last day the file must be kept, or undefined when it can go any time. */
export function retainUntil(
  d: Pick<Document, "folder" | "uploadedAt">,
): string | undefined {
  if (!RETAINED.includes(d.folder)) return undefined;
  const y = Number(d.uploadedAt.slice(0, 4)) + RETAIN_YEARS;
  return `${y}${d.uploadedAt.slice(4, 10)}`;
}

/** Why a file can't be deleted, or undefined. */
export function deleteBlock(
  d: Pick<Document, "folder" | "uploadedAt" | "locked">,
  asOf = today(),
): string | undefined {
  const until = retainUntil(d);
  if (until && until > asOf)
    return `Kept until ${until.slice(0, 4)} — tax and accounting records are kept ${RETAIN_YEARS} years.`;
  if (d.locked)
    return "Signed copies are locked. Upload a new version instead.";
  return undefined;
}

const FOLDER_DEPT: Partial<Record<DocFolder, string>> = {
  property: "real-estate",
  events: "events",
  tax: "finance",
  invoices: "finance",
  hr: "admin",
  company: "admin",
};
/** Department that owns a file: from its linked contract/requisition, else its folder. */
export function docDepartment(
  db: Pick<DB, "contracts" | "requisitions">,
  d: Document,
): string | undefined {
  if (d.link?.type === "contract")
    return db.contracts.find((c) => c.id === d.link!.id)?.departmentId;
  if (d.link?.type === "requisition")
    return db.requisitions.find((r) => r.id === d.link!.id)?.departmentId;
  return FOLDER_DEPT[d.folder];
}

/** Files the user may see: full/edit/view grants see all but confidential ones (CEO, finance, admin); department grants their department plus own uploads; own grants their uploads. */
export function visibleDocuments(
  db: Pick<DB, "documents" | "contracts" | "requisitions">,
  user: Pick<User, "id" | "role" | "department">,
): Document[] {
  const level = grantFor(user, "documents").level;
  if (level === "none") return [];
  const seesConfidential =
    user.role === "ceo" ||
    user.role === "finance-manager" ||
    user.role === "system-admin";
  return db.documents.filter((d) => {
    if (d.confidential && !seesConfidential && d.uploaderId !== user.id)
      return false;
    if (level === "own") return d.uploaderId === user.id;
    if (level === "department")
      return (
        d.uploaderId === user.id || docDepartment(db, d) === user.department
      );
    return true;
  });
}

const DEFAULT_TAGS: Partial<Record<DocFolder, string>> = {
  receipts: "receipt",
  tax: "acknowledgement",
  contracts: "contract",
  invoices: "EBM",
  hr: "HR",
};
export function docTags(d: Document): string[] {
  if (d.tags) return d.tags;
  const t = DEFAULT_TAGS[d.folder];
  return [...(t ? [t] : []), ...(d.locked && d.folder !== "tax" ? ["signed"] : [])];
}

/** Files linked to contracts that end in the next 90 days. */
export function isExpiring(
  db: Pick<DB, "contracts">,
  d: Document,
  asOf = today(),
): boolean {
  if (d.link?.type !== "contract") return false;
  const c = db.contracts.find((x) => x.id === d.link!.id);
  return !!c && contractState(c, asOf) === "expiring";
}
export const isRecent = (d: Document, asOf = today()) =>
  d.uploadedAt.slice(0, 10) >= addDays(asOf, -30);

export type MissingDoc = {
  key: string;
  label: string;
  detail: string;
  folder: DocFolder;
  link: { type: string; id: string };
  href: string;
};
/** Records that should have a file and don't: receipts for paid requisitions, acknowledgements for filed returns, signed copies of active contracts. */
export function missingDocuments(
  db: Pick<
    DB,
    "documents" | "requisitions" | "taxReturns" | "contracts" | "receipts"
  >,
): MissingDoc[] {
  const linked = new Set(
    db.documents.map((d) => (d.link ? `${d.link.type}:${d.link.id}` : "")),
  );
  const out: MissingDoc[] = [];
  for (const r of db.requisitions)
    if (
      r.status === "paid" &&
      !db.receipts.some((x) => x.requisitionId === r.id)
    )
      out.push({
        key: `req-${r.id}`,
        label: `Receipts for ${r.ref}`,
        detail: r.title,
        folder: "receipts",
        link: { type: "requisition", id: r.id },
        href: `/requisitions/${r.ref}`,
      });
  for (const t of db.taxReturns)
    if (t.status !== "draft" && !linked.has(`tax-return:${t.id}`))
      out.push({
        key: `tax-${t.id}`,
        label: `RRA acknowledgement · ${t.type.toUpperCase()} ${t.period}`,
        detail: t.acknowledgement ?? "Filed return",
        folder: "tax",
        link: { type: "tax-return", id: t.id },
        href: "/taxes",
      });
  for (const c of db.contracts)
    if (c.status === "active" && !linked.has(`contract:${c.id}`))
      out.push({
        key: `ctr-${c.id}`,
        label: `Signed copy · ${c.ref}`,
        detail: c.title,
        folder: "contracts",
        link: { type: "contract", id: c.id },
        href: `/contracts/${c.ref}`,
      });
  return out;
}

/** Name that doesn't clash with existing ones: "Lease.pdf" → "Lease (2).pdf". */
export function uniqueName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  const dot = name.lastIndexOf(".");
  const [stem, ext] =
    dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  for (let i = 2; ; i++)
    if (!taken.includes(`${stem} (${i})${ext}`)) return `${stem} (${i})${ext}`;
}

/* ------------------------------------------------------------------ notifications (S53) */

export const NOTIF_CATEGORIES = [
  "approvals",
  "money",
  "alerts",
  "mentions",
  "system",
] as const;
export type NotifCategory = (typeof NOTIF_CATEGORIES)[number];
export const CATEGORY_OF: Record<Notification["type"], NotifCategory> = {
  approval: "approvals",
  payment: "money",
  overdue: "alerts",
  deadline: "alerts",
  stock: "alerts",
  reminder: "alerts",
  mention: "mentions",
  system: "system",
};
export const NOTIF_TABS = ["unread", "all", "mentions", "done"] as const;
export type NotifTab = (typeof NOTIF_TABS)[number];

const live = (n: Notification, nowIso: string) =>
  !n.doneAt && !(n.snoozedUntil && n.snoozedUntil > nowIso);

/** Inbox view: tab and type filters, muted categories hidden, counts for tabs and type tiles. */
export function notificationView(
  list: Notification[],
  opts: {
    tab: NotifTab;
    type: NotifCategory | "all";
    muted?: readonly NotifCategory[];
    nowIso: string;
  },
) {
  const muted = new Set(opts.muted ?? []);
  const inbox = list.filter(
    (n) => live(n, opts.nowIso) && !muted.has(CATEGORY_OF[n.type]),
  );
  const byTab: Record<NotifTab, Notification[]> = {
    unread: inbox.filter((n) => !n.readAt),
    all: inbox,
    mentions: inbox.filter((n) => n.type === "mention"),
    done: list.filter((n) => n.doneAt),
  };
  const base = byTab[opts.tab];
  const typeCounts = Object.fromEntries(
    NOTIF_CATEGORIES.map((c) => [
      c,
      base.filter((n) => CATEGORY_OF[n.type] === c).length,
    ]),
  ) as Record<NotifCategory, number>;
  const items =
    opts.type === "all"
      ? base
      : base.filter((n) => CATEGORY_OF[n.type] === opts.type);
  return {
    items,
    tabCounts: {
      unread: byTab.unread.length,
      all: byTab.all.length,
      mentions: byTab.mentions.length,
      done: byTab.done.length,
    },
    typeCounts,
    snoozed: list.filter(
      (n) => !n.doneAt && n.snoozedUntil && n.snoozedUntil > opts.nowIso,
    ),
    mutedHidden: list.filter((n) => !n.doneAt && muted.has(CATEGORY_OF[n.type]))
      .length,
  };
}

/** "today" / "yesterday" / "older" group for a timestamp, by Kigali calendar day. */
export function dayGroup(
  iso: string,
  asOf = today(),
): "today" | "yesterday" | "older" {
  const d = iso.slice(0, 10);
  return d >= asOf ? "today" : d === addDays(asOf, -1) ? "yesterday" : "older";
}

/** Snooze presets from now: in 1 hour, tomorrow 08:00, next Monday 08:00 (Kigali, UTC+2). */
export function snoozeUntil(
  preset: "hour" | "tomorrow" | "monday",
  nowDate: Date,
): string {
  if (preset === "hour")
    return new Date(nowDate.getTime() + 3_600_000).toISOString();
  const kigali = new Date(nowDate.getTime() + 2 * 3_600_000)
    .toISOString()
    .slice(0, 10);
  const dow = new Date(`${kigali}T12:00:00Z`).getUTCDay();
  const days = preset === "tomorrow" ? 1 : (8 - dow) % 7 || 7;
  return `${addDays(kigali, days)}T06:00:00.000Z`;
}
