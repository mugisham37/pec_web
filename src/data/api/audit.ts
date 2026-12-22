/**
 * S56 audit log API. Read-only by design: there is no update or delete here, and every list is
 * cut to the caller's scope with `visibleAuditEvents()` before anything is counted.
 */
import {
  auditScope,
  verifyChain,
  visibleAuditEvents,
} from "../../domain/audit.ts";
import { ROLE_LABELS } from "../../domain/people.ts";
import { check } from "../../domain/permissions.ts";
import { getDb } from "../db.ts";
import {
  AUDIT_ACTION_LABEL,
  AUDIT_GROUP_LABEL,
  auditGroup,
  maskIp,
} from "../selectors/audit.ts";
import { toCsv } from "../../lib/csv.ts";
import { ApiError, audit, authorize, notFound, request } from "./client.ts";

/** Above this many rows the export is emailed instead of downloaded. */
export const AUDIT_EXPORT_MAX = 5_000;

/** Events the signed-in user may see, plus who/what to label them with. */
export const listAuditEvents = () =>
  request(() => {
    const user = authorize("audit-log", "view");
    const db = getDb();
    const scope = auditScope(user);
    return {
      events: visibleAuditEvents(db.auditEvents, user),
      scope,
      /** Admins, auditors and the CEO see full IP addresses. */
      fullIp: scope === "all",
      canExport: check(user, "audit-log", "export").ok || scope !== "own",
      retentionYears: 10,
      me: user.id,
    };
  });

/** One event (must be inside the caller's scope). */
export const getAuditEvent = (id: string) =>
  request(() => {
    const user = authorize("audit-log", "view");
    return (
      visibleAuditEvents(getDb().auditEvents, user).find((e) => e.id === id) ??
      notFound("Audit event")
    );
  });

/** Recomputes the whole hash chain. */
export const verifyAuditChain = () =>
  request(() => {
    authorize("audit-log", "view");
    return verifyChain(getDb().auditEvents);
  });

/**
 * CSV of the given events (already filtered by the page). Each id must be visible to the caller.
 * The export itself is audited (medium risk). Over AUDIT_EXPORT_MAX rows → emailed.
 */
export const exportAuditCsv = (ids: string[], label: string) =>
  request(() => {
    const user = authorize("audit-log", "view");
    const db = getDb();
    const scope = auditScope(user);
    if (scope === "own")
      throw new ApiError("You can only view your own activity.", "forbidden");
    const visible = new Map(
      visibleAuditEvents(db.auditEvents, user).map((e) => [e.id, e]),
    );
    const rows = ids
      .map((id) => visible.get(id))
      .filter((e) => e !== undefined);
    const name = (id: string) =>
      id === "system"
        ? "system"
        : (db.users.find((u) => u.id === id)?.name ?? id);
    audit({
      action: "export",
      entity: { type: "audit-log", id: "audit-log" },
      entityRef: "Audit log",
      summary: `Exported ${rows.length} audit events (${label})`,
      module: "audit-log",
      risk: "medium",
    });
    if (rows.length > AUDIT_EXPORT_MAX)
      return { emailed: true as const, count: rows.length, to: user.email };
    const csv = toCsv(rows, [
      { header: "Seq", value: (e) => e.seq ?? "" },
      { header: "When", value: (e) => e.at },
      { header: "Person", value: (e) => name(e.actorId) },
      {
        header: "Role",
        value: (e) => {
          const u = db.users.find((x) => x.id === e.actorId);
          return u ? ROLE_LABELS[u.role] : "";
        },
      },
      { header: "Action", value: (e) => AUDIT_ACTION_LABEL[e.action] },
      { header: "Record", value: (e) => e.entityRef },
      { header: "Summary", value: (e) => e.summary },
      { header: "Module", value: (e) => AUDIT_GROUP_LABEL[auditGroup(e)] },
      { header: "Risk", value: (e) => e.risk ?? "low" },
      { header: "IP", value: (e) => (scope === "all" ? e.ip : maskIp(e.ip)) },
      { header: "Hash", value: (e) => e.hash ?? "" },
    ]);
    return { emailed: false as const, count: rows.length, csv };
  });
