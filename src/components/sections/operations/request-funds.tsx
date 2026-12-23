"use client";

import { useOpsDb } from "@/data/api/ops-db";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloudIcon,
  InfoIcon,
  LandmarkIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { ErrorState, OfflineNote } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { BudgetImpactBar } from "@/components/sections/shared/approvals";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Combobox } from "@/components/ui/combobox";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { MoneyField } from "@/components/ui/money-field";
import { CheckItem, FileRow, SectionHeading } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StockImage } from "@/components/ui/stock-image";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { operationsApi, useQuery } from "@/data/api";
import type { DraftPatch } from "@/data/api/operations";
import { daysBetween, today } from "@/data/clock";
import { imageFor } from "@/data/media";
import {
  categoryLabel,
  DEPT_LABEL,
  REQUISITION_CATEGORIES,
  requisitionBudget,
  requisitionErrors,
  routePreview,
  SHORT_ROLE,
} from "@/data/selectors/requisitions";
import type { DB } from "@/data/schema";
import type { Requisition } from "@/domain/operations";
import { ROLE_LABELS, type RoleSlug } from "@/domain/people";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { parseAsInteger, useQueryState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { requisitionError } from "./requisition-parts";

/** `/requisitions/new`: creates a draft (optionally `?linked=event:slug`) and opens its edit page. */
export function NewRequisitionStart() {
  const router = useRouter();
  const params = useSearchParams();
  const linked = params.get("linked") ?? undefined;
  const started = useRef(false);
  const [err, setErr] = useState<string>();
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    operationsApi.createDraftRequisition(linked).then(
      (r) => router.replace(`/requisitions/${r.ref}/edit`),
      (e: unknown) => setErr(errorText(e)),
    );
  }, [router, linked]);
  return err ? (
    <ErrorState title="Couldn't start a new request" description={err} />
  ) : (
    <LinesSkeleton rows={10} />
  );
}

const BANKS = [
  "Bank of Kigali",
  "Equity Bank Rwanda",
  "I&M Bank Rwanda",
  "Access Bank Rwanda",
  "NCBA Rwanda",
];
const STEPS = [
  "What is it for?",
  "Items",
  "Who gets paid?",
  "Quotes & files",
  "Review",
] as const;
const PAY: { value: NonNullable<Requisition["payMethod"]>; label: string }[] = [
  { value: "bank", label: "Bank transfer" },
  { value: "momo", label: "MoMo" },
  { value: "cash", label: "Cash advance" },
];
type Item = Requisition["items"][number];

/** Hours an approver role usually takes, from decided approvals ("usually replies in ~3 h"). */
function replyTime(db: DB, role: RoleSlug) {
  const xs = db.approvals
    .filter(
      (a) => a.approverRole === role && a.decidedAt && a.decision !== "skipped",
    )
    .map(
      (a) =>
        (Date.parse(a.decidedAt!) - Date.parse(a.createdAt)) /
        3_600_000 /
        a.step,
    );
  if (!xs.length) return undefined;
  const h = Math.max(1, Math.round(xs.reduce((s, x) => s + x, 0) / xs.length));
  return h < 24
    ? `usually replies in ~${h} h`
    : `usually replies in ~${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? "" : "s"}`;
}

/** Payees the company already pays: suppliers plus earlier requisition payees. */
function payeeOptions(db: DB) {
  const map = new Map<string, Requisition["payee"]>();
  for (const s of db.suppliers) map.set(s.name, { name: s.name, tin: s.tin });
  for (const r of db.requisitions)
    if (r.payee.name && (r.payee.bank || r.payee.tin))
      map.set(r.payee.name, { ...map.get(r.payee.name), ...r.payee });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** S34: request funds. Autosaved draft; live budget impact and approval path; one step per screen on phones. */
export function RequisitionDraftForm({ reqRef }: { reqRef: string }) {
  const router = useRouter();
  const db = useOpsDb("requisition");
  const { user } = useSession();
  const online = useOnline();
  const canSeeBudget = useCan("budgets", "view");
  const q = useQuery(() => operationsApi.getRequisition(reqRef), [reqRef]);
  const [r, setR] = useState<Requisition>();
  const [save, setSave] = useState<{
    status: "idle" | "saving" | "saved" | "error";
    at?: string;
  }>({ status: "idle" });
  const [step, setStep] = useQueryState("step", {
    ...parseAsInteger,
    default: 1,
  });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [overBudget, setOverBudget] = useState<number>();
  const [newPayee, setNewPayee] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<DraftPatch>({});

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time copy of the loaded draft into the form
    if (q.data && !r) setR(q.data.requisition);
  }, [q.data, r]);

  const flush = async () => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = {};
    if (!Object.keys(p).length) return;
    setSave({ status: "saving" });
    try {
      const x = await operationsApi.saveRequisitionDraft(reqRef, p);
      setSave({ status: "saved", at: x.savedAt });
    } catch (e) {
      pending.current = { ...p, ...pending.current };
      setSave({ status: "error" });
      notify.error("Draft not saved.", {
        description: errorText(e),
        retry: () => void flush(),
      });
    }
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flushRef.current();
    };
  }, []);
  const patch = (p: DraftPatch) => {
    setR((cur) => (cur ? { ...cur, ...p } : cur));
    pending.current = { ...pending.current, ...p };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 1000);
  };

  const requester = user;
  const items = useMemo(() => r?.items ?? [], [r]);
  const total = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const input = r
    ? {
        subject: "requisition" as const,
        amount: total,
        department: r.departmentId,
        category: r.category,
        requesterRole: requester?.role,
      }
    : undefined;
  const preview = input ? routePreview(db, input) : undefined;
  const rule = preview?.ruleId
    ? db.approvalRules.find((x) => x.id === preview.ruleId)
    : undefined;
  const errors = r
    ? requisitionErrors(r, preview?.quotes ?? 0, rule?.quotesAbove ?? null)
    : {};
  const show = (k: string) => (touched ? errors[k] : undefined);
  const budget =
    r && r.category
      ? requisitionBudget(db, r.departmentId, r.category, r.id)
      : undefined;
  const after = budget ? budget.spent + budget.committed + total : 0;
  const pct = budget?.budget
    ? Math.round((after / budget.budget) * 100)
    : undefined;
  const event =
    r?.link?.type === "event"
      ? db.events.find((e) => e.id === r.link!.id)
      : undefined;
  const property =
    r?.link?.type === "property"
      ? db.properties.find((p) => p.id === r.link!.id)
      : undefined;
  const payees = useMemo(() => payeeOptions(db), [db]);
  const quotes = (r?.attachments ?? []).length;

  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't open this request"
        description={requisitionError(q.error)}
        onRetry={q.retry}
        action={
          <Button asChild variant="outline">
            <Link href="/requisitions?scope=mine">Back to my requests</Link>
          </Button>
        }
      />
    );
  if (!r) return <LinesSkeleton rows={12} />;
  if (r.status !== "draft" && r.status !== "changes-requested")
    return (
      <ErrorState
        title={`${r.ref} was already submitted`}
        description="Open it to follow its approval."
        action={
          <Button asChild>
            <Link href={`/requisitions/${r.ref}`}>Open {r.ref}</Link>
          </Button>
        }
      />
    );
  if (user && r.requesterId !== user.id)
    return (
      <ErrorState
        title="Only the requester can edit this draft"
        description="Open it to see the details."
      />
    );

  const setItem = (i: number, p: Partial<Item>) =>
    patch({ items: items.map((it, k) => (k === i ? { ...it, ...p } : it)) });
  const removeItem = (i: number) => {
    const prev = items;
    patch({ items: items.filter((_, k) => k !== i) });
    toastUndo(`Removed “${prev[i]!.description || "item"}”`, () =>
      patch({ items: prev }),
    );
  };
  const neededIn = daysBetween(today(), r.neededBy);
  const eventDays = event
    ? daysBetween(r.neededBy, event.startsAt.slice(0, 10))
    : undefined;

  const doSubmit = async () => {
    setBusy(true);
    try {
      await flush();
      const res = await operationsApi.submitRequisition(r.ref);
      notify.success(
        `${r.ref} submitted${res.firstApprover ? ` · ${res.firstApprover} notified` : ""}`,
        res.route.length
          ? undefined
          : "No approval needed for this amount. It goes straight to Finance for payment.",
      );
      router.push(`/requisitions/${r.ref}`);
    } catch (e) {
      notify.error("Couldn't submit. Your draft is saved.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    setTouched(true);
    const first = Object.keys(errors)[0];
    if (first) {
      const s = first.startsWith("items")
        ? 2
        : first === "payee"
          ? 3
          : first === "quotes"
            ? 4
            : 1;
      setStep(s);
      requestAnimationFrame(() => {
        const id = {
          title: "rq-title",
          category: "rq-cat",
          neededBy: "rq-date",
          purpose: "rq-purpose",
          payee: "rq-payee",
        }[first.split(".")[0]!];
        (id
          ? document.getElementById(id)
          : document.querySelector<HTMLElement>(
              `[data-field="${first.split(".")[0]}"] input`,
            )
        )?.focus();
      });
      return;
    }
    if (budget && after > budget.budget)
      return setOverBudget(after - budget.budget);
    void doSubmit();
  };

  const cur = Math.min(Math.max(step, 1), 5);
  const sec = (n: number) => cn(cur !== n && "max-md:hidden");

  const summary = (
    <div className="flex flex-col gap-4">
      <Panel>
        <div className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
          Request
        </div>
        <Money
          amount={total}
          unit
          className="mt-1 block text-[28px] leading-tight font-semibold"
        />
        <div className="text-sm text-ink-3">
          {DEPT_LABEL[r.departmentId]}
          {r.category
            ? ` · ${REQUISITION_CATEGORIES.find((c) => c.code === r.category)?.label ?? categoryLabel(r.category)}`
            : ""}
        </div>
        <div className="mt-4 border-t border-line pt-4">
          <div className="mb-2 text-xs font-semibold tracking-wide text-ink-4 uppercase">
            Budget
          </div>
          {!r.category ? (
            <p className="text-sm text-ink-4">
              Choose a category to see the budget.
            </p>
          ) : !budget ? (
            <Callout tone="info">
              No budget line for this category — Finance will assign one.
            </Callout>
          ) : canSeeBudget ? (
            <>
              <BudgetImpactBar
                label={`Budget line ${budget.label}`}
                budget={budget.budget}
                spent={budget.spent}
                committed={budget.committed}
                request={total}
              />
              {pct !== undefined && pct >= 80 ? (
                <Chip tone={pct > 100 ? "danger" : "warning"} className="mt-2">
                  {pct}% used
                </Chip>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-ink-3">
              Budget details are visible to Finance.{" "}
              <strong
                className={cn(pct !== undefined && pct >= 90 && "text-warning")}
              >
                {pct}% used
              </strong>{" "}
              after this request.
            </p>
          )}
        </div>
        <div className="mt-4 border-t border-line pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
              Approval path
            </span>
            {preview?.ruleName ? (
              <span className="truncate text-xs text-ink-4">
                Rule: {preview.ruleName}
              </span>
            ) : null}
          </div>
          <ol className="flex flex-col" aria-live="polite">
            <PathRow state="done" title="You" sub="submit" />
            {preview?.people.map((p) => (
              <Tooltip key={p.role}>
                <TooltipTrigger asChild>
                  <li tabIndex={0} className="rounded-[8px] outline-offset-2">
                    <PathRow
                      state="todo"
                      title={`${p.user?.name ?? ROLE_LABELS[p.role]} · ${p.role === "department-manager" && p.user ? (db.users.find((u) => u.id === p.user!.id)?.title ?? "Manager") : (SHORT_ROLE[p.role] ?? ROLE_LABELS[p.role])}`}
                      sub={
                        p.role === "finance-manager"
                          ? "budget & documents check"
                          : (replyTime(db, p.role) ?? "")
                      }
                      asItem={false}
                    />
                  </li>
                </TooltipTrigger>
                <TooltipContent>
                  {p.role === "ceo"
                    ? "CEO needed above 5,000,000 RWF"
                    : p.role === "finance-manager"
                      ? "Finance approves up to 5,000,000 RWF"
                      : "Department manager approves up to 2,000,000 RWF"}
                </TooltipContent>
              </Tooltip>
            ))}
            {preview?.notNeeded.map((n) => (
              <PathRow
                key={n.role}
                state="skipped"
                title={SHORT_ROLE[n.role] ?? ROLE_LABELS[n.role]}
                sub={n.reason}
              />
            ))}
            <PathRow
              state="after"
              title="Accounts payable"
              sub={`pays ${r.payee.name || "the payee"} after approval`}
            />
          </ol>
        </div>
        <ul className="mt-4 rounded-[12px] bg-subtle px-3 py-1">
          {preview?.quotes ? (
            <CheckItem state={quotes >= preview.quotes ? "ok" : "warn"}>
              {quotes >= preview.quotes
                ? `${quotes} quotes attached`
                : `${preview.quotes} quotes needed · ${quotes} attached`}
            </CheckItem>
          ) : (
            <CheckItem state="ok">No quotes needed</CheckItem>
          )}
          <CheckItem state={r.link ? "ok" : "info"}>
            {r.link
              ? `Linked to ${event ? "event" : "property"}`
              : "Not linked (optional)"}
          </CheckItem>
          <CheckItem
            state={
              r.payee.tin && r.payee.accountMasked
                ? "ok"
                : r.payee.name
                  ? "warn"
                  : "info"
            }
          >
            {r.payee.tin && r.payee.accountMasked
              ? "Payee verified"
              : r.payee.name
                ? "Payee verification pending"
                : "Choose a payee"}
          </CheckItem>
        </ul>
        <div className="mt-4 flex flex-col gap-2">
          <Button size="lg" onClick={submit} loading={busy} disabled={!online}>
            {r.status === "changes-requested"
              ? "Resubmit for approval"
              : "Submit for approval"}{" "}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await flush();
              notify.success("Draft saved");
            }}
          >
            Save as draft
          </Button>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-ink-4">
          <InfoIcon className="mt-px size-3.5 shrink-0" aria-hidden /> After
          payment you&apos;ll be asked for receipts within 7 days.
        </p>
      </Panel>
    </div>
  );

  return (
    <div className="flex flex-col gap-5 max-md:pb-24 md:gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <Link
            href="/requisitions?scope=mine"
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Back to my requests
          </Link>
          <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
            {r.status === "changes-requested"
              ? "Update request"
              : "Request funds"}
          </h1>
          <p className="mt-1 text-sm text-ink-4">
            {r.ref} · {r.status === "draft" ? "Draft" : "Sent back for changes"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-[13px] text-ink-4"
          >
            {save.status === "saving" ? (
              <>
                <Spinner className="size-3.5" /> Saving…
              </>
            ) : save.status === "error" ? (
              <span className="text-danger">Not saved</span>
            ) : (
              <>
                <CloudIcon className="size-4 text-success" aria-hidden />{" "}
                {save.at
                  ? `Draft saved · ${formatDate(save.at, "time")}`
                  : "Draft saved"}
              </>
            )}
          </span>
          {r.status === "draft" ? (
            <Button
              variant="outline"
              className="border-danger/40 text-danger hover:bg-danger-tint"
              onClick={() => setDiscard(true)}
            >
              <Trash2Icon /> Discard
            </Button>
          ) : null}
        </div>
      </div>
      {!online ? (
        <OfflineNote>
          Changes are saved on this device. Submit when you&apos;re back online.
        </OfflineNote>
      ) : null}
      {r.infoRequest ? (
        <Banner tone="warning">
          <strong>
            {db.users.find((u) => u.id === r.infoRequest!.byId)?.name ??
              "An approver"}
          </strong>{" "}
          asked: “{r.infoRequest.message}”
        </Banner>
      ) : null}
      {/* Phone: one step per screen with a progress line. */}
      <div className="md:hidden">
        <div className="mb-1 flex justify-between text-xs text-ink-4">
          <span>
            Step {cur} of 5 · {STEPS[cur - 1]}
          </span>
          <Money amount={total} unit />
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-sunken"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={cur}
          aria-label="Progress"
        >
          <div
            className="h-full bg-brand transition-[width]"
            style={{ width: `${cur * 20}%` }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel className={sec(1)}>
            <SectionHeading step={1} title="What is it for?" />
            <div className="flex flex-col gap-4">
              <FormField
                label="Title"
                htmlFor="rq-title"
                required
                error={show("title")}
                helper={`${r.title.length}/80`}
              >
                <Input
                  id="rq-title"
                  maxLength={80}
                  value={r.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder="e.g. Sound system rental – Kigali Jazz Night"
                  aria-invalid={!!show("title")}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Category"
                  htmlFor="rq-cat"
                  required
                  error={show("category")}
                >
                  <Select
                    value={r.category}
                    onValueChange={(v) => patch({ category: v })}
                  >
                    <SelectTrigger
                      id="rq-cat"
                      className="w-full"
                      aria-invalid={!!show("category")}
                    >
                      <SelectValue placeholder="Choose a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        ...new Set(REQUISITION_CATEGORIES.map((c) => c.group)),
                      ].map((g) => (
                        <SelectGroup key={g}>
                          <SelectLabel>{g}</SelectLabel>
                          {REQUISITION_CATEGORIES.filter(
                            (c) => c.group === g,
                          ).map((c) => (
                            <SelectItem key={c.code} value={c.code}>
                              {c.group} › {c.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField
                  label="Needed by"
                  htmlFor="rq-date"
                  required
                  error={show("neededBy")}
                  helper={
                    eventDays !== undefined && eventDays >= 0
                      ? `${eventDays} day${eventDays === 1 ? "" : "s"} before the event`
                      : undefined
                  }
                >
                  <IsoDatePicker
                    id="rq-date"
                    value={r.neededBy}
                    onChange={(v) => patch({ neededBy: v })}
                  />
                </FormField>
              </div>
              {neededIn >= 0 && neededIn <= 2 && !show("neededBy") ? (
                <Callout tone="warning">
                  Needed in{" "}
                  {neededIn === 0
                    ? "less than a day"
                    : `${neededIn} day${neededIn === 1 ? "" : "s"}`}{" "}
                  — approvers usually take ~1 day.
                </Callout>
              ) : null}
              <FormField label="Linked to (optional)" htmlFor="rq-link">
                {event || property ? (
                  <div className="flex items-center gap-3 rounded-[12px] border border-line p-2">
                    <StockImage
                      src={imageFor(
                        event ? "events" : "properties",
                        (event ?? property)!.id,
                      )}
                      alt=""
                      ratio="16/9"
                      className="w-24 shrink-0 overflow-hidden rounded-[8px]"
                      sizes="96px"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {event?.name ?? property?.name}
                      </div>
                      <div className="text-xs text-ink-4">
                        {event
                          ? `${formatDate(event.startsAt, "medium")} · ${event.venue}`
                          : property?.district}
                      </div>
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Remove link"
                      onClick={() => patch({ link: undefined })}
                    >
                      <XIcon />
                    </Button>
                  </div>
                ) : (
                  <Combobox
                    id="rq-link"
                    placeholder="Search events or properties"
                    options={[
                      ...db.events
                        .filter(
                          (e) =>
                            e.startsAt.slice(0, 10) >= today() &&
                            e.status !== "cancelled",
                        )
                        .map((e) => ({
                          value: `event:${e.id}`,
                          label: e.name,
                          hint: `Event · ${formatDate(e.startsAt, "short")}`,
                        })),
                      ...db.properties.map((p) => ({
                        value: `property:${p.id}`,
                        label: p.name,
                        hint: "Property",
                      })),
                    ]}
                    onChange={(v) => {
                      const [type, id] = v.split(":");
                      if (type && id) patch({ link: { type, id } });
                    }}
                  />
                )}
              </FormField>
              <FormField
                label="Purpose"
                htmlFor="rq-purpose"
                required
                error={show("purpose")}
                helper={`${r.purpose.length}/200`}
              >
                <Textarea
                  id="rq-purpose"
                  maxLength={200}
                  value={r.purpose}
                  onChange={(e) => patch({ purpose: e.target.value })}
                  placeholder="What it buys and why it's needed now"
                  aria-invalid={!!show("purpose")}
                />
              </FormField>
            </div>
          </Panel>

          <Panel className={sec(2)}>
            <SectionHeading
              step={2}
              title="Items"
              aside={<span className="text-xs text-ink-4">Amounts in RWF</span>}
            />
            <div data-field="items" className="flex flex-col gap-2">
              <div className="hidden grid-cols-[minmax(0,1fr)_5rem_9rem_8rem_2.5rem] gap-2 px-1 text-xs font-medium text-ink-4 md:grid">
                <span>Description</span>
                <span>Qty</span>
                <span>Unit price</span>
                <span className="text-right">Total</span>
                <span />
              </div>
              {items.map((it, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[minmax(0,1fr)_2.5rem] gap-2 rounded-[12px] border border-line p-3 md:grid-cols-[minmax(0,1fr)_5rem_9rem_8rem_2.5rem] md:items-start md:border-0 md:p-0"
                >
                  <div className="max-md:col-span-1">
                    <Input
                      aria-label={`Item ${i + 1} description`}
                      placeholder="Description"
                      value={it.description}
                      onChange={(e) =>
                        setItem(i, { description: e.target.value })
                      }
                      aria-invalid={!!show(`items.${i}.description`)}
                    />
                    {show(`items.${i}.description`) ? (
                      <p className="mt-1 text-xs text-danger">
                        {show(`items.${i}.description`)}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove item ${i + 1}`}
                    disabled={items.length === 1}
                    onClick={() => removeItem(i)}
                    className="mt-1 justify-self-end md:hidden"
                  >
                    <Trash2Icon />
                  </Button>
                  <div className="max-md:col-span-2 max-md:grid max-md:grid-cols-[5rem_minmax(0,1fr)] max-md:gap-2 md:contents">
                    <div>
                      <Input
                        aria-label={`Item ${i + 1} quantity`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={it.qty}
                        onChange={(e) =>
                          setItem(i, {
                            qty: Math.max(
                              0,
                              Math.floor(Number(e.target.value) || 0),
                            ),
                          })
                        }
                        aria-invalid={!!show(`items.${i}.qty`)}
                      />
                      {show(`items.${i}.qty`) ? (
                        <p className="mt-1 text-xs text-danger">
                          {show(`items.${i}.qty`)}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <MoneyField
                        aria-label={`Item ${i + 1} unit price`}
                        value={it.unitPrice || null}
                        onChange={(v) => setItem(i, { unitPrice: v ?? 0 })}
                        aria-invalid={!!show(`items.${i}.unitPrice`)}
                      />
                      {show(`items.${i}.unitPrice`) ? (
                        <p className="mt-1 text-xs text-danger">
                          {show(`items.${i}.unitPrice`)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <Money
                    amount={it.qty * it.unitPrice}
                    className="font-medium max-md:col-span-2 max-md:text-right md:mt-2 md:text-right"
                  />
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove item ${i + 1}`}
                    disabled={items.length === 1}
                    onClick={() => removeItem(i)}
                    className="mt-1 justify-self-end max-md:hidden"
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              ))}
              {show("items") ? (
                <p className="text-xs text-danger">{show("items")}</p>
              ) : null}
              <div className="mt-1 flex items-center justify-between gap-3 border-t border-line pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-brand-ink"
                  onClick={() =>
                    patch({
                      items: [
                        ...items,
                        { description: "", qty: 1, unitPrice: 0 },
                      ],
                    })
                  }
                >
                  <PlusIcon /> Add item
                </Button>
                <span className="text-sm font-semibold">
                  Total <Money amount={total} unit className="ml-2" />
                </span>
              </div>
            </div>
          </Panel>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel className={sec(3)}>
              <SectionHeading step={3} title="Who gets paid?" />
              <div className="flex flex-col gap-4">
                <FormField
                  label="Payee"
                  htmlFor="rq-payee"
                  required
                  error={show("payee")}
                >
                  <Combobox
                    id="rq-payee"
                    value={r.payee.name || undefined}
                    placeholder="Search suppliers and payees"
                    options={payees.map((p) => ({
                      value: p.name,
                      label: p.name,
                      hint: p.tin ? `TIN ${p.tin}` : undefined,
                    }))}
                    onChange={(v) =>
                      patch({
                        payee: payees.find((p) => p.name === v) ?? { name: v },
                      })
                    }
                    onCreate={(text) => setNewPayee(text)}
                  />
                </FormField>
                {r.payee.name ? (
                  <p className="flex items-center gap-2 text-sm text-ink-3">
                    <LandmarkIcon
                      className="size-4 shrink-0 text-ink-4"
                      aria-hidden
                    />
                    {[
                      r.payee.bank,
                      r.payee.accountMasked,
                      r.payee.tin && `TIN ${r.payee.tin}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No bank details yet"}
                    {!r.payee.accountMasked ? (
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0"
                        onClick={() => setNewPayee(r.payee.name)}
                      >
                        Add details
                      </Button>
                    ) : null}
                  </p>
                ) : null}
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">
                    Payment preference
                  </span>
                  <SegmentedControl
                    aria-label="Payment preference"
                    value={r.payMethod ?? "bank"}
                    onChange={(v) => patch({ payMethod: v })}
                    segments={PAY}
                  />
                  <p className="text-xs text-ink-4">
                    {r.payMethod === "momo"
                      ? `Paid to the payee's MoMo number${r.payee.accountMasked ? ` (${r.payee.accountMasked})` : ""}.`
                      : r.payMethod === "cash"
                        ? "You'll be accountable for receipts and any unspent cash."
                        : "Finance pays by bank transfer to the account above."}
                  </p>
                </div>
              </div>
            </Panel>
            <Panel className={sec(4)}>
              <SectionHeading step={4} title="Quotes & files" />
              <div className="flex flex-col gap-3" data-field="quotes">
                <UploadDropzone
                  compact
                  accept="application/pdf,image/jpeg,image/png"
                  onReject={(f, why) =>
                    notify.error(
                      why.includes("size") || f.size > 10 * 1024 * 1024
                        ? "File too large (max 10 MB)."
                        : "Only PDF, JPG or PNG.",
                    )
                  }
                  onFiles={(files) =>
                    patch({
                      attachments: [
                        ...(r.attachments ?? []),
                        ...files.map((f) => ({
                          id: `${f.name}-${f.size}-${Date.now()}`,
                          name: f.name,
                          sizeBytes: f.size,
                        })),
                      ],
                    })
                  }
                />
                {(r.attachments ?? []).length ? (
                  <div className="divide-y divide-divider">
                    {r.attachments!.map((f) => (
                      <FileRow
                        key={f.id}
                        name={f.name}
                        size={f.sizeBytes}
                        aside={
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Remove ${f.name}`}
                            onClick={() =>
                              patch({
                                attachments: r.attachments!.filter(
                                  (x) => x.id !== f.id,
                                ),
                              })
                            }
                          >
                            <XIcon />
                          </Button>
                        }
                      />
                    ))}
                  </div>
                ) : null}
                {preview?.quotes ? (
                  <Callout
                    tone={
                      quotes >= preview.quotes
                        ? "success"
                        : show("quotes")
                          ? "danger"
                          : "warning"
                    }
                  >
                    {quotes >= preview.quotes ? (
                      <CheckIcon className="size-4 shrink-0" aria-hidden />
                    ) : (
                      <InfoIcon className="size-4 shrink-0" aria-hidden />
                    )}
                    {show("quotes") ??
                      `Requests over ${formatRWF(rule?.quotesAbove ?? 0, true)} need ${preview.quotes} quotes${quotes < preview.quotes ? ` — ${quotes} attached` : ""}.`}
                  </Callout>
                ) : (
                  <p className="text-xs text-ink-4">
                    Add the quote or invoice if you have one.
                  </p>
                )}
              </div>
            </Panel>
          </div>
          <div className={cn("lg:hidden", cur !== 5 && "max-md:hidden")}>
            {summary}
          </div>
        </div>
        <aside className="max-lg:hidden lg:sticky lg:top-24">{summary}</aside>
      </div>

      {/* Phone footer: Back / Next, then Submit on Review. */}
      <div className="fixed inset-x-0 bottom-(--bottom-nav) z-30 flex gap-2 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden [&>*]:flex-1">
        <Button
          variant="outline"
          disabled={cur === 1}
          onClick={() => setStep(cur - 1)}
        >
          <ArrowLeftIcon /> Back
        </Button>
        {cur < 5 ? (
          <Button onClick={() => setStep(cur + 1)}>
            {cur === 4 ? "Review" : "Next"}{" "}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        ) : (
          <Button onClick={submit} loading={busy} disabled={!online}>
            Submit <ArrowRightIcon data-icon="inline-end" />
          </Button>
        )}
      </div>

      <NewPayeeModal
        name={newPayee}
        onClose={() => setNewPayee(undefined)}
        onSave={(p) => patch({ payee: p })}
      />
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title={`Delete draft ${r.ref}?`}
        description="The draft and its files are removed. This can't be undone."
        confirmLabel="Delete draft"
        danger
        onConfirm={async () => {
          try {
            clearTimeout(timer.current);
            pending.current = {};
            await operationsApi.discardRequisitionDraft(r.ref);
            notify.info("Draft discarded");
            router.push("/requisitions?scope=mine");
          } catch (e) {
            notify.error("Couldn't discard the draft.", {
              description: errorText(e),
            });
          }
        }}
      />
      <ConfirmDialog
        open={overBudget !== undefined}
        onOpenChange={(o) => !o && setOverBudget(undefined)}
        title="This goes over budget"
        description={`It goes over budget line ${budget?.label} by ${formatRWF(overBudget ?? 0, true)}. Finance will see the overrun when they review it.`}
        confirmLabel="Submit anyway"
        loading={busy}
        onConfirm={() => {
          setOverBudget(undefined);
          void doSubmit();
        }}
      />
    </div>
  );
}

function PathRow({
  state,
  title,
  sub,
  asItem = true,
}: {
  state: "done" | "todo" | "skipped" | "after";
  title: string;
  sub?: ReactNode;
  asItem?: boolean;
}) {
  const body = (
    <div className="flex gap-3 py-1.5">
      <span
        aria-hidden
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2",
          state === "done" && "border-brand bg-brand text-white",
          state === "todo" && "border-brand bg-surface",
          state === "skipped" && "border-dashed border-line-strong bg-surface",
          state === "after" && "border-line bg-sunken",
        )}
      >
        {state === "done" ? (
          <CheckIcon className="size-3" strokeWidth={3} />
        ) : null}
      </span>
      <div className="min-w-0">
        <div
          className={cn(
            "text-sm",
            state === "skipped" || state === "after"
              ? "text-ink-4"
              : "font-medium text-ink",
          )}
        >
          {title}
          <span className="sr-only">
            {state === "done"
              ? " (done)"
              : state === "skipped"
                ? " (skipped)"
                : state === "after"
                  ? " (after approval, not an approval)"
                  : " (will approve)"}
          </span>
        </div>
        {sub ? <div className="text-xs text-ink-4">{sub}</div> : null}
      </div>
    </div>
  );
  return asItem ? <li>{body}</li> : body;
}

/** "+ New payee": name, TIN, bank, account and MoMo; marked "verification pending" until Finance checks. */
function NewPayeeModal({
  name,
  onClose,
  onSave,
}: {
  name?: string;
  onClose: () => void;
  onSave: (p: Requisition["payee"]) => void;
}) {
  return name !== undefined ? (
    <PayeeForm key={name} name={name} onClose={onClose} onSave={onSave} />
  ) : null;
}
function PayeeForm({
  name,
  onClose,
  onSave,
}: {
  name: string;
  onClose: () => void;
  onSave: (p: Requisition["payee"]) => void;
}) {
  const [v, setV] = useState({
    name,
    tin: "",
    bank: BANKS[0]!,
    account: "",
    momo: "",
  });
  const [touched, setTouched] = useState(false);
  const errors = {
    name: v.name.trim() ? undefined : "Enter the payee's name.",
    tin:
      !v.tin || /^\d{9}$/.test(v.tin.replace(/\s/g, ""))
        ? undefined
        : "TIN is 9 digits.",
    account:
      v.account.replace(/\D/g, "").length >= 4 ||
      v.momo.replace(/\D/g, "").length >= 10
        ? undefined
        : "Add a bank account or a MoMo number.",
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="New payee"
      description="Finance verifies new payees before paying them."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setTouched(true);
              if (Object.values(errors).some(Boolean)) return;
              const acct = v.account.replace(/\D/g, "");
              onSave({
                name: v.name.trim(),
                ...(v.tin && { tin: v.tin.replace(/\s/g, "") }),
                ...(acct
                  ? { bank: v.bank, accountMasked: `••${acct.slice(-4)}` }
                  : {
                      bank: "MTN MoMo",
                      accountMasked: `••${v.momo.replace(/\D/g, "").slice(-4)}`,
                    }),
              });
              notify.info("Payee added · verification pending");
              onClose();
            }}
          >
            Add payee
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Name"
          htmlFor="np-name"
          required
          error={touched ? errors.name : undefined}
        >
          <Input
            id="np-name"
            value={v.name}
            onChange={(e) => setV({ ...v, name: e.target.value })}
          />
        </FormField>
        <FormField
          label="TIN"
          htmlFor="np-tin"
          error={touched ? errors.tin : undefined}
        >
          <Input
            id="np-tin"
            inputMode="numeric"
            value={v.tin}
            onChange={(e) => setV({ ...v, tin: e.target.value })}
            placeholder="9 digits"
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Bank" htmlFor="np-bank">
            <Select
              value={v.bank}
              onValueChange={(b) => setV({ ...v, bank: b })}
            >
              <SelectTrigger id="np-bank" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BANKS.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="Account number"
            htmlFor="np-acc"
            error={touched ? errors.account : undefined}
          >
            <Input
              id="np-acc"
              inputMode="numeric"
              value={v.account}
              onChange={(e) => setV({ ...v, account: e.target.value })}
            />
          </FormField>
        </div>
        <FormField label="MoMo number (optional)" htmlFor="np-momo">
          <Input
            id="np-momo"
            inputMode="tel"
            value={v.momo}
            onChange={(e) => setV({ ...v, momo: e.target.value })}
            placeholder="078…"
          />
        </FormField>
      </div>
    </Modal>
  );
}
