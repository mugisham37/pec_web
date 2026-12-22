"use client";

import { PercentIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { ErrorState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { realEstateApi, useMutation, useQuery } from "@/data/api";
import { errorText, notify } from "@/lib/feedback";

const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

/** Inline "12.5 %" editor; saves on Enter/blur when changed. Empty clears an override. */
function RateField({
  bps,
  placeholder,
  disabled,
  label,
  onSave,
}: {
  bps?: number;
  placeholder?: string;
  disabled: boolean;
  label: string;
  onSave: (bps: number | null) => Promise<unknown>;
}) {
  const initial = bps === undefined ? "" : String(bps / 100);
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string>();
  const save = async () => {
    if (v === initial) return;
    const n = v.trim() === "" ? null : Math.round(Number(v) * 100);
    if (n !== null && Number.isNaN(n)) return setErr("Enter a percentage.");
    try {
      await onSave(n);
      setErr(undefined);
    } catch (e) {
      setErr(errorText(e));
      setV(initial);
    }
  };
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-1.5">
        <Input
          aria-label={label}
          inputMode="decimal"
          className="h-9 w-20 text-right tabular-nums"
          value={v}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => void save()}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
        <span className="text-sm text-ink-4">%</span>
      </span>
      {err ? <span role="alert" className="text-xs text-danger">{err}</span> : null}
    </span>
  );
}

/** `/real-estate/commissions/rules`: landlord default rates and per-property overrides. Finance manager / CEO edit; others read. */
export function CommissionRulesPage() {
  const { user } = useSession();
  const q = useQuery(() => realEstateApi.getCommissionRules(), []);
  const set = useMutation(realEstateApi.setCommissionRate);
  const editable = !!user && realEstateApi.canEditCommissionRules(user);
  const saved = (what: string) => notify.success(`${what} saved`, "Applies from next month's commissions.");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Commission rates"
        description={
          editable
            ? "Default rate per landlord; a property can override it. Changes apply from next month."
            : "Read-only. The finance manager changes rates."
        }
        back={{ href: "/real-estate/commissions", label: "Commissions" }}
      />
      {q.error && !q.data ? (
        <ErrorState title="Couldn't load rates" description={errorText(q.error)} onRetry={q.retry} />
      ) : !q.data ? (
        <LinesSkeleton rows={6} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {q.data.map(({ landlord: l, properties }) => (
            <Panel
              key={l.id}
              title={l.name}
              icon={<PercentIcon />}
              action={
                <RateField
                  label={`Default rate for ${l.name}`}
                  bps={l.commissionBps}
                  disabled={!editable || set.pending}
                  onSave={async (bps) => {
                    await set.run({ landlordId: l.id, bps });
                    saved(`${l.name} default`);
                  }}
                />
              }
            >
              {properties.length ? (
                <ul className="divide-y divide-divider">
                  {properties.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{p.name}</span>
                        <span className="text-xs text-ink-4">
                          {p.commissionBps === undefined ? `Uses default ${pct(l.commissionBps)}` : "Own rate"}
                        </span>
                      </span>
                      <RateField
                        label={`Rate for ${p.name}`}
                        bps={p.commissionBps}
                        placeholder={String(l.commissionBps / 100)}
                        disabled={!editable || set.pending}
                        onSave={async (bps) => {
                          await set.run({ landlordId: l.id, propertyId: p.id, bps });
                          saved(p.name);
                        }}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-4">No properties yet.</p>
              )}
            </Panel>
          ))}
        </div>
      )}
      {!editable ? null : (
        <p className="text-xs text-ink-4">
          <Button asChild variant="link" className="h-auto p-0 text-xs">
            <Link href="/audit-log?module=real-estate">See rate changes in the audit log</Link>
          </Button>
        </p>
      )}
    </div>
  );
}
