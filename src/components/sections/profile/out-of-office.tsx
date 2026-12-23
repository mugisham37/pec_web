"use client";

import { listDelegates } from "@/data/remote/profile";
import { IS_API } from "@/data/api/source";
import { useOrgDb } from "@/data/api/org-db";
import { InfoIcon } from "lucide-react";
import { toast } from "sonner";
import { useCan, useSession } from "@/components/auth/session";
import { PageHeader } from "@/components/blocks/entity-header";
import {
  OutOfOfficeCard,
  type DelegateOption,
  type OutOfOffice,
} from "@/components/blocks/settings";
import { Callout } from "@/components/ui/feedback";
import { profileApi, useMutation, useQuery } from "@/data/api";
import {
  delegateChoices,
  preferencesOf,
  type DelegateChoice,
} from "@/data/api/profile";
import { today } from "@/data/clock";
import { errorText } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";

const limitText = (l: number | null | undefined) =>
  l === null ? "any amount" : l ? `${formatRWF(l)} RWF` : "nothing";
/** Helper under the picker: what the stand-in may approve, with the lower-limit rule spelled out. */
export function delegateNote(d: DelegateChoice, me: string): string {
  const first = d.name.split(" ")[0];
  if (!d.limit)
    return `${first} has no approval limit, so your approvals wait for you or go to the next approver. Pick someone with a limit.`;
  if (d.lower)
    return `${first}'s limit is lower than yours: ${first} can approve up to ${limitText(d.limit)} while you're away. Larger items wait. Marked "on behalf of ${me}".`;
  return `${first} can approve up to ${limitText(d.limit)} while you're away. Marked "on behalf of ${me}".`;
}

/** OutOfOfficeCard wired to my preferences; `compact` for the Profile & security grid. */
export function OutOfOfficePanel({ compact }: { compact?: boolean }) {
  const { user } = useSession();
  const db = useOrgDb();
  const canApprove = useCan("approvals", "approve");
  const save = useMutation(profileApi.saveOutOfOffice);
  const starts = user ? preferencesOf(db, user).outOfOffice?.from : undefined;
  const on = starts && starts >= today() ? starts : today();
  const server = useQuery(() => (IS_API && canApprove ? listDelegates(on) : Promise.resolve([])), [on, canApprove]);
  if (!user) return null;
  const ooo = preferencesOf(db, user).outOfOffice;
  const value: OutOfOffice =
    ooo && ooo.to >= today()
      ? {
          on: true,
          from: ooo.from,
          to: ooo.to,
          delegateId: ooo.delegateId,
          notifyRequesters: ooo.notifyRequesters,
        }
      : { on: false, notifyRequesters: true };
  if (!canApprove)
    return compact ? null : (
      <Callout tone="info">
        You don&apos;t approve anything, so there&apos;s nothing to hand over
        while you&apos;re away. Tell your manager your dates instead.
      </Callout>
    );
  const choices = IS_API ? (server.data ?? []) : delegateChoices(db, user, value.from ?? today());
  const delegates: DelegateOption[] = choices.map((d) => ({
    id: d.id,
    name: d.name,
    role: d.role,
    note: delegateNote(d, user.name),
    disabledReason: d.disabledReason,
  }));
  const picked = choices.find((d) => d.id === value.delegateId);
  const onSave = async (v: OutOfOffice) => {
    try {
      await save.run(
        v.on && v.from && v.to && v.delegateId
          ? {
              from: v.from,
              to: v.to,
              delegateId: v.delegateId,
              notifyRequesters: v.notifyRequesters,
            }
          : null,
      );
      const who = choices.find((d) => d.id === v.delegateId)?.name;
      toast.success(
        v.on
          ? `Out of office on, ${formatDate(v.from!, "medium")} – ${formatDate(v.to!, "medium")}. Approvals go to ${who}`
          : "Out of office off",
      );
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <OutOfOfficeCard
        key={JSON.stringify(value)}
        value={value}
        delegates={delegates}
        today={today()}
        saving={save.pending}
        onSave={onSave}
      />
      {value.on && picked && (picked.lower || !picked.limit) ? (
        <Callout tone="warning">
          {!picked.limit
            ? `${picked.name} can't approve anything. Your approvals will wait until you're back unless you pick someone else.`
            : `${picked.name}'s limit (${limitText(picked.limit)}) is lower than yours. Bigger items wait for you.`}
        </Callout>
      ) : null}
    </div>
  );
}

/** S58 `/profile/out-of-office`. */
export function OutOfOfficePage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Out of office"
        description="Hand your approvals to a colleague while you're away. It turns off by itself after the end date."
      />
      <OutOfOfficePanel />
      <ul className="flex flex-col gap-2 text-sm text-ink-3">
        {[
          "Your stand-in approves up to the lower of your two limits.",
          "They can never approve a request they made themselves.",
          "Every decision is logged \u201con behalf of\u201d you in the audit log.",
        ].map((t) => (
          <li key={t} className="flex gap-2">
            <InfoIcon
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-ink-4"
            />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
