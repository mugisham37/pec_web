import { addDays, kigaliDate, today } from "../clock.ts";
import { getDb } from "../db.ts";
import {
  companyAlerts,
  companyKpis,
  companySeries,
  requisitionGroups,
  taxDeadlines,
  unitResults,
  type Span,
} from "../selectors/company.ts";
import { eventSummary } from "../selectors/events.ts";
import {
  homeKpis,
  myTasks,
  requisitionProgress,
  type HomeRange,
} from "../selectors/home.ts";
import {
  approvalsFor,
  openApprovals,
  requisitionTotal,
} from "../selectors/operations.ts";
import { actor, authorize, request } from "./client.ts";

/** My work (S06): KPIs for the signed-in person's role and department. */
export const getMyKpis = (range: HomeRange) =>
  request(() => homeKpis(getDb(), actor(), range));
export const listMyTasks = () => request(() => myTasks(getDb(), actor()));

/** Events starting in the next `days` days (from today), with sales so far. */
export const listUpcomingEvents = (days = 7) =>
  request(() => {
    authorize("events", "view");
    const db = getDb();
    const t = today();
    return db.events
      .filter(
        (e) =>
          e.status !== "cancelled" &&
          kigaliDate(e.startsAt) >= t &&
          kigaliDate(e.startsAt) <= addDays(t, days - 1),
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((e) => ({ event: e, summary: eventSummary(db, e.id) }));
  });

/** The signed-in person's requisitions, newest first, with total and progress dots. */
export const listMyRequests = () =>
  request(() => {
    const me = actor();
    const db = getDb();
    return db.requisitions
      .filter((r) => r.requesterId === me.id && r.status !== "cancelled")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({
        requisition: r,
        total: requisitionTotal(r),
        progress: requisitionProgress(db, r),
      }));
  });

export type ActivityRow = {
  id: string;
  at: string;
  text: string;
  href?: string;
  unread: boolean;
  kind: "notification" | "audit";
  actorId?: string;
};
/** My notifications plus changes to my own records (by me or others), newest first. */
export const listMyActivity = (limit = 6) =>
  request(() => {
    const me = actor();
    const db = getDb();
    const mine = new Set(
      db.requisitions.filter((r) => r.requesterId === me.id).map((r) => r.id),
    );
    const rows: ActivityRow[] = [
      ...db.notifications
        .filter((n) => n.userId === me.id)
        .map((n): ActivityRow => ({
          id: n.id,
          at: n.createdAt,
          text: n.title,
          href: n.href,
          unread: !n.readAt,
          kind: "notification",
        })),
      ...db.auditEvents
        .filter((e) => e.actorId === me.id || mine.has(e.entity.id))
        .map((e): ActivityRow => {
          const who =
            e.actorId === me.id
              ? "You"
              : (db.users.find((u) => u.id === e.actorId)?.name.split(" ")[0] ??
                "Someone");
          const verb = e.summary.charAt(0).toLowerCase() + e.summary.slice(1);
          return {
            id: e.id,
            at: e.at,
            text: `${who} ${verb}`,
            href:
              e.entity.type === "requisition"
                ? `/requisitions/${e.entityRef}`
                : undefined,
            unread: false,
            kind: "audit",
            actorId: e.actorId,
          };
        }),
    ];
    return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  });

/** S07 overview: KPIs, units, requisitions, taxes and alerts for a period (and the one before it). */
export const getCompanyOverview = (cur: Span, prev: Span) =>
  request(() => {
    authorize("reports", "view");
    const db = getDb();
    return {
      kpis: companyKpis(db, cur, prev),
      units: unitResults(db, cur, prev),
      requisitions: requisitionGroups(db, cur),
      taxes: taxDeadlines(db),
      alerts: companyAlerts(db),
    };
  });
export const getCompanySeries = (anchor: string, months: number) =>
  request(
    () => (
      authorize("reports", "view"),
      companySeries(getDb(), anchor, months)
    ),
  );

/**
 * The decision queue: what's on my desk first, then everything else still open (read-only,
 * "Waiting for Finance"), so the CEO sees the whole pipeline.
 */
export const listDecisionQueue = () =>
  request(() => {
    const me = authorize("approvals", "view");
    const db = getDb();
    const mineIds = new Set(approvalsFor(db, me).map((a) => a.id));
    const open = openApprovals(db).sort(
      (a, b) =>
        Number(mineIds.has(b.id)) - Number(mineIds.has(a.id)) ||
        a.dueAt.localeCompare(b.dueAt),
    );
    return { approvals: open, mine: mineIds.size };
  });
