"use client";

import { useOpsDb } from "@/data/api/ops-db";
import {
  ArrowRightIcon,
  BarChart3Icon,
  BuildingIcon,
  CheckCircle2Icon,
  CircleIcon,
  FileTextIcon,
  KeyRoundIcon,
  PackageIcon,
  PlayCircleIcon,
  ReceiptIcon,
  ScanLineIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TicketIcon,
  UsersIcon,
  WalletIcon,
  WrenchIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { PersonAvatar } from "@/components/ui/identity";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StockImage } from "@/components/ui/stock-image";
import { getOnboarding, setOnboarding } from "@/data/auth";
import { nowIso } from "@/data/clock";
import { STOCK } from "@/data/media";
import { ROLE_LABELS, type User } from "@/domain/people";
import { notify } from "@/lib/feedback";
import { departments } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { TwoStepSetupModal } from "./modals";

type Capability = {
  icon: LucideIcon;
  title: string;
  body: string;
  href: string;
};

/** Three things this role does most, for the welcome (derived from role + department). */
export function capabilitiesFor(
  u: Pick<User, "role" | "department">,
): Capability[] {
  const req: Capability = {
    icon: WalletIcon,
    title: "Request funds",
    body: "Send requests and track every approval.",
    href: "/requisitions/new",
  };
  switch (u.role) {
    case "ceo":
      return [
        {
          icon: BarChart3Icon,
          title: "See the whole business",
          body: "Revenue, cash and profit for every unit.",
          href: "/dashboard",
        },
        {
          icon: ShieldCheckIcon,
          title: "Decide big spends",
          body: "Approve anything above 5,000,000 RWF.",
          href: "/approvals",
        },
        {
          icon: FileTextIcon,
          title: "Read the reports",
          body: "P&L, budgets and taxes in one place.",
          href: "/reports",
        },
      ];
    case "finance-manager":
    case "accountant":
      return [
        {
          icon: ReceiptIcon,
          title: "Record payments",
          body: "Invoices, bills and transfers with VAT done right.",
          href: "/finance/transactions",
        },
        {
          icon: CheckCircle2Icon,
          title: "Reconcile accounts",
          body: "Match bank and MoMo lines to the books.",
          href: "/finance/reconciliation",
        },
        {
          icon: FileTextIcon,
          title: "File VAT",
          body: "Returns built from the month's sales and bills.",
          href: "/taxes",
        },
      ];
    case "system-admin":
      return [
        {
          icon: UsersIcon,
          title: "Invite people",
          body: "Add staff and give them the right role.",
          href: "/settings/users",
        },
        {
          icon: KeyRoundIcon,
          title: "Set permissions",
          body: "Decide who sees and approves what.",
          href: "/settings/roles",
        },
        {
          icon: ShieldCheckIcon,
          title: "Approval rules",
          body: "Who signs off on which amounts.",
          href: "/settings/approval-rules",
        },
      ];
    case "auditor":
      return [
        {
          icon: FileTextIcon,
          title: "Read everything",
          body: "Every module, read-only, until your end date.",
          href: "/reports",
        },
        {
          icon: ShieldCheckIcon,
          title: "Check the audit log",
          body: "Who changed what, and when.",
          href: "/audit-log",
        },
        {
          icon: ReceiptIcon,
          title: "Trace transactions",
          body: "From receipt to ledger line.",
          href: "/finance/transactions",
        },
      ];
    case "door-staff":
      return [
        {
          icon: ScanLineIcon,
          title: "Check in guests",
          body: "Scan tickets at the gate, even offline.",
          href: "/events/list",
        },
        {
          icon: TicketIcon,
          title: "Sell tickets",
          body: "Cash and MoMo sales at the door.",
          href: "/events/sell",
        },
        {
          icon: UsersIcon,
          title: "See your shift",
          body: "Your events and gates for the week.",
          href: "/",
        },
      ];
    default:
      if (u.department === "real-estate")
        return [
          {
            icon: WalletIcon,
            title: "Record rent",
            body: "Cash, MoMo or bank, with receipts.",
            href: "/real-estate/rent",
          },
          {
            icon: WrenchIcon,
            title: "Log maintenance",
            body: "Report issues and track repairs.",
            href: "/real-estate/maintenance",
          },
          u.role === "department-manager"
            ? {
                icon: BuildingIcon,
                title: "Add properties",
                body: "Units, landlords and leases in one flow.",
                href: "/real-estate/properties/new",
              }
            : req,
        ];
      if (u.department === "ecommerce")
        return [
          {
            icon: PackageIcon,
            title: "Fulfil orders",
            body: "From payment to delivery and returns.",
            href: "/ecommerce/orders",
          },
          {
            icon: BuildingIcon,
            title: "Keep stock right",
            body: "Receive purchases and count inventory.",
            href: "/ecommerce/inventory",
          },
          req,
        ];
      return [
        {
          icon: TicketIcon,
          title: "Sell tickets",
          body: "Issue QR tickets and take payments at the desk.",
          href: "/events/sell",
        },
        {
          icon: ScanLineIcon,
          title: "Check in guests",
          body: "Scan tickets at the gate, even offline.",
          href: "/events/list",
        },
        req,
      ];
  }
}

const TOUR = [
  {
    title: "Your sidebar",
    body: "Everything you can use is on the left. The switcher at the top moves between Company, Real estate, Events, E-commerce and Finance.",
  },
  {
    title: "Create anything with New",
    body: "The orange New button in the top bar starts invoices, leases, orders, requisitions and events, depending on your role.",
  },
  {
    title: "Search with Ctrl K",
    body: "Press Ctrl K (⌘K on Mac) anywhere to jump to a page, a tenant, an order or a reference like REQ-2026-0051.",
  },
  {
    title: "Notifications",
    body: "The bell shows approvals, payments and deadlines for you. My work collects what needs you today.",
  },
];

/** "Take a 1-minute tour": four short steps. shortcut: modal steps, not coach marks over the UI; upgrade with a tour library if people ask. */
export function TourModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [i, setI] = useState(0);
  const step = TOUR[i]!;
  const close = (o: boolean) => {
    if (!o) setI(0);
    onOpenChange(o);
  };
  return (
    <Modal
      open={open}
      onOpenChange={close}
      title={step.title}
      description={`Step ${i + 1} of ${TOUR.length}`}
      footer={
        <>
          <Button variant="ghost" onClick={() => close(false)}>
            Skip tour
          </Button>
          {i > 0 ? (
            <Button variant="outline" onClick={() => setI(i - 1)}>
              Back
            </Button>
          ) : null}
          <Button
            onClick={() => (i === TOUR.length - 1 ? close(false) : setI(i + 1))}
          >
            {i === TOUR.length - 1 ? "Done" : "Next"}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-2" aria-live="polite">
        {step.body}
      </p>
      <ProgressBar
        value={(i + 1) / TOUR.length}
        label={`Step ${i + 1} of ${TOUR.length}`}
        className="mt-4"
      />
    </Modal>
  );
}

export type SetupStep = {
  id: "password" | "profile" | "two-step";
  title: string;
  done: boolean;
  href?: string;
  action: string;
  badge?: string;
};
export function setupSteps(user: User, profileDone: boolean): SetupStep[] {
  return [
    { id: "password", title: "Set your password", done: true, action: "Done" },
    {
      id: "profile",
      title: "Check your name and phone number",
      done: profileDone,
      href: "/profile/security?welcome=1",
      action: "Add",
    },
    {
      id: "two-step",
      title: "Turn on 2-step verification",
      done: user.mfa,
      action: "Set up",
      badge: "Recommended",
    },
  ];
}

/** The checklist rows shared by the welcome modal and the My work callout. */
export function SetupRows({
  steps,
  onProfile,
  onTwoStep,
}: {
  steps: SetupStep[];
  onProfile: () => void;
  onTwoStep: () => void;
}) {
  return (
    <ul className="divide-y divide-divider border-y border-divider">
      {steps.map((s) => (
        <li key={s.id} className="flex min-h-11 items-center gap-3 py-2">
          {s.done ? (
            <CheckCircle2Icon
              className="size-5 shrink-0 text-success"
              aria-label="Done"
            />
          ) : (
            <CircleIcon
              className="size-5 shrink-0 text-ink-5"
              aria-label="To do"
            />
          )}
          <span
            className={cn(
              "min-w-0 flex-1 text-sm",
              s.done ? "text-ink-4" : "text-ink",
            )}
          >
            {s.title}
            {s.badge && !s.done ? (
              <Chip tone="success" className="ml-2 max-sm:hidden">
                {s.badge}
              </Chip>
            ) : null}
          </span>
          {s.done ? (
            <span className="text-sm font-medium text-success">Done</span>
          ) : s.id === "profile" ? (
            <Button asChild variant="link" size="sm" onClick={onProfile}>
              <Link href={s.href!}>
                {s.action} <ArrowRightIcon />
              </Link>
            </Button>
          ) : (
            <Button variant="link" size="sm" onClick={onTwoStep}>
              {s.action} <ArrowRightIcon />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * S05 welcome, shown over My work on `/?welcome=1` (first sign-in after accepting an invite, or
 * "Show welcome again"). Closing removes the param and remembers it was seen.
 */
export function WelcomeModal({
  open,
  onClose,
  onTour,
}: {
  open: boolean;
  onClose: () => void;
  onTour: () => void;
}) {
  const { user } = useSession();
  const db = useOpsDb("home");
  const [twoStep, setTwoStep] = useState(false);
  const [, bump] = useState(0);
  if (!user) return null;
  const onboarding = getOnboarding(user.id);
  const steps = setupSteps(user, !!onboarding.profileDone);
  const done = steps.filter((s) => s.done).length;
  const inviter = db.users.find((u) => u.id === user.managerId);
  const dept = user.department
    ? departments[user.department].label
    : "the company";
  const first = user.name.split(" ")[0];
  const close = () => {
    setOnboarding(user.id, { welcomeSeenAt: nowIso() });
    onClose();
  };
  const completed = () => {
    if (
      setupSteps(
        { ...user, mfa: true },
        !!getOnboarding(user.id).profileDone,
      ).every((s) => s.done)
    )
      notify.success("Setup complete. Your account is fully secured.");
    bump((n) => n + 1);
  };

  return (
    <>
      <Dialog open={open && !twoStep} onOpenChange={(o) => !o && close()}>
        <DialogContent
          showCloseButton={false}
          className="max-h-dvh gap-0 overflow-y-auto rounded-dialog p-0 shadow-dialog max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-w-[820px]"
        >
          <div className="relative">
            <StockImage
              src={STOCK.properties[1]}
              alt=""
              ratio="fill"
              priority
              sizes="820px"
              className="h-24 sm:h-40"
            />
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-surface/90 text-ink shadow-raised hover:bg-surface"
            >
              <XIcon className="size-4" />
            </button>
            <div className="absolute -bottom-8 left-5 rounded-full bg-surface p-1 sm:left-8">
              <PersonAvatar
                name={user.name}
                size="lg"
                className="size-16 text-lg sm:size-20"
              />
              <span
                aria-label="Online"
                className="absolute right-1.5 bottom-1.5 size-3.5 rounded-full border-2 border-surface bg-success"
              />
            </div>
          </div>
          <div className="flex flex-col gap-5 px-5 pt-11 pb-5 sm:px-8 sm:pb-7">
            <div>
              <Chip tone="brand" className="mb-2">
                <SparklesIcon className="size-3" aria-hidden /> You&apos;re all
                set
              </Chip>
              <DialogTitle className="text-[26px] leading-tight font-semibold tracking-tight sm:text-[32px]">
                Welcome to PEC, {first}
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm text-ink-3">
                You&apos;ve joined{" "}
                <strong className="font-semibold text-ink">{dept}</strong> as{" "}
                <strong className="font-semibold text-ink">
                  {ROLE_LABELS[user.role]}
                </strong>
                {inviter ? (
                  <>
                    . Invited by {inviter.name} ({inviter.title}).
                  </>
                ) : (
                  "."
                )}
              </DialogDescription>
            </div>
            <section aria-labelledby="can-do">
              <h3
                id="can-do"
                className="mb-2 text-xs font-semibold tracking-[0.08em] text-ink-4 uppercase"
              >
                What you can do
              </h3>
              <ul className="grid gap-2 sm:grid-cols-3 sm:gap-3">
                {capabilitiesFor(user).map((c) => (
                  <li key={c.title}>
                    <Link
                      href={c.href}
                      onClick={close}
                      className="flex h-full gap-3 rounded-card border border-line bg-surface p-3 hover:shadow-raised sm:flex-col sm:p-4"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-tint text-brand-ink">
                        <c.icon className="size-[18px]" aria-hidden />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-ink">
                          {c.title}
                        </span>
                        <span className="block text-xs text-ink-4">
                          {c.body}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="get-started">
              <div className="mb-2 flex items-center gap-4">
                <h3
                  id="get-started"
                  className="shrink-0 text-xs font-semibold tracking-[0.08em] text-ink-4 uppercase"
                >
                  Get started · {done} of {steps.length} done
                </h3>
                <ProgressBar
                  value={done / steps.length}
                  label={`${done} of ${steps.length} done`}
                  className="h-1.5"
                />
              </div>
              <SetupRows
                steps={steps}
                onProfile={() => {
                  setOnboarding(user.id, {
                    profileDone: true,
                    welcomeSeenAt: nowIso(),
                  });
                }}
                onTwoStep={() => setTwoStep(true)}
              />
            </section>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <Button variant="ghost" onClick={close} className="sm:mr-auto">
                Skip for now
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  close();
                  onTour();
                }}
              >
                <PlayCircleIcon /> Take a 1-minute tour
              </Button>
              <Button onClick={close}>
                Go to my workspace <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <TwoStepSetupModal
        open={twoStep}
        onOpenChange={setTwoStep}
        onDone={completed}
      />
    </>
  );
}
