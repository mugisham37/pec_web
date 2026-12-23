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
  filterAuditEvents,
  maskIp,
  type AuditFilter,
} from "../selectors/audit.ts";
import type { AuditEvent } from "../../domain/people.ts";
import type { PageParams } from "../http/client.ts";
import { pageOf } from "./paging.ts";
import { toCsv } from "../../lib/csv.ts";
import { ApiError, audit, authorize, notFound, request } from "./client.ts";
import { AUDIT_EXPORT_MAX } from "../rules/audit.ts";
export { AUDIT_EXPORT_MAX };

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

export type AuditRow = AuditEvent & { who: string; role?: string };
export type AuditListParams = PageParams & Omit<AuditFilter, "q"> & { q?: string };
const nameIn = (id: string) =>
  id === "system" ? "system" : (getDb().users.find((u) => u.id === id)?.name ?? "Former user");
const roleIn = (id: string) => {
  const u = getDb().users.find((x) => x.id === id);
  return u ? ROLE_LABELS[u.role] : id === "system" ? "Automated job" : undefined;
};
const labelled = (e: AuditEvent): AuditRow => ({ ...e, who: nameIn(e.actorId), role: roleIn(e.actorId) });

/** One filtered page, plus what the header and filter menus need. */
export const listAuditPage = async (p: AuditListParams) => {
  const data = await listAuditEvents();
  const hit = filterAuditEvents(data.events, { ...p, q: p.q ?? "" }, nameIn).map(labelled);
  return {
    ...pageOf(hit, p, { at: (e) => e.at, action: (e) => e.action, entityRef: (e) => e.entityRef, risk: (e) => e.risk ?? "low" }),
    scope: data.scope,
    fullIp: data.fullIp,
    canExport: data.canExport,
    retentionYears: data.retentionYears,
    actors: [...new Set(data.events.map((e) => e.actorId))].map((id) => ({ value: id, label: nameIn(id) })),
    groups: [...new Set(data.events.map(auditGroup))],
    actions: [...new Set(data.events.map((e) => e.action))],
  };
};

/** Timeline of one record; empty when this role may not read the log. */
export const getEntityActivity = (entityId: string) =>
  request(() =>
    getDb()
      .auditEvents.filter((e) => e.entity.id === entityId && e.action !== "view")
      .map(labelled)
      .sort((a, b) => b.at.localeCompare(a.at)),
  );

/** One event (must be inside the caller's scope). */
export const getAuditEvent = (id: string) =>
  request(() => {
    const user = authorize("audit-log", "view");
    return (
      labelled(
        visibleAuditEvents(getDb().auditEvents, user).find((e) => e.id === id) ??
          notFound("Audit event"),
      )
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
export const exportAuditCsv = (what: string[] | AuditFilter, label: string) =>
  request(() => {
    const user = authorize("audit-log", "view");
    const db = getDb();
    const scope = auditScope(user);
    if (scope === "own")
      throw new ApiError("You can only view your own activity.", "forbidden");
    const visible = new Map(
      visibleAuditEvents(db.auditEvents, user).map((e) => [e.id, e]),
    );
    const ids = Array.isArray(what) ? what : filterAuditEvents([...visible.values()], what, nameIn).map((e) => e.id);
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
