"use client";

import {
  BuildingIcon,
  CalendarIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  LinkIcon,
  RefreshCwIcon,
  SearchIcon,
  TagIcon,
  UploadIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DetailGrid, Panel, SummaryStrip } from "@/components/blocks/cards";
import { DocumentViewer, PaperDocument } from "@/components/blocks/documents";
import { EntityHeader } from "@/components/blocks/entity-header";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { EmptyState, ErrorState, NoAccess } from "@/components/blocks/states";
import { useCan } from "@/components/auth/session";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { ActivityPanel } from "@/components/sections/shared/activity";
import { downloadDocument, UploadModal } from "@/components/sections/shared/files";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import { ProgressBar } from "@/components/ui/progress-bar";
import { KeyValueRow } from "@/components/ui/rows";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { complianceApi, useQuery } from "@/data/api";
import { stageFile } from "@/data/remote/upload";
import { renewalErrors, type RenewalInput } from "@/data/api/compliance";
import { addDays, addMonths, daysBetween, today } from "@/data/clock";
import {
  CONTRACT_TYPE_LABEL,
  contractMonths,
  type ContractPayment,
} from "@/data/selectors/compliance";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import {
  formatDate,
  formatFileSize,
  formatPercent,
  formatRWF,
} from "@/lib/format";
import { parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { ChangeOwnerModal, ContractStatusChip, valueText } from "./contracts";

export type ContractTab = "overview" | "document" | "payments" | "activity";
type Data = Awaited<ReturnType<typeof complianceApi.getContract>>;
const PAY_TONE: Record<
  ContractPayment["status"],
  "success" | "warning" | "info" | "danger"
> = {
  paid: "success",
  "in-review": "warning",
  upcoming: "info",
  overdue: "danger",
};
const PAY_LABEL: Record<ContractPayment["status"], string> = {
  paid: "Paid",
  "in-review": "In review",
  upcoming: "Upcoming",
  overdue: "Overdue",
};
const party = (d: Data) =>
  d.contract.parties[d.contract.parties.length - 1].name;

/** S51 contract detail: header, route tabs, overview (terms, document, renewal, payments, actions) (?renew=as-is|new-price). */
export function ContractDetail({
  contractRef,
  tab,
}: {
  contractRef: string;
  tab: ContractTab;
}) {
  const router = useRouter();
  const data = useQuery(
    () => complianceApi.getContract(contractRef),
    [contractRef],
  );
  const [q, setQ] = useQueryStates({
    renew: { ...parseAsString, default: "" },
  });
  const [ending, setEnding] = useState(false);
  const [reason, setReason] = useState("");
  const [owning, setOwning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const d = data.data;
  const canEdit = useCan(
    "contracts",
    "edit",
    d
      ? { department: d.contract.departmentId, ownerId: d.contract.ownerId }
      : undefined,
  );
  if (data.error && !d) {
    const e = data.error as Error & { code?: string };
    if (e.code === "forbidden")
      return (
        <NoAccess
          module="Contracts"
          title="You can't open this contract"
          description={e.message}
        />
      );
    return (
      <ErrorState
        title={
          e.code === "not-found"
            ? `Contract ${contractRef} doesn't exist or was archived`
            : "Couldn't load the contract"
        }
        description={errorText(e)}
        onRetry={data.retry}
      />
    );
  }
  if (!d) return <DetailSkeleton />;
  const c = d.contract;
  const base = `/contracts/${c.ref}`;
  const t = today();
  const left = c.end ? daysBetween(t, c.end) : undefined;
  const decideBy = c.end ? addDays(c.end, -c.noticeDays) : undefined;
  const months = contractMonths(c);
  const signed = c.status === "active" || c.status === "terminated";
  const run = async (p: Promise<unknown>, ok: string, fail: string) => {
    try {
      await p;
      notify.success(ok);
    } catch (e) {
      notify.error(fail, { description: errorText(e) });
    }
  };
  const letEnd = async () => {
    try {
      await complianceApi.letContractEnd(c.id, reason);
      setEnding(false);
      toastUndo(`${c.ref} will end on ${formatDate(c.end!, "medium")}`, () =>
        complianceApi.undoLetEnd(c.id),
      );
    } catch (e) {
      notify.error("Couldn't record the decision.", {
        description: errorText(e),
      });
    }
  };
  const archive = async () => {
    try {
      await complianceApi.archiveContract(c.id);
      setArchiving(false);
      toastUndo(`${c.ref} archived`, () => complianceApi.restoreContract(c.id));
      router.push("/contracts");
    } catch (e) {
      notify.error(`Couldn't archive ${c.ref}.`, { description: errorText(e) });
    }
  };
  const primary = !canEdit ? null : !signed ? (
    <Button
      onClick={() =>
        run(
          complianceApi.markContractSigned(c.id),
          `${c.ref} signed by both parties`,
          "Couldn't mark it signed.",
        )
      }
    >
      <CheckCircle2Icon /> Mark signed
    </Button>
  ) : d.renewal ? (
    <Button asChild>
      <Link href={`/contracts/${d.renewal.ref}`}>
        Open renewal {d.renewal.ref}
      </Link>
    </Button>
  ) : c.end && !c.endingDecidedAt ? (
    <Button onClick={() => setQ({ renew: "as-is" })}>
      <RefreshCwIcon /> Start renewal
    </Button>
  ) : null;
  const header = (
    <EntityHeader
      name={party(d)}
      title={c.title}
      chips={
        <>
          <ContractStatusChip contract={c} state={d.state} />
          <Chip tone={signed ? "success" : "info"}>
            {signed ? (
              <CheckCircle2Icon className="size-3" />
            ) : (
              <CircleDashedIcon className="size-3" />
            )}{" "}
            {signed ? "Signed" : "Not signed"}
          </Chip>
          {c.end ? (
            <Chip tone="neutral">
              {c.autoRenew ? "Auto-renews" : "No auto-renew"}
            </Chip>
          ) : null}
        </>
      }
      subtitle={
        <span className="flex flex-wrap gap-x-2 text-sm text-ink-3">
          <span className="font-mono">{c.ref}</span>·<span>{party(d)}</span>·
          <span>{CONTRACT_TYPE_LABEL[c.category]}</span>·
          <span>{d.department}</span>
        </span>
      }
      actions={
        <div className="flex flex-wrap gap-2 max-md:hidden">
          <Button variant="outline" onClick={() => window.print()}>
            <DownloadIcon /> Download PDF
          </Button>
          {canEdit ? (
            <ActionMenu
              label="More actions"
              items={[
                { label: "Change owner", onSelect: () => setOwning(true) },
                {
                  label: "Upload amendment",
                  onSelect: () => setUploading(true),
                },
                {
                  label: "Duplicate",
                  onSelect: () =>
                    void complianceApi.duplicateContract(c.id).then(
                      (x) => (
                        notify.success(`Draft ${x.ref} created from ${c.ref}`),
                        router.push(`/contracts/${x.ref}`)
                      ),
                      (e) =>
                        notify.error("Couldn't duplicate.", {
                          description: errorText(e),
                        }),
                    ),
                },
                "separator",
                {
                  label: "Archive",
                  danger: true,
                  onSelect: () => setArchiving(true),
                },
              ]}
            />
          ) : null}
          {primary}
        </div>
      }
    />
  );
  const banner = !signed ? (
    <Banner
      tone="info"
      action={
        canEdit ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run(
                complianceApi.resendForSignature(c.id),
                `Signature request resent to ${party(d)}`,
                "Couldn't resend.",
              )
            }
          >
            Resend
          </Button>
        ) : undefined
      }
    >
      Waiting for {party(d)} to sign.
    </Banner>
  ) : d.state === "expired" ? (
    <Banner tone="danger">
      Expired {-(left ?? 0)} days ago — bills against it will be flagged.
    </Banner>
  ) : c.endingDecidedAt ? (
    <Banner
      tone="warning"
      action={
        canEdit ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run(
                complianceApi.undoLetEnd(c.id),
                "Decision reversed",
                "Couldn't reverse it.",
              )
            }
          >
            Reverse
          </Button>
        ) : undefined
      }
    >
      Set to end on {formatDate(c.end!, "medium")}
      {c.endingReason ? ` — ${c.endingReason}` : ""}. {party(d)} is told{" "}
      {c.noticeDays} days before.
    </Banner>
  ) : undefined;

  const payments = d.payments;
  const paid = payments
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + p.amount, 0);
  const paymentsCard = (limit?: number) => (
    <Panel
      title={
        <span>
          Payments{" "}
          <span className="font-normal text-ink-4">(this contract)</span>
        </span>
      }
      icon={<WalletIcon />}
    >
      {payments.length === 0 ? (
        <p className="py-3 text-sm text-ink-4">No payments linked yet.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {c.value ? (
            <div>
              <p className="text-sm font-medium">
                Paid {formatRWF(paid)} of {formatRWF(c.value)} (
                {formatPercent(Math.min(1, paid / c.value))})
              </p>
              <ProgressBar
                value={paid / c.value}
                className="mt-2"
                aria-label="Share paid"
              />
            </div>
          ) : (
            <p className="text-sm font-medium">Paid {formatRWF(paid)} so far</p>
          )}
          <ul className="divide-y divide-divider">
            {payments.slice(0, limit).map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  {p.href ? (
                    <Link href={p.href} className="font-medium hover:underline">
                      {p.label}
                    </Link>
                  ) : (
                    <span className="font-medium">{p.label}</span>
                  )}
                  <span className="block truncate text-xs text-ink-4">
                    {p.ref} · {formatDate(p.date, "medium")}
                  </span>
                </span>
                <span className="tabular-nums">{formatRWF(p.amount)}</span>
                <Chip tone={PAY_TONE[p.status]}>{PAY_LABEL[p.status]}</Chip>
              </li>
            ))}
          </ul>
          {limit && payments.length > limit ? (
            <Link
              href={`${base}/payments`}
              className="text-sm font-medium text-brand-ink hover:underline"
            >
              All {payments.length} payments →
            </Link>
          ) : null}
        </div>
      )}
    </Panel>
  );
  const docCard = (big?: boolean) => (
    <ContractDocument
      d={d}
      big={big}
      onUpload={canEdit ? () => setUploading(true) : undefined}
    />
  );

  let body: ReactNode;
  if (tab === "document") body = docCard(true);
  else if (tab === "payments") body = paymentsCard();
  else if (tab === "activity")
    body = (
      <ActivityPanel
        entity={{ type: "contract", id: c.id }}
        entityRef={c.ref}
      />
    );
  else
    body = (
      <div className="flex flex-col gap-5">
        <SummaryStrip className="max-md:[&>div]:py-3">
          <Stat
            icon={<FileTextIcon />}
            label="Contract value"
            value={c.value ? formatRWF(c.value) : "Commission"}
            sub={
              c.value
                ? `incl. VAT${months ? ` · ${months} months` : ""}`
                : undefined
            }
          />
          <Stat
            icon={<CalendarIcon />}
            label="Term"
            value={`${formatDate(c.start, "medium")} – ${c.end ? formatDate(c.end, "medium") : "open"}`}
            sub={months ? `${months} months` : undefined}
          />
          <Stat
            icon={<BuildingIcon />}
            label="Department"
            value={d.department}
          />
        </SummaryStrip>
        <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-5 max-lg:order-2">
            <Panel title="Key terms" icon={<FileTextIcon />}>
              <DetailGrid>
                <KeyValueRow label="Party">{party(d)}</KeyValueRow>
                {c.scope ? (
                  <KeyValueRow label="Scope">{c.scope}</KeyValueRow>
                ) : null}
                <KeyValueRow label="Price">
                  {valueText({ contract: c, monthly: d.monthly })}
                </KeyValueRow>
                <KeyValueRow label="Term">
                  {formatDate(c.start, "medium")} –{" "}
                  {c.end ? formatDate(c.end, "medium") : "open-ended"}
                  {months ? ` · ${months} months` : ""}
                </KeyValueRow>
                <KeyValueRow label="Payment terms">
                  {c.paymentTerms}
                </KeyValueRow>
                <KeyValueRow label="Notice period">
                  {c.noticeDays} days before end
                  {decideBy && signed && !c.endingDecidedAt && !d.renewal ? (
                    <span className="mt-1 block">
                      <Chip tone={decideBy <= t ? "danger" : "warning"}>
                        <ClockIcon className="size-3" /> Decide by{" "}
                        {formatDate(decideBy, "medium")}
                      </Chip>
                    </span>
                  ) : null}
                </KeyValueRow>
                <KeyValueRow label="Owner">{d.owner?.name ?? "—"}</KeyValueRow>
                <KeyValueRow label="Linked to">
                  <span className="flex flex-wrap gap-1.5">
                    {d.linkName ? (
                      <Link href={d.linkName.href}>
                        <Chip tone="brand">
                          <LinkIcon className="size-3" /> {d.linkName.label}
                        </Chip>
                      </Link>
                    ) : null}
                    {d.budget ? (
                      <Link href={`/finance/budgets/${d.budget.fiscalYear}`}>
                        <Chip tone="brand">
                          <TagIcon className="size-3" /> Budget FY{" "}
                          {d.budget.fiscalYear}
                        </Chip>
                      </Link>
                    ) : null}
                    {d.previous ? (
                      <Link href={`/contracts/${d.previous.ref}`}>
                        <Chip tone="neutral">
                          Previous term {d.previous.ref}
                        </Chip>
                      </Link>
                    ) : null}
                  </span>
                </KeyValueRow>
              </DetailGrid>
            </Panel>
            <Panel title="Signatures" icon={<CheckCircle2Icon />}>
              <ul className="flex flex-col gap-2 text-sm">
                {c.parties.map((p, i) => (
                  <li key={p.name} className="flex items-start gap-2">
                    {signed ? (
                      <CheckCircle2Icon className="mt-0.5 size-4 text-success" />
                    ) : (
                      <CircleDashedIcon className="mt-0.5 size-4 text-ink-5" />
                    )}
                    <span>
                      {i === 0 ? `${d.owner?.name ?? "PEC"} · PEC` : p.name} ·{" "}
                      {signed
                        ? `signed ${formatDate(addDays(c.createdAt.slice(0, 10), i + 1), "medium")}`
                        : "waiting"}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
          <div className="hidden min-w-0 2xl:block">{docCard()}</div>
          <div className="flex min-w-0 flex-col gap-5 max-lg:order-1">
            {signed && c.end ? (
              <RenewalCard
                d={d}
                canEdit={canEdit}
                onRenew={(m) => setQ({ renew: m })}
                onEnd={() => setEnding(true)}
              />
            ) : null}
            {paymentsCard(4)}
            {canEdit && signed && c.end && !d.renewal && !c.endingDecidedAt ? (
              <Panel title="Quick actions">
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setQ({ renew: "as-is" })}
                  >
                    <RefreshCwIcon /> Renew as is
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setQ({ renew: "new-price" })}
                  >
                    <TagIcon /> New price
                  </Button>
                  <Button variant="outline" onClick={() => setEnding(true)}>
                    <CalendarIcon /> Let it end
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href={`/requisitions/new?contract=${c.ref}`}>
                      <SearchIcon /> Other quotes
                    </Link>
                  </Button>
                </div>
              </Panel>
            ) : null}
          </div>
        </div>
      </div>
    );

  return (
    <>
      <DetailPage
        header={header}
        tabs={[
          { href: base, label: "Overview" },
          {
            href: `${base}/document`,
            label: "Document",
            count: d.documents.length,
          },
          {
            href: `${base}/payments`,
            label: "Payments",
            count: payments.length,
          },
          { href: `${base}/activity`, label: "Activity" },
        ]}
        tabsLabel="Contract sections"
        banner={banner}
        mobileActions={primary ?? undefined}
      >
        {body}
      </DetailPage>
      <RenewModal
        d={d}
        mode={
          q.renew === "new-price"
            ? "new-price"
            : q.renew === "as-is"
              ? "as-is"
              : undefined
        }
        onClose={() => setQ({ renew: "" })}
        onDone={(ref) => (
          setQ({ renew: "" }),
          router.push(`/contracts/${ref}`)
        )}
      />
      <ConfirmDialog
        open={ending}
        onOpenChange={setEnding}
        title={`Let ${c.ref} end on ${c.end ? formatDate(c.end, "medium") : ""}?`}
        description={`We'll notify ${party(d)} ${c.noticeDays} days before.`}
        confirmLabel="Let it end"
        danger
        onConfirm={letEnd}
      >
        <FormField label="Reason (optional)" htmlFor="end-reason">
          <Textarea
            id="end-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
      </ConfirmDialog>
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title={`Archive ${c.ref}?`}
        description="It stays searchable but leaves the register."
        confirmLabel="Archive"
        danger
        onConfirm={archive}
      />
      <ChangeOwnerModal
        contract={owning ? c : undefined}
        users={d.users}
        onOpenChange={(o) => !o && setOwning(false)}
      />
      <UploadModal
        open={uploading}
        onOpenChange={setUploading}
        title="Upload signed copy or amendment"
        accept="application/pdf"
        maxSize={20 * 1024 * 1024}
        onUpload={async (f) => {
          const v = await complianceApi.uploadContractDocument(
            c.id,
            stageFile(f),
            f.size,
          );
          notify.info(`New version v${v} saved`);
        }}
      />
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-ink-4 [&_svg]:size-5">{icon}</span>
      <div className="min-w-0">
        <p className="text-[13px] text-ink-4">{label}</p>
        <p className="text-[clamp(1rem,1.6vw,1.375rem)] font-semibold tabular-nums">
          {value}
        </p>
        {sub ? <p className="text-xs text-ink-4">{sub}</p> : null}
      </div>
    </div>
  );
}

/** Renewal decision: deadline, current price, budget fit, decide buttons. */
function RenewalCard({
  d,
  canEdit,
  onRenew,
  onEnd,
}: {
  d: Data;
  canEdit: boolean;
  onRenew: (m: "as-is" | "new-price") => void;
  onEnd: () => void;
}) {
  const c = d.contract;
  const decideBy = addDays(c.end!, -c.noticeDays);
  if (d.renewal)
    return (
      <Callout tone="success" className="text-sm">
        Renewal drafted as{" "}
        <Link
          className="font-medium underline"
          href={`/contracts/${d.renewal.ref}`}
        >
          {d.renewal.ref}
        </Link>{" "}
        from {formatDate(d.renewal.start, "medium")}.
      </Callout>
    );
  if (c.endingDecidedAt) return null;
  const yearly = (d.monthly ?? 0) * 12;
  const fits = d.budget ? yearly <= d.budget.total : undefined;
  return (
    <section className="rounded-card border border-warning/30 bg-warning-soft p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        <ClockIcon className="size-4 text-warning" /> Renewal decision due{" "}
        {formatDate(decideBy, "medium")}
      </h2>
      <p className="mt-2 text-sm text-ink-2">
        {d.monthly
          ? `Now ${formatRWF(d.monthly)} / month · ${formatRWF(yearly)} / year`
          : "Commission-based — renewal keeps the same terms."}
      </p>
      {fits !== undefined && d.monthly ? (
        <p className="mt-2 flex items-start gap-2 text-sm">
          {fits ? (
            <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-success" />
          ) : (
            <ClockIcon className="mt-0.5 size-4 shrink-0 text-danger" />
          )}
          {d.department} FY {d.budget!.fiscalYear} budget{" "}
          {formatRWF(d.budget!.total)} · another year needs {formatRWF(yearly)}{" "}
          · {fits ? "fits" : "doesn't fit"}
        </p>
      ) : null}
      {canEdit ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onRenew("as-is")}>
            Renew as is
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onRenew("new-price")}
          >
            Renew with new price
          </Button>
          <Button size="sm" variant="outline" onClick={onEnd}>
            Let it end
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function RenewModal({
  d,
  mode,
  onClose,
  onDone,
}: {
  d: Data;
  mode: "as-is" | "new-price" | undefined;
  onClose: () => void;
  onDone: (ref: string) => void;
}) {
  const c = d.contract;
  const start = c.end ? addDays(c.end, 1) : today();
  const [f, setF] = useState<RenewalInput>({
    monthly: d.monthly ?? 0,
    start,
    months: contractMonths(c) ?? 12,
  });
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = renewalErrors(f, c);
  const go = async () => {
    setShown(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      const draft = await complianceApi.startRenewal(c.id, f);
      notify.success(`Renewal started — draft ${draft.ref} created`);
      onDone(draft.ref);
    } catch (e) {
      notify.error("Couldn't start the renewal.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  const delta = d.monthly ? f.monthly - d.monthly : 0;
  return (
    <Modal
      open={!!mode && !!c.end}
      onOpenChange={(o) => !o && onClose()}
      title={mode === "new-price" ? "Renew with a new price" : "Renew as is"}
      description={`Creates a draft for the next term of ${c.ref}. Nothing is sent until you mark it signed.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={go} disabled={busy}>
            {busy ? "Creating…" : "Create renewal draft"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Monthly price incl. VAT (RWF)"
          required
          error={shown ? errors.monthly : undefined}
          helper={
            d.monthly && delta
              ? `${delta > 0 ? "+" : ""}${formatRWF(delta)} / month (${delta > 0 ? "+" : ""}${formatPercent(delta / d.monthly, 1)})`
              : undefined
          }
        >
          <MoneyField
            value={f.monthly}
            onChange={(v) => setF({ ...f, monthly: v ?? 0 })}
            disabled={mode === "as-is"}
            aria-label="Monthly price"
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Starts"
            required
            error={shown ? errors.start : undefined}
          >
            <IsoDatePicker
              value={f.start}
              onChange={(v) => setF({ ...f, start: v })}
            />
          </FormField>
          <FormField
            label="Months"
            htmlFor="renew-months"
            required
            error={shown ? errors.months : undefined}
            helper={
              f.start && f.months
                ? `Ends ${formatDate(addDays(addMonths(f.start, f.months), -1), "medium")}`
                : undefined
            }
          >
            <Input
              id="renew-months"
              inputMode="numeric"
              value={String(f.months)}
              onChange={(e) =>
                setF({
                  ...f,
                  months: Number(e.target.value.replace(/\D/g, "")) || 0,
                })
              }
            />
          </FormField>
        </div>
        <p className="text-sm text-ink-3">
          New total:{" "}
          <strong className="tabular-nums">
            {formatRWF(f.monthly * f.months)} RWF
          </strong>
        </p>
      </div>
    </Modal>
  );
}

/** The signed copy as a rendered agreement, with versions and upload. */
function ContractDocument({
  d,
  big,
  onUpload,
}: {
  d: Data;
  big?: boolean;
  onUpload?: () => void;
}) {
  const c = d.contract;
  const doc = d.documents[0];
  return (
    <Panel
      title="Contract document"
      icon={<FileTextIcon />}
      action={
        onUpload ? (
          <Button size="sm" variant="outline" onClick={onUpload}>
            <UploadIcon /> Upload
          </Button>
        ) : undefined
      }
    >
      {!doc ? (
        <EmptyState
          icon={<FileTextIcon />}
          title="No signed copy uploaded"
          action={
            onUpload ? (
              <Button onClick={onUpload}>Upload signed copy</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <DocumentViewer
            fileName={doc.name}
            onDownload={() => downloadDocument(doc)}
            className={cn(big ? "h-[70vh]" : "h-[460px]")}
          >
            <PaperDocument className="text-[11px] md:p-8">
              <h3 className="mb-4 text-center font-serif text-lg font-semibold uppercase">
                {c.category === "lease"
                  ? "Lease agreement"
                  : "Service agreement"}
              </h3>
              <p className="font-semibold">Between:</p>
              <p>
                {c.parties[c.parties.length - 1].name} (“the{" "}
                {c.category === "lease" ? "Tenant" : "Supplier"}”)
              </p>
              <p className="mt-1">and</p>
              <p>PEC Ltd, TIN 108 220 331 (“the Company”)</p>
              <ol className="mt-4 list-decimal space-y-2 pl-5">
                <li>
                  <strong>Scope.</strong> {c.scope ?? c.title}.
                </li>
                <li>
                  <strong>Fees.</strong>{" "}
                  {c.value
                    ? `RWF ${formatRWF(c.value)} in total including VAT`
                    : "Commission as agreed"}
                  . {c.paymentTerms}.
                </li>
                <li>
                  <strong>Term.</strong> From {formatDate(c.start, "medium")}
                  {c.end
                    ? ` to ${formatDate(c.end, "medium")}`
                    : ", open-ended"}
                  .
                </li>
                <li>
                  <strong>Termination.</strong> {c.noticeDays} days written
                  notice.
                </li>
              </ol>
            </PaperDocument>
          </DocumentViewer>
          <ul className="divide-y divide-divider text-sm">
            {d.documents.map((x) => (
              <li key={x.id} className="flex items-center gap-2 py-1.5">
                <FileTextIcon className="size-4 text-ink-4" />
                <span className="min-w-0 flex-1 truncate">{x.name}</span>
                <span className="text-xs text-ink-4">
                  v{x.version} · {formatFileSize(x.sizeBytes)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function DetailSkeleton() {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Loading contract"
    >
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="h-10 w-80" />
      <Skeleton className="h-24 w-full" />
      <div className="grid gap-5 lg:grid-cols-2">
        <LinesSkeleton rows={8} />
        <LinesSkeleton rows={8} />
      </div>
    </div>
  );
}
