/** Types of `data/api/audit`: the shape `data/remote/audit` implements. Types only, no runtime code. */
import { type AuditFilter } from "../selectors/audit.ts";
import type { AuditEvent } from "../../domain/people.ts";
import type { PageParams } from "../http/client.ts";
import { AUDIT_EXPORT_MAX } from "../rules/audit.ts";
export { AUDIT_EXPORT_MAX };
/** Events the signed-in user may see, plus who/what to label them with. */
export declare const listAuditEvents: () => Promise<{
    events: {
        id: string;
        createdAt: string;
        actorId: string;
        action: "export" | "file" | "view" | "create" | "delete" | "approve" | "update" | "reject" | "login" | "sign-in-failed" | "permission-change" | "import" | "pay" | "transfer" | "post";
        entity: {
            type: string;
            id: string;
        };
        entityRef: string;
        summary: string;
        at: string;
        ip: string;
        createdBy?: string | undefined;
        diff?: Record<string, [unknown, unknown]> | undefined;
        module?: string | undefined;
        risk?: "low" | "medium" | "high" | undefined;
        device?: string | undefined;
        city?: string | undefined;
        sessionId?: string | undefined;
        before?: Record<string, unknown> | undefined;
        after?: Record<string, unknown> | undefined;
        reason?: string | undefined;
        affects?: string[] | undefined;
        onBehalfOf?: string | undefined;
        seq?: number | undefined;
        prevHash?: string | undefined;
        hash?: string | undefined;
    }[];
    scope: import("../../domain/audit.ts").AuditScope;
    /** Admins, auditors and the CEO see full IP addresses. */
    fullIp: boolean;
    canExport: boolean;
    retentionYears: number;
    me: string;
}>;
export type AuditRow = AuditEvent & {
    who: string;
    role?: string;
};
export type AuditListParams = PageParams & Omit<AuditFilter, "q"> & {
    q?: string;
};
/** One filtered page, plus what the header and filter menus need. */
export declare const listAuditPage: (p: AuditListParams) => Promise<{
    scope: import("../../domain/audit.ts").AuditScope;
    fullIp: boolean;
    canExport: boolean;
    retentionYears: number;
    actors: {
        value: string;
        label: string;
    }[];
    groups: import("../selectors/audit.ts").AuditGroup[];
    actions: ("export" | "file" | "view" | "create" | "delete" | "approve" | "update" | "reject" | "login" | "sign-in-failed" | "permission-change" | "import" | "pay" | "transfer" | "post")[];
    items: AuditRow[];
    nextCursor: string | null;
    total?: number;
}>;
/** Timeline of one record; empty when this role may not read the log. */
export declare const getEntityActivity: (entityId: string) => Promise<AuditRow[]>;
/** One event (must be inside the caller's scope). */
export declare const getAuditEvent: (id: string) => Promise<AuditRow>;
/** Recomputes the whole hash chain. */
export declare const verifyAuditChain: () => Promise<import("../../domain/audit.ts").ChainResult>;
/**
 * CSV of the given events (already filtered by the page). Each id must be visible to the caller.
 * The export itself is audited (medium risk). Over AUDIT_EXPORT_MAX rows → emailed.
 */
export declare const exportAuditCsv: (what: string[] | AuditFilter, label: string) => Promise<{
    emailed: true;
    count: number;
    to: string;
    csv?: undefined;
} | {
    emailed: false;
    count: number;
    csv: string;
    to?: undefined;
}>;
