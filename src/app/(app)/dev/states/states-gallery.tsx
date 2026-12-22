"use client";

import { FileTextIcon, PlusIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorState,
  NoAccess,
  NoResultsState,
  NotFoundState,
  OfflineBanner,
  OfflineNote,
  ProcessingState,
  SuccessReceipt,
} from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Money } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { errorId } from "@/lib/mobile";

/** A tile that looks like a page area: crumb bar on top, content below. */
function Frame({ label, crumb, children }: { label: string; crumb: string; children: ReactNode }) {
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-xs">
        <div className="truncate border-b border-line px-4 py-2.5 font-mono text-xs text-ink-4">{crumb}</div>
        <div className="min-h-[340px]">{children}</div>
      </div>
      <figcaption className="text-center text-sm text-ink-4">{label}</figcaption>
    </figure>
  );
}

const queued = [
  { ref: "REQ-2026-0066", what: "Sound system rental", amount: 1850000, waiting: false },
  { ref: "REQ-2026-0067", what: "Event catering", amount: 420000, waiting: true },
  { ref: "REQ-2026-0065", what: "Stage materials", amount: 750000, waiting: false },
];

export function StatesGallery() {
  const [retrying, setRetrying] = useState(false);
  const [failures, setFailures] = useState(0);
  const [requested, setRequested] = useState(false);
  const id = errorId("/reports/expenses");
  const retry = () => {
    setRetrying(true);
    setTimeout(() => {
      setRetrying(false);
      setFailures((n) => n + 1);
    }, 900);
  };
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 p-4 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">System states</h1>
        <p className="mt-1 text-ink-3">Use these on every screen. One message, one action.</p>
      </header>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Frame label="404 · Not found" crumb="/finance/invoices/INV-2026-0999">
          <NotFoundState
            path="/finance/invoices/INV-2026-0999"
            onSearch={() => toast("Command palette would open with INV-2026-0999")}
          />
        </Frame>
        <Frame label="403 · No access" crumb="/finance/bank-accounts">
          <NoAccess
            size="page"
            module="Bank accounts"
            role="Department Manager"
            adminName="Eric Mugabo"
            onRequest={() => {
              setRequested(true);
              toast.success("Request sent to Diane Kamanzi");
            }}
            requestedLabel={requested ? "Requested · just now" : undefined}
            onBack={() => history.back()}
          />
        </Frame>
        <Frame label="Offline" crumb="/operations/requisitions">
          <div className="flex flex-col gap-3 p-4">
            <OfflineBanner offline queued={1} onSendNow={() => undefined} />
            <ul className="divide-y divide-line rounded-card border border-line">
              {queued.map((q) => (
                <li key={q.ref} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                  <span className="font-mono text-xs text-ink-3">{q.ref}</span>
                  <span className="min-w-0 flex-1 truncate">{q.what}</span>
                  {q.waiting ? <Chip tone="neutral">Waiting to send</Chip> : null}
                  <Money amount={q.amount} unit className="font-medium" />
                </li>
              ))}
            </ul>
            <OfflineNote>Payments can&apos;t be recorded offline. Drafts are kept on this device.</OfflineNote>
          </div>
        </Frame>
        <Frame label="500 · Error (retry fails twice → support line)" crumb="/reports/expenses">
          <ErrorState
            size="page"
            title="This page didn't load"
            description="It's on our side, not yours. Your last saved changes are safe."
            errorId={id}
            retrying={retrying}
            failures={failures}
            supportName="Eric Mugabo"
            onRetry={retry}
            onCopy={() => toast.success("Error details copied")}
          />
        </Frame>
        <Frame label="Empty · First time" crumb="/compliance/contracts">
          <EmptyState
            size="page"
            icon={<FileTextIcon />}
            title="No contracts yet"
            description="Add your first contract to get reminders before it ends."
            action={
              <Button>
                <PlusIcon /> New contract
              </Button>
            }
          />
        </Frame>
        <Frame label="Empty · No results" crumb="/finance/transactions?dept=events&status=unmatched">
          <NoResultsState
            size="page"
            what="transactions"
            onClear={() => toast.success("Filters cleared", { action: { label: "Undo", onClick: () => undefined } })}
          />
        </Frame>
        <Frame label="Loading · page skeleton" crumb="/operations/requisitions">
          <div className="flex flex-col gap-4 p-4" aria-busy>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-72 max-w-full" />
            <LinesSkeleton rows={5} />
          </div>
        </Frame>
        <Frame label="Processing · long job" crumb="/finance/payroll/run">
          <ProcessingState
            title="Running December payroll…"
            description="24 of 38 payslips done. You can leave this page; we'll tell you when it's finished."
            progress={<ProgressBar value={24 / 38} label="Payroll progress" />}
          />
        </Frame>
        <Frame label="Success · done screen" crumb="/approvals/requisition/REQ-2026-0066">
          <SuccessReceipt
            title="Approved"
            description="Payment queued to Kigali Stage Co. Patrick Nshuti will be told."
            actions={<Button>Next approval</Button>}
          >
            <div className="flex justify-between text-sm">
              <span className="text-ink-3">Amount</span>
              <Money amount={1850000} unit className="font-medium" />
            </div>
          </SuccessReceipt>
        </Frame>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-ink-3">Panel size (inside a card)</h2>
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-card border border-line">
            <ErrorState onRetry={() => undefined} />
          </div>
          <div className="rounded-card border border-line">
            <NoAccess owner="Diane Kamanzi" />
          </div>
          <div className="rounded-card border border-line">
            <NoResultsState what="tenants" onClear={() => undefined} />
          </div>
        </div>
      </section>
    </div>
  );
}
