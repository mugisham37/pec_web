"use client";

import { UndoIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/blocks/entity-header";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { MetaList } from "@/components/blocks/records";
import { NotFoundState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { importsApi, useDb, useQuery } from "@/data/api";
import { nowIso } from "@/data/clock";
import { canImport } from "@/domain/import";
import { IMPORT_TYPES } from "@/domain/import-rules";
import type { DB } from "@/data/schema";
import type { EntityLink } from "@/domain/index";
import { useSession } from "@/components/auth/session";
import { errorText } from "@/lib/feedback";
import { formatDate } from "@/lib/format";
import {
  IMPORT_DEST,
  JobStatusBadge,
  jobResult,
  undoOpen,
} from "./import-parts";

/** Name + link for a created record, when it still exists. */
function recordOf(
  db: DB,
  l: EntityLink,
): { label: string; href?: string } | undefined {
  switch (l.type) {
    case "tenant": {
      const t = db.tenants.find((x) => x.id === l.id);
      return t && { label: t.name, href: `/real-estate/tenants/${t.slug}` };
    }
    case "lease": {
      const x = db.leases.find((y) => y.id === l.id);
      return (
        x && { label: `Lease ${x.ref}`, href: `/real-estate/leases/${x.ref}` }
      );
    }
    case "property": {
      const p = db.properties.find((x) => x.id === l.id);
      return p && { label: p.name, href: `/real-estate/properties/${p.slug}` };
    }
    case "unit": {
      const u = db.units.find((x) => x.id === l.id);
      return u && { label: `Unit ${u.label}` };
    }
    case "product": {
      const p = db.products.find((x) => x.id === l.id);
      return (
        p && {
          label: `${p.name} · ${p.sku}`,
          href: `/ecommerce/products/${p.sku}`,
        }
      );
    }
    case "customer": {
      const c = db.customers.find((x) => x.id === l.id);
      return c && { label: c.name, href: `/ecommerce/customers/${c.slug}` };
    }
    case "supplier": {
      const s = db.suppliers.find((x) => x.id === l.id);
      return s && { label: s.name, href: `/ecommerce/suppliers/${s.slug}` };
    }
    case "account": {
      const a = db.accounts.find((x) => x.id === l.id);
      return (
        a && { label: a.name, href: `/finance/accounts?account=${a.slug}` }
      );
    }
    case "statement-line": {
      const s = db.statementLines.find((x) => x.id === l.id);
      return s && { label: `${s.date} · ${s.description}` };
    }
  }
}

/** S60-b `/settings/import/history/[jobId]`: what a job created, and undo within 24 h. */
export function ImportJobDetail({ jobId }: { jobId: string }) {
  const db = useDb();
  const { user } = useSession();
  const q = useQuery(() => importsApi.getImportJob(jobId), [jobId]);
  const preview = useQuery(() => importsApi.undoPreview(jobId), [jobId]);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(50);
  if (q.loading && !q.data) return <LinesSkeleton rows={6} />;
  const job = q.data;
  if (!job)
    return (
      <NotFoundState
        title="Import not found"
        description="It may have been removed. Imports are listed in Import data."
        homeHref="/settings/import"
      />
    );
  const def = IMPORT_TYPES[job.type];
  const now = nowIso();
  const open = undoOpen(job, now);
  const allowed = !!user && canImport(user, job.type);
  const by = db.users.find((u) => u.id === job.byId)?.name ?? "Someone";
  const items = job.created.map((l) => ({ link: l, rec: recordOf(db, l) }));
  const undo = async () => {
    setBusy(true);
    try {
      const r = await importsApi.undoImport(job.id);
      setAsk(false);
      toast.success(
        `Import of ${job.results.created.toLocaleString("en-GB")} ${def.many} undone`,
      );
      if (r.kept.length)
        toast.warning(
          `${r.kept.length} records weren't removed because they're in use`,
        );
    } catch (e) {
      toast.error("Couldn't undo the import.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const undoButton = (
    <Button
      variant="outline"
      disabled={!open || !allowed}
      onClick={() => setAsk(true)}
    >
      <UndoIcon aria-hidden /> Undo import
    </Button>
  );
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={job.fileName}
        description={`${def.label} · ${jobResult(job)}`}
        back={{ href: "/settings/import", label: "Import data" }}
        actions={
          job.status === "undone" ? null : open ? (
            undoButton
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>{undoButton}</span>
              </TooltipTrigger>
              <TooltipContent>
                Undo was available until {formatDate(job.undoUntil, "datetime")}
              </TooltipContent>
            </Tooltip>
          )
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section
          aria-labelledby="created"
          className="order-2 rounded-card border border-line bg-surface shadow-xs lg:order-1"
        >
          <h2
            id="created"
            className="border-b border-line px-4 py-3 text-sm font-semibold"
          >
            {job.status === "undone"
              ? "Records this import created"
              : "Created by this import"}{" "}
            <span className="font-normal text-ink-4 tabular-nums">
              ({job.created.length})
            </span>
          </h2>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-4">
              Nothing was created.
            </p>
          ) : null}
          <ul className="divide-y divide-divider">
            {items.slice(0, show).map(({ link, rec }) => (
              <li
                key={`${link.type}-${link.id}`}
                className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm"
              >
                {rec?.href ? (
                  <Link
                    href={rec.href}
                    className="truncate font-medium text-brand-ink underline-offset-2 hover:underline"
                  >
                    {rec.label}
                  </Link>
                ) : (
                  <span
                    className={
                      rec ? "truncate" : "truncate text-ink-4 line-through"
                    }
                  >
                    {rec?.label ?? "Removed"}
                  </span>
                )}
                <span className="shrink-0 text-xs text-ink-4 capitalize">
                  {link.type.replace("-", " ")}
                </span>
              </li>
            ))}
          </ul>
          {items.length > show ? (
            <Button
              variant="link"
              className="m-2 min-h-11"
              onClick={() => setShow((n) => n + 200)}
            >
              Show {Math.min(200, items.length - show)} more
            </Button>
          ) : null}
        </section>
        <aside className="order-1 flex flex-col gap-3 lg:order-2">
          <div className="rounded-card border border-line bg-surface p-4 shadow-xs">
            <MetaList
              items={[
                {
                  label: "Status",
                  value: <JobStatusBadge job={job} now={now} />,
                },
                { label: "Imported by", value: by },
                { label: "When", value: formatDate(job.at, "datetime") },
                {
                  label: "Rows in file",
                  value: job.rowCount.toLocaleString("en-GB"),
                },
                {
                  label: "Added",
                  value: job.results.created.toLocaleString("en-GB"),
                },
                {
                  label: "Skipped",
                  value: job.results.skipped.toLocaleString("en-GB"),
                },
                ...(job.undoneAt
                  ? [
                      {
                        label: "Undone",
                        value: formatDate(job.undoneAt, "datetime"),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
          {job.kept?.length ? (
            <Callout tone="warning">
              {job.kept.length} records were kept on undo because they were in
              use.
            </Callout>
          ) : null}
          {job.type === "opening-balances" ? (
            <Callout tone="info">
              Opening balances post against &quot;Opening balance equity&quot;.
              Undo puts the previous balances back.
            </Callout>
          ) : null}
          <Button asChild variant="ghost" className="self-start">
            <Link href={IMPORT_DEST[job.type].href}>
              {IMPORT_DEST[job.type].label}
            </Link>
          </Button>
        </aside>
      </div>
      <ConfirmDialog
        open={ask}
        onOpenChange={setAsk}
        title={`Undo import of ${job.results.created.toLocaleString("en-GB")} ${def.many}?`}
        description={
          preview.data?.kept
            ? `${preview.data.kept} records are in use since and will be kept.`
            : "Everything this import created is removed."
        }
        confirmLabel="Undo import"
        danger
        loading={busy}
        onConfirm={() => void undo()}
      />
    </div>
  );
}
