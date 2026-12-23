"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertCircleIcon,
  BellIcon,
  CalendarClockIcon,
  ClockIcon,
  FileSignatureIcon,
  FileTextIcon,
  PenLineIcon,
  PlusIcon,
  RefreshCwIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { EmptyState, NoResultsState } from "@/components/blocks/states";
import { useCan } from "@/components/auth/session";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { InitialsSquare, PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { MoneyField } from "@/components/ui/money-field";
import { DateTile, ToggleRow } from "@/components/ui/rows";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { complianceApi, useQuery } from "@/data/api";
import { useCursorList } from "@/hooks/use-cursor-list";
import { contractErrors, type ContractInput } from "@/data/api/compliance";
import { addDays, daysBetween, today } from "@/data/clock";
import {
  CONTRACT_TAB,
  CONTRACT_TYPE_LABEL,
  type ContractState,
} from "@/data/selectors/compliance";
import type { Contract } from "@/domain/compliance";
import type { User } from "@/domain/people";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import {
  parseAsEnum,
  parseAsInteger,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";

type Row = {
  contract: Contract;
  state: ContractState;
  monthly: number | undefined;
  owner: User | undefined;
};
const TABS = [
  "all",
  "leases",
  "landlords",
  "suppliers",
  "venues",
  "sponsorships",
] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  all: "All",
  leases: "Leases",
  landlords: "Landlord agreements",
  suppliers: "Suppliers & services",
  venues: "Venues & events",
  sponsorships: "Sponsorships",
};
const STATES = [
  "active",
  "expiring",
  "awaiting",
  "expired",
  "ending",
  "archived",
] as const;
const STATE_LABEL: Record<(typeof STATES)[number], string> = {
  active: "Active",
  expiring: "Expiring",
  awaiting: "Awaiting signature",
  expired: "Expired",
  ending: "Set to end",
  archived: "Archived",
};
const DEPTS = [
  { value: "real-estate", label: "Real Estate" },
  { value: "events", label: "Events & Ticketing" },
  { value: "ecommerce", label: "E-commerce" },
  { value: "finance", label: "Finance" },
  { value: "admin", label: "Admin" },
];
const SPEC = {
  type: { ...parseAsEnum(TABS), default: "all" as (typeof TABS)[number] },
  status: { ...parseAsString, default: "" },
  dept: { ...parseAsString, default: "" },
  owner: { ...parseAsString, default: "" },
  q: { ...parseAsString, default: "" },
  page: { ...parseAsInteger, default: 1 },
};
const col = createColumnHelper<typeof dataTableFeatures, Row>();
const PAGE = 10;
const party = (c: Contract) => c.parties[c.parties.length - 1].name;
const matchState = (r: Row, s: (typeof STATES)[number]) =>
  s === "archived"
    ? !!r.contract.archivedAt
    : !r.contract.archivedAt &&
      (s === "awaiting"
        ? r.state === "draft" || r.state === "pending-approval"
        : s === "ending"
          ? !!r.contract.endingDecidedAt
          : s === "active"
            ? r.state === "active" || r.state === "expiring"
            : r.state === s);

/** Status as icon + word + colour, with the days sub-line. */
export function ContractStatusChip({
  contract,
  state,
}: {
  contract: Contract;
  state: ContractState;
}) {
  const left = contract.end ? daysBetween(today(), contract.end) : undefined;
  if (contract.archivedAt) return <Chip tone="neutral">Archived</Chip>;
  if (state === "expired")
    return (
      <Chip tone="danger">
        <AlertCircleIcon className="size-3" /> Expired{" "}
        {left !== undefined ? `${-left} d ago` : ""}
      </Chip>
    );
  if (contract.endingDecidedAt)
    return (
      <Chip tone="neutral">
        <ClockIcon className="size-3" /> Ends {formatDate(contract.end!)}
      </Chip>
    );
  if (state === "expiring")
    return (
      <Chip tone="warning">
        <ClockIcon className="size-3" /> Expires in {left} d
      </Chip>
    );
  if (state === "draft" || state === "pending-approval")
    return (
      <Chip tone="info">
        <PenLineIcon className="size-3" /> Awaiting signature
      </Chip>
    );
  if (state === "terminated") return <Chip tone="neutral">Terminated</Chip>;
  if (contract.autoRenew)
    return (
      <Chip tone="success">
        <RefreshCwIcon className="size-3" /> Auto-renews
      </Chip>
    );
  return <Chip tone="success">Active</Chip>;
}

export const valueText = (r: Pick<Row, "contract" | "monthly">) =>
  r.contract.category === "landlord-management" && !r.contract.value
    ? "Commission"
    : r.monthly
      ? `${formatRWF(r.monthly)} / month`
      : r.contract.value
        ? formatRWF(r.contract.value)
        : "—";

/** S50 contracts register (?type&status&dept&owner&q&page). */
export function ContractsRegister() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => complianceApi.listContracts(), []);
  const canCreate = useCan("contracts", "create");
  const [archiving, setArchiving] = useState<Contract>();
  const [owning, setOwning] = useState<Contract>();
  const d = data.data;
  const t = today();
  const live = (d?.rows ?? []).filter((r) => !r.contract.archivedAt);
  const needle = q.q.trim().toLowerCase();
  const base = (d?.rows ?? []).filter(
    (r) =>
      (q.status
        ? matchState(r, q.status as (typeof STATES)[number])
        : !r.contract.archivedAt) &&
      (!q.dept || r.contract.departmentId === q.dept) &&
      (!q.owner || r.contract.ownerId === q.owner) &&
      (!needle ||
        `${r.contract.ref} ${r.contract.title} ${party(r.contract)}`
          .toLowerCase()
          .includes(needle)),
  );
  const rows = base
    .filter(
      (r) => q.type === "all" || CONTRACT_TAB[r.contract.category] === q.type,
    )
    .sort((a, b) =>
      (a.contract.end ?? "9999").localeCompare(b.contract.end ?? "9999"),
    );
  const renewals = live
    .filter(
      (r) =>
        r.contract.end &&
        r.contract.end >= t &&
        r.contract.end <= addDays(t, 90) &&
        !r.contract.renewedById &&
        !r.contract.endingDecidedAt,
    )
    .sort((a, b) => a.contract.end!.localeCompare(b.contract.end!));
  const archive = async (c: Contract) => {
    try {
      await complianceApi.archiveContract(c.id);
      setArchiving(undefined);
      toastUndo(`${c.ref} archived`, () => complianceApi.restoreContract(c.id));
    } catch (e) {
      notify.error(`Couldn't archive ${c.ref}.`, { description: errorText(e) });
    }
  };
  const list = useCursorList(
    complianceApi.listContractsPage,
    {
      q: q.q || undefined,
      status: q.status || undefined,
      tab: q.type === "all" ? undefined : q.type,
      departmentId: q.dept || undefined,
      ownerId: q.owner || undefined,
    },
    PAGE,
  );
  const columns = col.columns([
    col.accessor((r) => r.contract.ref, {
      id: "ref",
      header: "Contract",
      cell: (c) => (
        <span className="font-mono text-[13px] whitespace-nowrap">
          {c.getValue()}
        </span>
      ),
    }),
    col.accessor((r) => party(r.contract), {
      id: "party",
      header: "Party",
      cell: (c) => (
        <span className="flex min-w-44 items-center gap-2.5">
          <InitialsSquare name={c.getValue()} />
          <span className="min-w-0">
            <span className="block truncate font-medium">{c.getValue()}</span>
            <span className="block truncate text-xs text-ink-4">
              {c.row.original.contract.title}
            </span>
          </span>
        </span>
      ),
    }),

    col.display({
      id: "dept",
      header: "Department",
      cell: (c) => (
        <DepartmentChip department={c.row.original.contract.departmentId} />
      ),
      meta: { hideBelow: "lg" },
    }),
    col.accessor((r) => r.monthly ?? r.contract.value, {
      id: "value",
      header: "Value",
      cell: (c) => (
        <span className="whitespace-nowrap tabular-nums">
          {valueText(c.row.original)}
        </span>
      ),
      meta: { numeric: true },
    }),
    col.accessor((r) => r.contract.end ?? "", {
      id: "term",
      header: "Term",
      cell: (c) => (
        <span className="text-xs whitespace-nowrap text-ink-3">
          {formatDate(c.row.original.contract.start, "medium")} –<br />
          {c.row.original.contract.end
            ? formatDate(c.row.original.contract.end, "medium")
            : "open-ended"}
        </span>
      ),
      meta: { hideBelow: "xl" },
    }),
    col.display({
      id: "status",
      header: "Status",
      cell: (c) => (
        <ContractStatusChip
          contract={c.row.original.contract}
          state={c.row.original.state}
        />
      ),
    }),
    col.display({
      id: "owner",
      header: "Owner",
      cell: (c) =>
        c.row.original.owner ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <PersonAvatar name={c.row.original.owner.name} size="sm" />
              </span>
            </TooltipTrigger>
            <TooltipContent>{c.row.original.owner.name}</TooltipContent>
          </Tooltip>
        ) : null,
      meta: { hideBelow: "lg" },
    }),
    col.display({
      id: "menu",
      header: () => <span className="sr-only">Actions</span>,
      cell: (c) => {
        const ct = c.row.original.contract;
        return (
          <span onClick={(e) => e.stopPropagation()}>
            <ActionMenu
              label={`Actions for ${ct.ref}`}
              items={[
                {
                  label: "Open",
                  onSelect: () => router.push(`/contracts/${ct.ref}`),
                },
                {
                  label: "Start renewal",
                  onSelect: () =>
                    router.push(`/contracts/${ct.ref}?renew=as-is`),
                  disabled: !!ct.renewedById || !ct.end,
                },
                {
                  label: "Duplicate",
                  onSelect: () =>
                    void complianceApi.duplicateContract(ct.id).then(
                      (x) => (
                        notify.success(`Draft ${x.ref} created from ${ct.ref}`),
                        router.push(`/contracts/${x.ref}`)
                      ),
                      (e) =>
                        notify.error("Couldn't duplicate.", {
                          description: errorText(e),
                        }),
                    ),
                },
                { label: "Change owner", onSelect: () => setOwning(ct) },
                "separator",
                ct.archivedAt
                  ? {
                      label: "Restore",
                      onSelect: () =>
                        void complianceApi
                          .restoreContract(ct.id)
                          .then(() => notify.success(`${ct.ref} restored`)),
                    }
                  : {
                      label: "Archive",
                      danger: true,
                      onSelect: () => setArchiving(ct),
                    },
              ]}
            />
          </span>
        );
      },
    }),
  ]);
  return (
    <ListPage
      title="Contracts"
      description={
        d
          ? `${live.length} contracts · ${new Set(live.map((r) => r.contract.departmentId)).size} departments`
          : undefined
      }
      error={data.error && !d ? data.error : undefined}
      onRetry={data.retry}
      actions={
        canCreate ? (
          <Button asChild className="max-md:hidden">
            <Link href="/contracts/new">
              <PlusIcon /> New contract
            </Link>
          </Button>
        ) : null
      }
      banner={
        d?.scope ? (
          <Callout tone="info" className="text-sm">
            Showing {DEPTS.find((x) => x.value === d.scope)?.label ?? d.scope}{" "}
            contracts only.
          </Callout>
        ) : undefined
      }
      kpis={
        <KpiRow className="max-sm:grid-cols-2">
          <KpiCard
            label="Active"
            icon={<FileTextIcon />}
            value={d ? d.kpis.active : "—"}
            href="/contracts?status=active"
          />
          <KpiCard
            label="Expiring in 90 days"
            icon={<ClockIcon />}
            value={d ? d.kpis.expiring : "—"}
            tone={d?.kpis.expiring ? "warning" : undefined}
            href="/contracts?status=expiring"
          />
          <KpiCard
            label="Awaiting signature"
            icon={<PenLineIcon />}
            value={d ? d.kpis.awaiting : "—"}
            href="/contracts?status=awaiting"
          />
          <KpiCard
            label="Expired – needs action"
            icon={<AlertCircleIcon />}
            value={d ? d.kpis.expired : "—"}
            tone={d?.kpis.expired ? "danger" : undefined}
            href="/contracts?status=expired"
          />
        </KpiRow>
      }
    >
      <div className="grid gap-5 xl:grid-cols-12">
        <Panel
          className="min-w-0 xl:col-span-8"
          title="Contracts register"
          icon={<FileSignatureIcon />}
        >
          <div className="flex flex-col gap-3">
            <ListToolbar
              search={{
                value: q.q,
                onChange: (v) => setQ({ q: v, page: 1 }),
                placeholder: "Search contracts, parties…",
              }}
              chips={{
                label: "Contract type",
                options: TABS.map((v) => ({
                  value: v,
                  label: TAB_LABEL[v],
                  count: base.filter(
                    (r) =>
                      v === "all" || CONTRACT_TAB[r.contract.category] === v,
                  ).length,
                })),
                value: q.type,
                onChange: (v) => setQ({ type: v, page: 1 }),
              }}
              filters={[
                {
                  key: "department",
                  label: "Department",
                  options: DEPTS,
                  value: q.dept ? [q.dept] : [],
                  onChange: (v) => setQ({ dept: v.at(-1) ?? "", page: 1 }),
                },
                {
                  key: "status",
                  label: "Status",
                  options: STATES.map((s) => ({
                    value: s,
                    label: STATE_LABEL[s],
                  })),
                  value: q.status ? [q.status] : [],
                  onChange: (v) =>
                    setQ({
                      status: v.at(-1) ?? "",
                      page: 1,
                    }),
                },
                {
                  key: "owner",
                  label: "Owner",
                  options: [
                    ...new Map(
                      (d?.rows ?? [])
                        .filter((r) => r.owner)
                        .map((r) => [r.owner!.id, r.owner!.name]),
                    ).entries(),
                  ].map(([value, label]) => ({ value, label })),
                  value: q.owner ? [q.owner] : [],
                  onChange: (v) => setQ({ owner: v.at(-1) ?? "", page: 1 }),
                },
              ]}
              exportMenu={
                <ExportMenu
                  title="Contracts"
                  module="contracts"
                  noun="contracts"
                  rows={rows}
                  columns={[
                    { header: "Ref", value: (r) => r.contract.ref },
                    { header: "Title", value: (r) => r.contract.title },
                    { header: "Party", value: (r) => party(r.contract) },
                    {
                      header: "Type",
                      value: (r) => CONTRACT_TYPE_LABEL[r.contract.category],
                    },
                    {
                      header: "Department",
                      value: (r) => r.contract.departmentId,
                    },
                    { header: "Monthly", value: (r) => r.monthly ?? "" },
                    { header: "Total value", value: (r) => r.contract.value },
                    { header: "Start", value: (r) => r.contract.start },
                    { header: "End", value: (r) => r.contract.end ?? "" },
                    { header: "Status", value: (r) => r.state },
                    { header: "Owner", value: (r) => r.owner?.name ?? "" },
                  ]}
                />
              }
              resultCount={rows.length}
              noun="contracts"
            />
            <DataTable
              views="contracts"
              exportName="Contracts"
              {...list.table}
              columns={columns}
              getRowId={(r) => r.contract.id}
              skeletonRows={8}
              rowTone={(r) =>
                r.state === "expired" && !r.contract.archivedAt
                  ? "danger"
                  : undefined
              }
              onRowClick={(r) => router.push(`/contracts/${r.contract.ref}`)}
              empty={
                live.length ? (
                  <NoResultsState
                    icon={<FileTextIcon />}
                    title="No contracts match these filters"
                    onClear={() =>
                      setQ({
                        type: "all",
                        status: "",
                        dept: "",
                        owner: "",
                        q: "",
                        page: 1,
                      })
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<FileTextIcon />}
                    title="No contracts yet"
                    description="Add your first lease, supplier or venue agreement."
                    action={
                      canCreate ? (
                        <Button asChild>
                          <Link href="/contracts/new">New contract</Link>
                        </Button>
                      ) : undefined
                    }
                  />
                )
              }
              mobileCard={(r) => (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px]">
                      {r.contract.ref}
                    </span>
                    <ContractStatusChip contract={r.contract} state={r.state} />
                  </div>
                  <p className="font-medium">{party(r.contract)}</p>
                  <p className="text-xs text-ink-4">{r.contract.title}</p>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="tabular-nums">{valueText(r)}</span>
                    <DepartmentChip department={r.contract.departmentId} />
                  </div>
                </div>
              )}
            />
          </div>
        </Panel>
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-4 max-xl:grid max-xl:md:grid-cols-2">
          <Panel title="Renewals · next 90 days" icon={<CalendarClockIcon />}>
            {renewals.length === 0 ? (
              <p className="py-4 text-sm text-ink-4">
                Nothing expires in the next 90 days.
              </p>
            ) : (
              <ul className="divide-y divide-divider">
                {renewals.slice(0, 6).map((r) => {
                  const days = daysBetween(t, r.contract.end!);
                  return (
                    <li key={r.contract.id}>
                      <DateTile
                        date={new Date(`${r.contract.end}T12:00:00+02:00`)}
                        title={
                          <Link
                            href={`/contracts/${r.contract.ref}`}
                            className="hover:underline"
                          >
                            {party(r.contract)}
                          </Link>
                        }
                        meta={r.contract.title}
                        aside={
                          <span className="flex flex-col items-end gap-1.5">
                            <Chip tone={days <= 30 ? "warning" : "neutral"}>
                              {days} days
                            </Chip>
                            <Button size="sm" variant="outline" asChild>
                              <Link
                                href={`/contracts/${r.contract.ref}?renew=as-is`}
                              >
                                Start renewal
                              </Link>
                            </Button>
                          </span>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <ContractAlerts />
        </div>
      </div>
      {canCreate ? (
        <div className="fixed inset-x-0 bottom-(--bottom-nav) z-30 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <Button className="w-full" asChild>
            <Link href="/contracts/new">
              <PlusIcon /> New contract
            </Link>
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={!!archiving}
        onOpenChange={(o) => !o && setArchiving(undefined)}
        title={`Archive ${archiving?.ref}?`}
        description="It stays searchable but leaves the register."
        confirmLabel="Archive"
        danger
        onConfirm={() => archiving && archive(archiving)}
      />
      <ChangeOwnerModal
        contract={owning}
        users={d?.users ?? []}
        onOpenChange={(o) => !o && setOwning(undefined)}
      />
    </ListPage>
  );
}

const ALERTS_KEY = "pec:contract-alerts";
/** Alert toggles. shortcut: device-only (localStorage), move to settings on pec_server. */
function ContractAlerts() {
  const [v, setV] = useState<{ expiry: boolean; money: boolean }>(() => {
    try {
      return {
        expiry: true,
        money: true,
        ...JSON.parse(globalThis.localStorage?.getItem(ALERTS_KEY) ?? "{}"),
      };
    } catch {
      return { expiry: true, money: true };
    }
  });
  const set = (k: keyof typeof v) => (on: boolean) => {
    const next = { ...v, [k]: on };
    setV(next);
    localStorage.setItem(ALERTS_KEY, JSON.stringify(next));
    notify.success("Saved");
  };
  return (
    <Panel title="Alerts" icon={<BellIcon />}>
      <div className="flex flex-col gap-1">
        <ToggleRow
          id="ct-expiry"
          label="Remind owner 90, 60 and 30 days before expiry"
          checked={v.expiry}
          onCheckedChange={set("expiry")}
        />
        <ToggleRow
          id="ct-money"
          label="Tell Finance when a contract with money is signed"
          checked={v.money}
          onCheckedChange={set("money")}
        />
        <Callout tone="info" className="mt-2">
          Contracts link to invoices, bills and payments so Finance can see what
          each one costs.
        </Callout>
      </div>
    </Panel>
  );
}

export function ChangeOwnerModal({
  contract,
  users,
  onOpenChange,
}: {
  contract: Contract | undefined;
  users: User[];
  onOpenChange: (o: boolean) => void;
}) {
  const [owner, setOwner] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!contract) return;
    setBusy(true);
    try {
      const name = await complianceApi.changeContractOwner(contract.id, owner);
      notify.success(`Owner changed to ${name}`);
      onOpenChange(false);
    } catch (e) {
      notify.error("Couldn't change the owner.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={!!contract}
      onOpenChange={onOpenChange}
      title={`Change owner of ${contract?.ref ?? ""}`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!owner || busy} onClick={save}>
            Change owner
          </Button>
        </>
      }
    >
      <FormField label="New owner" required>
        <SimpleSelect
          value={owner}
          onChange={setOwner}
          placeholder="Pick a person"
          options={users
            .filter((u) => u.id !== contract?.ownerId)
            .map((u) => ({ value: u.id, label: u.name }))}
          aria-label="New owner"
        />
      </FormField>
    </Modal>
  );
}

const CATEGORIES = Object.entries(CONTRACT_TYPE_LABEL).map(
  ([value, label]) => ({ value: value as Contract["category"], label }),
);
/** New contract form page (draft until signed). */
export function NewContractPage() {
  const router = useRouter();
  const users = useQuery(
    () => complianceApi.listContracts().then((r) => r.users),
    [],
  );
  const [f, setF] = useState<ContractInput>({
    title: "",
    category: "supplier",
    party: "",
    departmentId: "real-estate",
    ownerId: "",
    start: today(),
    end: addDays(today(), 364),
    value: 0,
    paymentTerms: "Monthly bill, pay within 7 days",
    noticeDays: 30,
    scope: "",
  });
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = contractErrors(f);
  const err = (k: keyof ContractInput) => (shown ? errors[k] : undefined);
  const save = async () => {
    setShown(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      const c = await complianceApi.createContract(f);
      notify.success(
        `Draft ${c.ref} created`,
        c.status === "pending-approval"
          ? "It's above the contract limit, so it was sent for approval. Sign it once approved."
          : "Upload the signed copy when both sides have signed.",
      );
      router.push(`/contracts/${c.ref}`);
    } catch (e) {
      notify.error("Couldn't create the contract.", {
        description: errorText(e),
      });
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 max-md:pb-20">
      <div>
        <Link href="/contracts" className="text-sm text-ink-3 hover:text-ink">
          ← Contracts
        </Link>
        <h1 className="mt-2 text-[24px] font-semibold md:text-[30px]">
          New contract
        </h1>
        <p className="text-sm text-ink-3">
          Saved as a draft until both sides sign.
        </p>
      </div>
      <Panel>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            label="Title"
            htmlFor="ct-title"
            required
            error={err("title")}
            className="md:col-span-2"
          >
            <Input
              id="ct-title"
              value={f.title}
              placeholder="Monthly cleaning – PEC Plaza"
              onChange={(e) => setF({ ...f, title: e.target.value })}
            />
          </FormField>
          <FormField
            label="Other party"
            htmlFor="ct-party"
            required
            error={err("party")}
          >
            <Input
              id="ct-party"
              value={f.party}
              placeholder="Kigali Clean Services Ltd"
              onChange={(e) => setF({ ...f, party: e.target.value })}
            />
          </FormField>
          <FormField label="Type" required>
            <SimpleSelect
              value={f.category}
              onChange={(v) => setF({ ...f, category: v })}
              options={CATEGORIES}
              aria-label="Type"
            />
          </FormField>
          <FormField label="Department" required>
            <SimpleSelect
              value={f.departmentId}
              onChange={(v) =>
                setF({ ...f, departmentId: v as Contract["departmentId"] })
              }
              options={DEPTS}
              aria-label="Department"
            />
          </FormField>
          <FormField label="Owner" required error={err("ownerId")}>
            <SimpleSelect
              value={f.ownerId}
              onChange={(v) => setF({ ...f, ownerId: v })}
              placeholder="Who looks after it"
              options={(users.data ?? []).map((u) => ({
                value: u.id,
                label: u.name,
              }))}
              aria-label="Owner"
              invalid={!!err("ownerId")}
            />
          </FormField>
          <FormField label="Start" required error={err("start")}>
            <IsoDatePicker
              value={f.start}
              onChange={(v) => setF({ ...f, start: v })}
            />
          </FormField>
          <FormField
            label="End"
            error={err("end")}
            helper="Leave empty for open-ended"
          >
            <IsoDatePicker
              value={f.end}
              onChange={(v) => setF({ ...f, end: v })}
            />
          </FormField>
          <FormField
            label="Total value incl. VAT (RWF)"
            required
            error={err("value")}
            helper="0 for commission-only agreements"
          >
            <MoneyField
              value={f.value}
              onChange={(v) => setF({ ...f, value: v ?? 0 })}
              aria-label="Total value"
            />
          </FormField>
          <FormField
            label="Notice period (days)"
            htmlFor="ct-notice"
            required
            error={err("noticeDays")}
          >
            <Input
              id="ct-notice"
              inputMode="numeric"
              value={String(f.noticeDays)}
              onChange={(e) =>
                setF({
                  ...f,
                  noticeDays: Number(e.target.value.replace(/\D/g, "")) || 0,
                })
              }
            />
          </FormField>
          <FormField
            label="Payment terms"
            htmlFor="ct-terms"
            required
            error={err("paymentTerms")}
            className="md:col-span-2"
          >
            <Input
              id="ct-terms"
              value={f.paymentTerms}
              onChange={(e) => setF({ ...f, paymentTerms: e.target.value })}
            />
          </FormField>
          <FormField label="Scope" htmlFor="ct-scope" className="md:col-span-2">
            <Textarea
              id="ct-scope"
              rows={3}
              value={f.scope}
              onChange={(e) => setF({ ...f, scope: e.target.value })}
            />
          </FormField>
        </div>
      </Panel>
      <div className="flex justify-end gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-(--bottom-nav) max-md:z-30 max-md:border-t max-md:border-line max-md:bg-surface max-md:px-4 max-md:py-3 max-md:[&>*]:flex-1">
        <Button variant="outline" asChild>
          <Link href="/contracts">Cancel</Link>
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Create draft"}
        </Button>
      </div>
    </div>
  );
}
