"use client";

import {
  CalendarClockIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  HistoryIcon,
  MailIcon,
  PencilIcon,
  ScanLineIcon,
  TicketIcon,
  XCircleIcon,
  FileBarChart2Icon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useCan } from "@/components/auth/session";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import type { ActionItem } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { eventsApi } from "@/data/api";
import { addDays, today } from "@/data/clock";
import { eventTime } from "@/data/selectors";
import type { Event } from "@/domain/events";
import { downloadCsv, toCsv } from "@/lib/csv";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";

type Kind = "duplicate" | "postpone" | "cancel" | "update" | null;

/** Download the attendee list (one row per ticket) as CSV. */
export async function downloadAttendees(event: Pick<Event, "slug" | "name">) {
  const p = eventsApi.listAttendees(event.slug).then((rows) => {
    downloadCsv(
      `${event.slug}-attendees.csv`,
      toCsv(rows, [
        { header: "Ticket", value: (r) => r.ticket.code },
        { header: "Holder", value: (r) => r.ticket.holder },
        { header: "Category", value: (r) => r.ticketType.name },
        { header: "Order", value: (r) => r.sale.orderRef ?? r.sale.ref },
        { header: "Phone", value: (r) => r.sale.buyerPhone },
        {
          header: "Status",
          value: (r) => (r.checkIn ? "Checked in" : r.ticket.status),
        },
        { header: "Checked in at", value: (r) => r.checkIn?.at },
      ]),
    );
    return rows.length;
  });
  notify.promise(p, {
    loading: "Preparing attendee list…",
    success: (n) => `Attendee list downloaded · ${n} tickets`,
    error: (e) => `Couldn't download the list. ${errorText(e)}`,
  });
}

/**
 * Menu items + the modals behind them for one event (cards, table rows, event header).
 * Returns `[items, modals]`; render `modals` once next to the menu.
 */
export function useEventActions(
  event: Event | undefined,
  opts: {
    sold?: number;
    refundTotal?: number;
    include?: ("open" | "report" | "history")[];
  } = {},
): [ActionItem[], ReactNode] {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(null);
  const [cancelReason, setCancelReason] = useState("");
  const canEdit = useCan("events", "edit", { department: "events" });
  const canCreate = useCan("events", "create", { department: "events" });
  const canSell = useCan("events", "sell", { department: "events" });
  const canDoor = useCan("events", "check-in", { department: "events" });
  if (!event) return [[], null];
  const base = `/events/${event.slug}`;
  const live = event.status !== "closed" && event.status !== "cancelled";
  const items: ActionItem[] = [
    ...(opts.include?.includes("open")
      ? [
          {
            label: "Open",
            icon: <ExternalLinkIcon />,
            onSelect: () => router.push(base),
          },
        ]
      : []),
    ...(canSell && event.status === "on-sale"
      ? [
          {
            label: "Sell ticket",
            icon: <TicketIcon />,
            onSelect: () => router.push(`/events/sell?event=${event.slug}`),
          },
        ]
      : []),
    ...(canDoor && (event.status === "on-sale" || event.status === "completed")
      ? [
          {
            label: "Open check-in",
            icon: <ScanLineIcon />,
            onSelect: () => router.push(`${base}/check-in`),
          },
        ]
      : []),
    ...(canEdit && live
      ? [
          {
            label: "Edit",
            icon: <PencilIcon />,
            onSelect: () => router.push(`${base}/setup/basics`),
          },
        ]
      : []),
    ...(canCreate
      ? [
          {
            label: "Duplicate event",
            icon: <CopyIcon />,
            onSelect: () => setKind("duplicate"),
          },
        ]
      : []),
    {
      label: "Download attendee list",
      icon: <DownloadIcon />,
      onSelect: () => void downloadAttendees(event),
    },
    ...(canEdit && live && event.status !== "planning"
      ? [
          {
            label: "Send update to ticket holders",
            icon: <MailIcon />,
            onSelect: () => setKind("update"),
          },
        ]
      : []),
    ...(opts.include?.includes("report") &&
    (event.status === "completed" || event.status === "closed")
      ? [
          {
            label: event.status === "closed" ? "Final report" : "Close event",
            icon: <FileBarChart2Icon />,
            onSelect: () => router.push(`${base}/report`),
          },
        ]
      : []),
    ...(opts.include?.includes("history")
      ? [
          {
            label: "View history",
            icon: <HistoryIcon />,
            onSelect: () => router.push(`${base}/history`),
          },
        ]
      : []),
    ...(canEdit &&
    (event.status === "on-sale" ||
      event.status === "planning" ||
      event.status === "postponed")
      ? ([
          "separator",
          {
            label: "Postpone event",
            icon: <CalendarClockIcon />,
            onSelect: () => setKind("postpone"),
          },
          {
            label: "Cancel event & refund all",
            icon: <XCircleIcon />,
            danger: true,
            onSelect: () => setKind("cancel"),
          },
        ] as ActionItem[])
      : []),
  ];
  const close = () => setKind(null);
  const modals = (
    <>
      {kind === "duplicate" ? (
        <DuplicateModal event={event} onClose={close} />
      ) : null}
      {kind === "postpone" ? (
        <PostponeModal event={event} sold={opts.sold} onClose={close} />
      ) : null}
      {kind === "update" ? (
        <SendUpdateModal event={event} onClose={close} />
      ) : null}
      <ConfirmDialog
        open={kind === "cancel"}
        onOpenChange={(o) => !o && close()}
        danger
        title={`Cancel ${event.name}?`}
        description={`Every ticket stops working and ${opts.sold ?? "all"} ticket holders are refunded${opts.refundTotal ? ` (${formatRWF(opts.refundTotal, true)})` : ""}. Refunds go to the Finance manager for approval. This can't be undone.`}
        confirmLabel="Cancel event & refund all"
        confirmText={event.name}
        onConfirm={() => {
          const p = eventsApi.cancelEvent(event.slug, cancelReason);
          notify.promise(p, {
            loading: "Cancelling and queuing refunds…",
            success: (r) =>
              `Event cancelled. ${r.orders} refunds queued for Finance approval.`,
            error: (e) => `Couldn't cancel the event. ${errorText(e)}`,
          });
          close();
        }}
      >
        <FormField label="Reason" htmlFor="cancel-reason">
          <Textarea
            id="cancel-reason"
            value={cancelReason}
            onChange={(ev) => setCancelReason(ev.target.value)}
          />
        </FormField>
      </ConfirmDialog>
    </>
  );
  return [items, modals];
}

function DuplicateModal({
  event,
  onClose,
}: {
  event: Event;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(`${event.name} (copy)`);
  const [date, setDate] = useState(addDays(today(), 30));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const ev = await eventsApi.duplicateEvent(event.slug, name, date);
      onClose();
      notify.success(`Event duplicated as draft — ${ev.name}`);
      router.push(`/events/${ev.slug}/setup/basics`);
    } catch (e) {
      notify.error("Couldn't duplicate the event.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Duplicate event"
      description="Copies the venue, ticket categories and budget into a new draft. Sales, tasks and lessons are not copied."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save}>
            Duplicate as draft
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Name" htmlFor="dup-name" required>
          <Input
            id="dup-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Date" htmlFor="dup-date" required>
          <IsoDatePicker id="dup-date" value={date} onChange={setDate} />
        </FormField>
      </div>
    </Modal>
  );
}

function PostponeModal({
  event,
  sold,
  onClose,
}: {
  event: Event;
  sold?: number;
  onClose: () => void;
}) {
  const [date, setDate] = useState(addDays(event.startsAt.slice(0, 10), 14));
  const [time, setTime] = useState(eventTime(event.startsAt));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const save = async () => {
    if (reason.trim().length < 3)
      return setErr("Say why, so ticket holders understand.");
    setBusy(true);
    try {
      const r = await eventsApi.postponeEvent(event.slug, date, time, reason);
      onClose();
      notify.success(
        `Event postponed to ${formatDate(date, "medium")}. ${r.holders} ticket holders will be notified by SMS.`,
      );
    } catch (e) {
      notify.error("Couldn't postpone the event.", {
        description: errorText(e),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Postpone ${event.name}`}
      description={`Tickets stay valid for the new date. ${sold ?? 0} holders get an SMS.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep the date
          </Button>
          <Button loading={busy} onClick={save}>
            Postpone event
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="New date" htmlFor="pp-date" required>
          <IsoDatePicker id="pp-date" value={date} onChange={setDate} />
        </FormField>
        <FormField label="Start time" htmlFor="pp-time" required>
          <Input
            id="pp-time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </FormField>
        <FormField
          label="Reason (shown to ticket holders)"
          htmlFor="pp-reason"
          required
          error={err}
          className="sm:col-span-2"
        >
          <Textarea
            id="pp-reason"
            value={reason}
            onChange={(e) => (setReason(e.target.value), setErr(undefined))}
            placeholder="The venue needs repairs after the storm."
          />
        </FormField>
      </div>
    </Modal>
  );
}

function SendUpdateModal({
  event,
  onClose,
}: {
  event: Event;
  onClose: () => void;
}) {
  const [channel, setChannel] = useState<"sms" | "email">("sms");
  const [message, setMessage] = useState(
    `${event.name}: doors open at ${eventTime(new Date(Date.parse(event.startsAt) - 3_600_000).toISOString())}. Bring your QR ticket.`,
  );
  const [busy, setBusy] = useState(false);
  const limit = channel === "sms" ? 160 : 1000;
  const send = async () => {
    setBusy(true);
    try {
      const r = await eventsApi.sendUpdateToHolders(
        event.slug,
        message,
        channel,
      );
      onClose();
      notify.success(`Update sent to ${r.recipients} ticket holders.`);
    } catch (e) {
      notify.error(
        `Couldn't send the ${channel === "sms" ? "SMS" : "email"}. Try again in a few minutes.`,
        { description: errorText(e), retry: send },
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Send update to ticket holders"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy}
            disabled={!message.trim() || message.length > limit}
            onClick={send}
          >
            Send update
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl
          aria-label="Channel"
          value={channel}
          onChange={setChannel}
          segments={[
            { value: "sms", label: "SMS" },
            { value: "email", label: "Email" },
          ]}
        />
        <FormField
          label="Message"
          htmlFor="upd-msg"
          aside={`${message.length}/${limit}`}
          error={
            message.length > limit
              ? `Keep it under ${limit} characters.`
              : undefined
          }
        >
          <Textarea
            id="upd-msg"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  );
}
