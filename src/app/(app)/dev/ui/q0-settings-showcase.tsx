"use client";

import {
  BookOpenIcon,
  Building2Icon,
  CalendarIcon,
  CloudDownloadIcon,
  HashIcon,
  KeyRoundIcon,
  LandmarkIcon,
  ListIcon,
  MonitorIcon,
  PercentIcon,
  PlugIcon,
  ShieldCheckIcon,
  UploadIcon,
  UserCogIcon,
  UsersIcon,
  WalletIcon,
  WorkflowIcon,
  BellIcon,
  CalendarClockIcon,
  LaptopIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  DiscardChangesDialog,
  UnsavedChangesBar,
} from "@/components/blocks/bars";
import { Panel } from "@/components/blocks/cards";
import {
  DateRangeField,
  LogoUploader,
  NumberPatternPreview,
  OutOfOfficeCard,
  ProfileNav,
  SessionItem,
  SessionList,
  SettingRow,
  SettingsNav,
  SettingsNavItem,
  VerifiedField,
  type SessionInfo,
  type SettingsNavEntry,
  type SettingsNavGroup,
  type VerifyStatus,
} from "@/components/blocks/settings";
import {
  InlineAddRow,
  StepHeading,
  StepRail,
  type RailStep,
} from "@/components/blocks/steps";
import { FocusTopBar, SetupLayout } from "@/components/shell/focus-layout";
import { ProfileLayout, SettingsLayout } from "@/components/shell/layouts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChangedMarker, LockedInput } from "@/components/ui/field-state";
import { FormField } from "@/components/ui/form-field";
import { StatusCircle } from "@/components/ui/indicators";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { MoneyField } from "@/components/ui/money-field";
import { useDirtyForm } from "@/hooks/use-dirty-form";
import type { NumberPattern } from "@/lib/number-pattern";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-4 border-b border-line pb-2 text-lg font-semibold">
        {title}
      </h2>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}
const Label = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 text-xs font-semibold tracking-wider text-ink-4 uppercase">
    {children}
  </p>
);

export const SETTINGS_GROUPS_DEMO: SettingsNavGroup[] = [
  {
    title: "Company",
    items: [
      {
        href: "#company",
        label: "Company profile",
        icon: Building2Icon,
        hint: "Name, TIN, logo, address",
      },
      {
        href: "#departments",
        label: "Departments",
        icon: UsersIcon,
        hint: "4 departments + Admin",
      },
      {
        href: "#fiscal",
        label: "Fiscal year & periods",
        icon: CalendarIcon,
        hint: "Jan–Dec · books closed to 30 Nov",
      },
    ],
  },
  {
    title: "Money",
    items: [
      {
        href: "#coa",
        label: "Chart of accounts",
        icon: BookOpenIcon,
        hint: "64 accounts",
      },
      {
        href: "#channels",
        label: "Payment channels",
        icon: WalletIcon,
        hint: "BK, Equity, MTN MoMo, Airtel",
      },
      {
        href: "#taxes",
        label: "Taxes",
        icon: PercentIcon,
        hint: "VAT 18%, PAYE, WHT 15%, RSSB",
      },
      {
        href: "#numbering",
        label: "Document numbering",
        icon: HashIcon,
        hint: "INV-2026-0001 …",
      },
    ],
  },
  {
    title: "Workflow",
    items: [
      {
        href: "#rules",
        label: "Approval rules",
        icon: WorkflowIcon,
        hint: "4 flows",
      },
      {
        href: "#notif",
        label: "Notifications",
        icon: BellIcon,
        hint: "Email + in-app",
      },
    ],
  },
  {
    title: "People",
    items: [
      { href: "#users", label: "Users", icon: UserCogIcon, hint: "18 people" },
      {
        href: "#roles",
        label: "Roles & permissions",
        icon: ShieldCheckIcon,
        hint: "8 roles",
      },
    ],
  },
  {
    title: "Data",
    items: [
      {
        href: "#import",
        label: "Import data",
        icon: UploadIcon,
        hint: "CSV / Excel",
      },
      {
        href: "#integrations",
        label: "Integrations",
        icon: PlugIcon,
        hint: "EBM, bank feed, MoMo",
        badge: <Badge variant="success">2 connected</Badge>,
      },
      {
        href: "#backups",
        label: "Backups & export",
        icon: CloudDownloadIcon,
        hint: "Last backup 03:00 today",
      },
    ],
  },
];

const PROFILE_ITEMS: SettingsNavEntry[] = [
  { href: "#profile", label: "Profile & security", icon: ShieldCheckIcon },
  { href: "#notifications", label: "Notifications", icon: BellIcon },
  {
    href: "#ooo",
    label: "Out of office",
    icon: CalendarClockIcon,
    badge: <Badge variant="warning">Set</Badge>,
  },
  { href: "#display", label: "Display", icon: MonitorIcon },
  { href: "#activity", label: "My activity", icon: ListIcon },
];
const DIANE = {
  name: "Diane Kamanzi",
  role: "Finance Manager",
  department: "Finance",
  email: "diane@pec.rw",
};

const SESSIONS: SessionInfo[] = [
  {
    id: "s1",
    device: "laptop",
    name: "Chrome on Windows",
    place: "Kigali, RW",
    ip: "197.243.xx.xx",
    lastSeen: "now",
    current: true,
  },
  {
    id: "s2",
    device: "phone",
    name: "Safari on iPhone",
    place: "Kigali, RW",
    ip: "41.186.xx.xx",
    lastSeen: "2 h ago",
    trusted: true,
  },
  {
    id: "s3",
    device: "desktop",
    name: "Edge on Windows",
    place: "Huye, RW",
    ip: "105.178.xx.xx",
    lastSeen: "9 days ago",
  },
];

const stepsAt = (current: number, skipped: number[] = []): RailStep[] =>
  [
    ["company", "Company", "PEC Ltd · TIN 102 345 678"],
    [
      "departments",
      "Departments",
      "Real Estate, Events & Ticketing, E-commerce, Admin",
    ],
    ["money", "Money", "Bank accounts and mobile money"],
    ["taxes", "Taxes", "VAT, PAYE, WHT, RSSB"],
    ["approvals", "Approvals", "Who approves what"],
    ["invite", "Invite people", "Add your team"],
  ].map(([id, label, summary], i) => ({
    id: id!,
    label: label!,
    summary,
    href: `#step-${id}`,
    state: skipped.includes(i)
      ? "skipped"
      : i < current
        ? "done"
        : i === current
          ? "current"
          : "upcoming",
  }));

const TODAY = "2026-12-22";

export function Q0SettingsShowcase() {
  return (
    <div className="flex flex-col gap-12">
      <Atoms />
      <Molecules />
      <Organisms />
      <Layouts />
    </div>
  );
}

function Atoms() {
  return (
    <Section id="q0-atoms" title="Q0 · Settings atoms">
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <Label>LockedInput</Label>
          <div className="flex flex-col gap-4">
            <FormField label="Country" htmlFor="q0-country">
              <LockedInput id="q0-country" value="Rwanda" />
            </FormField>
            <FormField label="Work email" htmlFor="q0-email">
              <LockedInput
                id="q0-email"
                value="diane@pec.rw"
                why="Ask an admin to change"
              />
            </FormField>
            <FormField label="Reports to" htmlFor="q0-reports">
              <LockedInput
                id="q0-reports"
                value="Patrick Nshuti · CEO"
                why="Set by system admin"
              />
            </FormField>
          </div>
        </div>
        <div>
          <Label>ChangedMarker</Label>
          <div className="flex flex-col gap-4">
            <div className="flex gap-3">
              <ChangedMarker />
              <ChangedMarker was="+250 788 300 100" />
            </div>
            <FormField label="Phone" htmlFor="q0-phone">
              <InputGroup>
                <InputGroupInput
                  id="q0-phone"
                  defaultValue="+250 788 300 120"
                />
                <InputGroupAddon align="inline-end">
                  <ChangedMarker was="+250 788 300 100" />
                </InputGroupAddon>
              </InputGroup>
            </FormField>
          </div>
          <Label>StatusCircle (all states)</Label>
          <div className="flex flex-wrap gap-4 text-xs text-ink-3">
            {(
              [
                "done",
                "progress",
                "todo",
                "blocked",
                "locked",
                "skipped",
              ] as const
            ).map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <StatusCircle state={s} /> {s}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}

function Molecules() {
  const [tin, setTin] = useState("102345678");
  const [logo, setLogo] = useState<string>();
  const [pattern, setPattern] = useState<NumberPattern>({
    prefix: "INV",
    sep: "-",
    year: "YYYY",
    pad: 4,
  });
  const [range, setRange] = useState<{ from?: string; to?: string }>({
    from: "2026-12-24",
    to: "2027-01-02",
  });
  const [bad, setBad] = useState<{ from?: string; to?: string }>({
    from: "2026-12-24",
    to: "2026-12-20",
  });
  const [rows, setRows] = useState<string[]>(["Bank of Kigali – Main"]);
  const [name, setName] = useState("");
  useEffect(() => () => (logo ? URL.revokeObjectURL(logo) : undefined), [logo]);
  return (
    <Section id="q0-molecules" title="Q0 · Settings molecules">
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <Label>SettingsNavItem — default · active · badge · no hint</Label>
          <div className="flex max-w-xs flex-col gap-0.5 rounded-card border border-line bg-surface p-2">
            <SettingsNavItem
              href="#a"
              icon={Building2Icon}
              label="Company profile"
              hint="Name, TIN, logo, address"
              active
            />
            <SettingsNavItem
              href="#b"
              icon={UsersIcon}
              label="Departments"
              hint="4 departments + Admin"
            />
            <SettingsNavItem
              href="#c"
              icon={PlugIcon}
              label="Integrations"
              hint="EBM, bank feed, MoMo"
              badge={<Badge variant="success">2 connected</Badge>}
            />
            <SettingsNavItem
              href="#d"
              icon={CalendarClockIcon}
              label="Out of office"
              badge={<Badge variant="warning">Set</Badge>}
            />
          </div>
        </div>
        <div>
          <Label>SettingRow</Label>
          <Panel>
            <SettingRow
              icon={<KeyRoundIcon />}
              title="Password"
              meta="changed 42 days ago"
              action={
                <Button size="sm" variant="outline">
                  Change password
                </Button>
              }
            />
            <SettingRow
              icon={<ShieldCheckIcon />}
              title="2-step verification"
              meta="Authenticator app"
              status={<Badge variant="success">On</Badge>}
              action={
                <Button size="sm" variant="link" className="px-0">
                  Show backup codes (8 left)
                </Button>
              }
            />
            <SettingRow
              icon={<LaptopIcon />}
              title="Trusted devices"
              meta="2 trusted devices"
              action={
                <Button size="sm" variant="link" className="px-0">
                  Manage
                </Button>
              }
            />
            <SettingRow
              icon={<ShieldCheckIcon />}
              title="2-step verification"
              status={<Badge variant="warning">Off</Badge>}
              action={<Button size="sm">Turn on</Button>}
            />
          </Panel>
        </div>
        <div>
          <Label>
            SessionItem — current · trusted · sign out · signing out
          </Label>
          <Panel>
            <ul>
              <SessionItem session={SESSIONS[0]!} />
              <SessionItem session={SESSIONS[1]!} onSignOut={() => {}} />
              <SessionItem
                session={SESSIONS[2]!}
                onSignOut={() => {}}
                signingOut
              />
            </ul>
          </Panel>
        </div>
        <div>
          <Label>VerifiedField — idle · checking · verified · failed</Label>
          <div className="flex flex-col gap-3">
            {(["idle", "checking", "verified", "failed"] as VerifyStatus[]).map(
              (s) => (
                <FormField
                  key={s}
                  label={`TIN (RRA) · ${s}`}
                  htmlFor={`q0-tin-${s}`}
                  error={
                    s === "failed"
                      ? "We couldn't find this TIN. Check it, or save anyway."
                      : undefined
                  }
                >
                  <VerifiedField
                    id={`q0-tin-${s}`}
                    status={s}
                    value={tin}
                    onChange={(e) => setTin(e.target.value)}
                    inputMode="numeric"
                  />
                </FormField>
              ),
            )}
          </div>
        </div>
        <div>
          <Label>LogoUploader — empty · with logo · disabled</Label>
          <div className="flex flex-col gap-4">
            <LogoUploader
              src={logo}
              onChange={(f) => setLogo(f ? URL.createObjectURL(f) : undefined)}
              onReject={(r) => toast.error(r)}
            />
            <LogoUploader src="/favicon.ico" onChange={() => {}} disabled />
          </div>
        </div>
        <div>
          <Label>NumberPatternPreview (live)</Label>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <FormField label="Prefix" htmlFor="q0-prefix">
                <Input
                  id="q0-prefix"
                  value={pattern.prefix}
                  onChange={(e) =>
                    setPattern({ ...pattern, prefix: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Separator" htmlFor="q0-sep">
                <Input
                  id="q0-sep"
                  value={pattern.sep}
                  maxLength={1}
                  onChange={(e) =>
                    setPattern({
                      ...pattern,
                      sep: (["-", "/"].includes(e.target.value)
                        ? e.target.value
                        : "") as NumberPattern["sep"],
                    })
                  }
                />
              </FormField>
              <FormField label="Year" htmlFor="q0-year">
                <Input
                  id="q0-year"
                  value={pattern.year}
                  onChange={(e) => {
                    const v = e.target.value.toUpperCase();
                    setPattern({
                      ...pattern,
                      year: v === "YY" || v === "YYYY" ? v : "none",
                    });
                  }}
                />
              </FormField>
              <FormField label="Digits" htmlFor="q0-pad">
                <Input
                  id="q0-pad"
                  type="number"
                  min={1}
                  max={8}
                  value={pattern.pad}
                  onChange={(e) =>
                    setPattern({ ...pattern, pad: Number(e.target.value) || 1 })
                  }
                />
              </FormField>
            </div>
            <NumberPatternPreview pattern={pattern} next={119} year={2026} />
            <NumberPatternPreview
              pattern={{ prefix: "PV", sep: "/", year: "YY", pad: 4 }}
              next={10000}
              year={2026}
            />
            <NumberPatternPreview
              pattern={{ prefix: "TKT", sep: "", year: "none", pad: 6 }}
              next={42}
              year={2026}
            />
          </div>
        </div>
        <div className="@container">
          <Label>DateRangeField — valid · end before start</Label>
          <div className="flex flex-col gap-4">
            <DateRangeField
              from={range.from}
              to={range.to}
              min={TODAY}
              onChange={setRange}
            />
            <DateRangeField from={bad.from} to={bad.to} onChange={setBad} />
          </div>
        </div>
        <div>
          <Label>StepHeading</Label>
          <StepHeading
            eyebrow="Step 3 · Money"
            title="Where does your money live?"
            description="Add the accounts PEC should track. You can connect bank feeds later."
          />
        </div>
      </div>
      <div>
        <Label>InlineAddRow — empty (Add disabled) · filled</Label>
        <ul className="mb-3 text-sm text-ink-3">
          {rows.map((r) => (
            <li key={r} className="flex items-center gap-2">
              <LandmarkIcon className="size-4" /> {r}
            </li>
          ))}
        </ul>
        <InlineAddRow
          label="Add an account"
          canAdd={name.trim().length > 1}
          onAdd={() => {
            setRows([...rows, name.trim()]);
            setName("");
          }}
        >
          <FormField label="Account name" htmlFor="q0-acc">
            <Input
              id="q0-acc"
              value={name}
              placeholder="Airtel Money merchant"
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>
          <FormField label="Number" htmlFor="q0-num">
            <Input id="q0-num" placeholder="07X XXX XXXX" />
          </FormField>
          <FormField label="Opening balance" htmlFor="q0-open">
            <MoneyField id="q0-open" value={0} onChange={() => {}} />
          </FormField>
          <FormField label="As of" htmlFor="q0-asof">
            <LockedInput id="q0-asof" value="01 Jan 2026" />
          </FormField>
        </InlineAddRow>
      </div>
    </Section>
  );
}

function Organisms() {
  const form = useDirtyForm(
    {
      legalName: "PEC Ltd",
      phone: "+250 788 300 100",
      email: "finance@pec.rw",
    },
    { legalName: "Legal name", phone: "Phone number", email: "Email" },
  );
  const [saving, setSaving] = useState(false);
  const [sessions, setSessions] = useState(SESSIONS);
  return (
    <Section id="q0-organisms" title="Q0 · Settings organisms">
      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div>
          <Label>SettingsNav (Select below lg)</Label>
          <SettingsNav groups={SETTINGS_GROUPS_DEMO} activeHref="#company" />
        </div>
        <div className="flex flex-col gap-4">
          <Label>
            UnsavedChangesBar (inline) + useDirtyForm — edit a field
          </Label>
          <UnsavedChangesBar
            variant="inline"
            show={form.dirty}
            summary={form.summary}
            saving={saving}
            onDiscard={form.reset}
            onSave={() => {
              setSaving(true);
              setTimeout(() => {
                setSaving(false);
                form.commit();
                toast.success("Company profile saved");
              }, 600);
            }}
          />
          <Panel title="Contact">
            <div className="grid gap-4 @lg:grid-cols-2">
              {(["legalName", "email", "phone"] as const).map((k) => (
                <FormField
                  key={k}
                  label={
                    { legalName: "Legal name", email: "Email", phone: "Phone" }[
                      k
                    ]
                  }
                  htmlFor={`q0-f-${k}`}
                >
                  <InputGroup>
                    <InputGroupInput
                      id={`q0-f-${k}`}
                      value={form.values[k]}
                      onChange={(e) => form.set(k, e.target.value)}
                    />
                    {form.isChanged(k) ? (
                      <InputGroupAddon align="inline-end">
                        <ChangedMarker was={form.saved[k]} />
                      </InputGroupAddon>
                    ) : null}
                  </InputGroup>
                </FormField>
              ))}
            </div>
            <Button
              variant="link"
              className="mt-3 px-0"
              onClick={() => form.requestLeave(() => toast("Left the page"))}
            >
              Try leaving (asks when dirty)
            </Button>
          </Panel>
          <DiscardChangesDialog guard={form.guard} />
          <Label>UnsavedChangesBar (inline, saving)</Label>
          <UnsavedChangesBar
            variant="inline"
            show
            summary="3 unsaved changes · Phone, Email and 1 more"
            saving
            onDiscard={() => {}}
            onSave={() => {}}
          />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div>
          <Label>ProfileNav</Label>
          <ProfileNav
            person={{
              ...DIANE,
              away: <Badge variant="warning">Away 24 Dec – 2 Jan</Badge>,
            }}
            items={PROFILE_ITEMS}
            activeHref="#profile"
          />
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="flex flex-col gap-4">
            <Label>SessionList — several · only this device</Label>
            <SessionList
              sessions={sessions}
              onSignOut={(id) => {
                const s = sessions.find((x) => x.id === id);
                setSessions(sessions.filter((x) => x.id !== id));
                toast.success(`Signed out of ${s?.name}`);
              }}
              onSignOutOthers={() => {
                const n = sessions.filter((s) => !s.current).length;
                setSessions(sessions.filter((s) => s.current));
                toast.success(
                  `Signed out of ${n} other session${n === 1 ? "" : "s"}`,
                );
              }}
            />
            <SessionList
              sessions={[SESSIONS[0]!]}
              onSignOut={() => {}}
              onSignOutOthers={() => {}}
            />
          </div>
          <div className="flex flex-col gap-4">
            <Label>OutOfOfficeCard — on · off · no delegates</Label>
            <OutOfOfficeCard
              today={TODAY}
              value={{
                on: true,
                from: "2026-12-24",
                to: "2027-01-02",
                delegateId: "eric",
                notifyRequesters: true,
              }}
              delegates={[
                {
                  id: "eric",
                  name: "Eric Mugabo",
                  role: "Accountant",
                  note: "He can approve up to 5,000,000 RWF while you're away. Approvals are marked 'on behalf of Diane Kamanzi'.",
                },
                { id: "patrick", name: "Patrick Nshuti", role: "CEO" },
                {
                  id: "x",
                  name: "Jean Bosco",
                  role: "Dept manager",
                  disabledReason: "on leave",
                },
              ]}
              onSave={(v) =>
                toast.success(`Out of office on, ${v.from} – ${v.to}`)
              }
            />
            <OutOfOfficeCard
              today={TODAY}
              value={{ on: false, notifyRequesters: true }}
              delegates={[
                { id: "eric", name: "Eric Mugabo", role: "Accountant" },
              ]}
              onSave={() => {}}
            />
            <OutOfOfficeCard
              today={TODAY}
              value={{ on: true, notifyRequesters: false }}
              delegates={[]}
              onSave={() => {}}
            />
          </div>
        </div>
      </div>
      <div>
        <Label>StepRail — mid-way · with skipped · first step</Label>
        <div className="grid gap-6 md:grid-cols-3">
          <div className="h-[560px] rounded-card border border-line bg-subtle p-5">
            <StepRail steps={stepsAt(2)} />
          </div>
          <div className="h-[560px] rounded-card border border-line bg-subtle p-5">
            <StepRail steps={stepsAt(5, [2, 3])} />
          </div>
          <div className="h-[560px] rounded-card border border-line bg-subtle p-5">
            <StepRail steps={stepsAt(0)} help={null} />
          </div>
        </div>
      </div>
    </Section>
  );
}

function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="h-[640px] overflow-auto rounded-card border border-line-strong bg-canvas shadow-xs">
        {children}
      </div>
    </div>
  );
}

function Layouts() {
  return (
    <Section id="q0-layouts" title="Q0 · Focus, settings and profile layouts">
      <Frame label="FocusTopBar (resize to see phone meta)">
        <FocusTopBar
          title="Import data"
          meta="Step 2 of 4 · Match columns"
          mobileMeta="2 of 4"
          actions={<Button variant="outline">Cancel import</Button>}
          user={{ name: "Eric Mugabo" }}
        />
      </Frame>
      <Frame label="SetupLayout (rail at lg+, “Step 3 of 6” below)">
        <SetupLayout
          steps={stepsAt(2)}
          user={{ name: "Eric Mugabo" }}
          onSaveLater={() => toast("Saved. Finish setup from Home.")}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-semibold tabular-nums">
                4 accounts · 64,080,000 RWF opening
              </span>
              <div className="flex flex-1 justify-end gap-2 sm:flex-none [&>button]:max-md:h-11">
                <Button variant="outline">Back</Button>
                <Button variant="ghost">Skip for now</Button>
                <Button>Continue to Taxes</Button>
              </div>
            </div>
          }
        >
          <StepHeading
            eyebrow="Step 3 · Money"
            title="Where does your money live?"
            description="Add the accounts PEC should track. You can connect bank feeds later."
          />
        </SetupLayout>
      </Frame>
      <Frame label="SettingsLayout with groups">
        <div className="p-4 md:p-6">
          <SettingsLayout groups={SETTINGS_GROUPS_DEMO}>
            <Panel title="Identity">
              <p className="text-sm text-ink-3">Page content sits here.</p>
            </Panel>
          </SettingsLayout>
        </div>
      </Frame>
      <Frame label="ProfileLayout">
        <div className="p-4 md:p-6">
          <ProfileLayout person={DIANE} items={PROFILE_ITEMS}>
            <Panel title="Your details">
              <p className="text-sm text-ink-3">Page content sits here.</p>
            </Panel>
          </ProfileLayout>
        </div>
      </Frame>
    </Section>
  );
}
