"use client";

import { ScanFrame } from "@/components/ui/mobile";
import { useCamera } from "@/hooks/use-camera";
import {
  AlertOctagonIcon,
  ArrowLeftIcon,
  BanIcon,
  CameraOffIcon,
  CheckCircle2Icon,
  ClockIcon,
  DoorOpenIcon,
  HelpCircleIcon,
  KeyboardIcon,
  MapPinIcon,
  PhoneIcon,
  RefreshCwIcon,
  ScanLineIcon,
  SearchIcon,
  ShuffleIcon,
  Undo2Icon,
  Volume2Icon,
  VolumeXIcon,
  WalletIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  NoAccess,
  ProcessingState,
} from "@/components/blocks/states";
import { useCan } from "@/components/auth/session";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { eventsApi, useQuery, type ApiError } from "@/data/api";
import type { CheckInList, QueuedScan } from "@/data/api/events";
import { now } from "@/data/clock";
import {
  checkInVerdict,
  doorCounter,
  doorsAt,
  type Verdict,
  type VerdictResult,
} from "@/data/selectors";
import type { CheckIn } from "@/domain/events";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify } from "@/lib/feedback";
import { formatRWF } from "@/lib/format";
import { parseAsString, useQueryState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import {
  EventPoster,
  eventWhen,
  OfflineSyncBadge,
  TicketSplitBar,
} from "./parts";

const V: Record<
  Verdict,
  {
    word: string;
    tone: "success" | "danger" | "warning" | "info";
    icon: ReactNode;
  }
> = {
  valid: { word: "VALID", tone: "success", icon: <CheckCircle2Icon /> },
  "already-used": {
    word: "ALREADY USED",
    tone: "danger",
    icon: <XCircleIcon />,
  },
  "not-found": { word: "NOT FOUND", tone: "danger", icon: <HelpCircleIcon /> },
  "wrong-event": {
    word: "WRONG EVENT",
    tone: "warning",
    icon: <AlertOctagonIcon />,
  },
  "wrong-gate": { word: "WRONG GATE", tone: "warning", icon: <MapPinIcon /> },
  refunded: { word: "REFUNDED", tone: "danger", icon: <BanIcon /> },
  unpaid: { word: "UNPAID", tone: "warning", icon: <WalletIcon /> },
  "not-yet-open": { word: "NOT YET OPEN", tone: "info", icon: <ClockIcon /> },
};
const TONE_BG = {
  success: "bg-success text-white",
  danger: "bg-danger text-white",
  warning: "bg-warning text-black",
  info: "bg-info text-white",
};
const hm = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  });
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Kigali",
  });
const DEVICE = "door-web";
const cacheKey = (slug: string) => `pec:checkin:${slug}`;
const queueKey = (slug: string) => `pec:checkin-queue:${slug}`;
const AUTO_MS = 2000;

/** One-line explanation for each verdict; the word + icon + colour carry the rest. */
function verdictText(
  r: VerdictResult,
  gate: string,
  staffName: (id: string) => string,
) {
  switch (r.verdict) {
    case "valid":
      return r.ticketType?.perks ?? "Let them in.";
    case "already-used":
      return r.checkIn
        ? `Checked in at ${hm(r.checkIn.at)} · ${r.checkIn.gate} · by ${staffName(r.checkIn.staffId)}.`
        : "This ticket was already used.";
    case "not-found":
      return "Unknown ticket — not in this event's list.";
    case "wrong-event":
      return `Ticket is for ${r.event?.name ?? "another event"}${r.event ? ` (${day(r.event.startsAt)})` : ""}.`;
    case "wrong-gate":
      return `${r.ticketType?.name} entrance is ${r.ticketType?.gate}. You are at ${gate}.`;
    case "refunded":
      return `Ticket refunded${r.sale?.refundedAt ? ` on ${day(r.sale.refundedAt)}` : ""}. Do not admit.`;
    case "unpaid":
      return "Payment not confirmed. Send to box office.";
    case "not-yet-open":
      return r.event
        ? `Doors open at ${hm(doorsAt(r.event))}.`
        : "Doors aren't open yet.";
  }
}

type QrDetector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/** Camera QR reader on the shared `useCamera`: native BarcodeDetector, jsqr fallback on canvas frames. */
function QrScanner({
  onCode,
  paused,
  onDenied,
}: {
  onCode: (code: string) => void;
  paused: boolean;
  onDenied: () => void;
}) {
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const cb = useRef(onCode);
  const denied = useRef(onDenied);
  const decoder = useRef<
    | { detector?: QrDetector; jsQR?: typeof import("jsqr").default; ctx: CanvasRenderingContext2D }
    | undefined
  >(undefined);
  useEffect(() => {
    cb.current = onCode;
    denied.current = onDenied;
  });
  const { videoRef, status } = useCamera({
    paused,
    onFrame: async (v) => {
      if (!decoder.current) {
        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => QrDetector })
          .BarcodeDetector;
        const detector = BD ? new BD({ formats: ["qr_code"] }) : undefined;
        const jsQR = detector ? undefined : (await import("jsqr")).default;
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        decoder.current = { detector, jsQR, ctx };
      }
      const { detector, jsQR, ctx } = decoder.current;
      let code: string | undefined;
      if (detector) code = (await detector.detect(v).catch(() => []))[0]?.rawValue;
      else if (jsQR) {
        ctx.canvas.width = v.videoWidth;
        ctx.canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0);
        code = jsQR(ctx.getImageData(0, 0, v.videoWidth, v.videoHeight).data, v.videoWidth, v.videoHeight)?.data;
      }
      // Same code held in front of the camera fires once per 3 s.
      if (code && (code !== last.current.code || Date.now() - last.current.at > 3000)) {
        last.current = { code, at: Date.now() };
        cb.current(code);
      }
    },
  });
  useEffect(() => {
    if (status === "denied") denied.current();
  }, [status]);
  return (
    <video
      ref={videoRef}
      muted
      playsInline
      aria-label="Camera view"
      className="absolute inset-0 size-full object-cover"
    />
  );
}

function beep(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    o.frequency.value = ok ? 880 : 220;
    o.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (ok ? 0.12 : 0.4));
    navigator.vibrate?.(ok ? 60 : [200, 80, 200]);
  } catch {
    /* sound is best-effort */
  }
}

/** S24: fullscreen door scanner for one event and gate; works offline from a cached ticket list. */
export function CheckInScreen({ slug }: { slug: string }) {
  const router = useRouter();
  const online = useOnline();
  const [gateQ, setGate] = useQueryState("gate", {
    ...parseAsString,
    default: "",
  });
  const ctx = useQuery(() => eventsApi.getDoorContext(slug), [slug]);
  const [list, setList] = useState<CheckInList>();
  const [listErr, setListErr] = useState<unknown>();
  const [queue, setQueue] = useState<(QueuedScan & { checkIn: CheckIn })[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<
    VerdictResult & { code: string; at: number }
  >();
  const [hold, setHold] = useState(false);
  const [camera, setCamera] = useState<"on" | "denied" | "off">("on");
  const [manual, setManual] = useState("");
  const [sound, setSound] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [recent, setRecent] = useState<
    (VerdictResult & { code: string; at: number })[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const manualRef = useRef<HTMLInputElement>(null);
  const event = ctx.data?.event;
  const gates = event?.gates?.length ? event.gates : ["Gate 1"];
  const gate = gates.includes(gateQ) ? gateQ : gates[0]!;

  // Download (or restore) the offline list; restore unsynced scans.
  const loadList = useCallback(async () => {
    setListErr(undefined);
    try {
      const l = await eventsApi.getCheckInList(slug);
      localStorage.setItem(cacheKey(slug), JSON.stringify(l));
      setList(l);
    } catch (e) {
      const cached = localStorage.getItem(cacheKey(slug));
      if (cached) setList(JSON.parse(cached));
      else setListErr(e);
    }
  }, [slug]);
  useEffect(() => {
    const q = localStorage.getItem(queueKey(slug));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore from device storage
    if (q) setQueue(JSON.parse(q));
    if (!online) {
      const cached = localStorage.getItem(cacheKey(slug));
      if (cached) return setList(JSON.parse(cached));
    }
    void loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);
  useEffect(
    () => localStorage.setItem(queueKey(slug), JSON.stringify(queue)),
    [queue, slug],
  );

  const localUsed = useMemo(
    () => new Map(queue.map((q) => [q.code, q.checkIn])),
    [queue],
  );
  const counter = useMemo(
    () => (list && event ? doorCounter(list, event.id, localUsed) : undefined),
    [list, event, localUsed],
  );
  const users = useMemo(
    () =>
      new Map([
        [ctx.data?.user.id, ctx.data?.user.name],
        [ctx.data?.supervisor?.id, ctx.data?.supervisor?.name],
      ]),
    [ctx.data],
  );
  const staffName = (id: string) => users.get(id) ?? "door staff";

  // Back online → send queued scans.
  const sync = useCallback(async () => {
    if (!event || !queue.length || syncing) return;
    setSyncing(true);
    try {
      const r = await eventsApi.syncCheckIns(
        event.id,
        queue.map((q) => ({ code: q.code, gate: q.gate, at: q.at, deviceId: q.deviceId, ticketId: q.ticketId })),
      );
      // Keep scans made while this request was running.
      setQueue((now) => now.filter((x) => !queue.includes(x)));
      if (r.rejected.length) toast.error(`Rejected: ${r.rejected.join(", ")}`, { duration: Infinity });
      for (const c of r.conflicts)
        toast.warning(
          `${c.code} was also checked in at ${c.other.gate} (${hm(c.other.at)}). Flagged for review.`,
        );
      notify.success(
        `${r.synced} offline scan${r.synced === 1 ? "" : "s"} synced.`,
      );
      void loadList();
    } catch (e) {
      notify.error("Couldn't sync offline scans.", {
        description: errorText(e),
      });
    } finally {
      setSyncing(false);
    }
  }, [event, queue, syncing, loadList]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reconnect triggers the sync request
    if (online && queue.length && !syncing) void sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const scan = useCallback(
    async (raw: string, opts: { allowGate?: boolean } = {}) => {
      if (!event || !list) return;
      // QR payloads are case-sensitive; typed codes are not.
      const code = raw.trim().startsWith("PEC1.") ? raw.trim() : raw.trim().toUpperCase();
      if (!code) return;
      setBusy(true);
      let r: VerdictResult;
      try {
        if (online) {
          r = await eventsApi.checkIn(event.id, code, gate, {
            allowGate: opts.allowGate,
            deviceId: DEVICE,
          });
          if (r.verdict === "valid" && r.checkIn)
            setList(
              (l) =>
                l && {
                  ...l,
                  checkIns: [...l.checkIns, r.checkIn!],
                  tickets: l.tickets.map((t) =>
                    t.id === r.ticket!.id ? { ...t, status: "used" } : t,
                  ),
                },
            );
        } else {
          r = checkInVerdict(list, {
            eventId: event.id,
            code,
            gate,
            now: now(),
            localUsed,
            allowGate: opts.allowGate,
          });
          if (r.verdict === "valid") {
            const ci: CheckIn = {
              id: `local-${code}`,
              ticketId: r.ticket!.id,
              eventId: event.id,
              at: now().toISOString(),
              gate,
              deviceId: DEVICE,
              staffId: ctx.data!.user.id,
              offlineSynced: false,
            };
            setQueue((q) => [
              ...q,
              {
                code,
                gate,
                at: ci.at,
                deviceId: DEVICE,
                ticketId: ci.ticketId,
                checkIn: ci,
              },
            ]);
            r = { ...r, checkIn: ci };
          }
        }
      } catch (e) {
        notify.error("Couldn't check the ticket.", {
          description: errorText(e as ApiError),
        });
        setBusy(false);
        return;
      }
      setBusy(false);
      if (sound) beep(r.verdict === "valid");
      const shown = { ...r, code, at: Date.now() };
      setResult(shown);
      setHold(false);
      setRecent((x) => [shown, ...x].slice(0, 12));
    },
    [event, list, online, gate, localUsed, ctx.data, sound],
  );

  const undo = async (r: VerdictResult & { code: string }) => {
    if (!r.checkIn) return;
    if (r.checkIn.id.startsWith("local-"))
      setQueue((q) => q.filter((x) => x.code !== r.code));
    else {
      await eventsApi.undoCheckIn(r.checkIn.id);
      setList(
        (l) =>
          l && {
            ...l,
            checkIns: l.checkIns.filter((c) => c.id !== r.checkIn!.id),
            tickets: l.tickets.map((t) =>
              t.id === r.ticket!.id ? { ...t, status: "valid" } : t,
            ),
          },
      );
    }
    setResult(undefined);
    notify.info("Check-in undone");
  };

  // Valid auto-returns to scanning after 2 s unless the panel is touched.
  useEffect(() => {
    if (!result || result.verdict !== "valid" || hold) return;
    const t = setTimeout(() => setResult(undefined), AUTO_MS);
    const i = setInterval(() => setNowMs(Date.now()), 250);
    return () => (clearTimeout(t), clearInterval(i));
  }, [result, hold]);
  useEffect(() => {
    if (!result && camera !== "on") manualRef.current?.focus();
  }, [result, camera]);

  const canOverride = useCan("events", "edit", { department: "events" });
  if (ctx.error && !ctx.data) {
    const code = (ctx.error as ApiError).code;
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        {code === "forbidden" ? (
          <NoAccess module="Door check-in" title="You're not assigned to this event's door staff." />
        ) : (
          <ErrorState
            title="Couldn't open check-in."
            description={errorText(ctx.error)}
            onRetry={ctx.retry}
          />
        )}
      </div>
    );
  }
  if (listErr)
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ErrorState
          title="Couldn't download the ticket list."
          description={errorText(listErr)}
          onRetry={() => void loadList()}
        />
      </div>
    );
  if (!ctx.data || !list || !counter || !event)
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ProcessingState
          title={`Downloading ${ctx.data?.counter.sold ?? ""} tickets for offline use…`}
          description="Scanning keeps working if the connection drops."
        />
      </div>
    );

  const pct = counter.sold ? counter.checkedIn / counter.sold : 0;
  const siblingsLeft =
    result?.position?.siblings.filter(
      (t) =>
        t.id !== result.ticket?.id &&
        t.status === "valid" &&
        !localUsed.has(t.code) &&
        !list.checkIns.some((c) => c.ticketId === t.id),
    ) ?? [];
  const leftMs =
    result && result.verdict === "valid" && !hold
      ? Math.max(0, AUTO_MS - (Math.max(nowMs, result.at) - result.at))
      : 0;
  const doorsClosed =
    Date.parse(doorsAt(event)) > now().getTime() && !event.doorsOpenedAt;

  const panel = result ? (
    <div
      role="alert"
      aria-live="assertive"
      onPointerDown={() => setHold(true)}
      className={cn(
        "absolute inset-0 flex flex-col overflow-y-auto p-5",
        TONE_BG[V[result.verdict].tone],
      )}
    >
      <div className="flex flex-col items-center gap-2 pt-4 text-center [&_svg]:size-16">
        {V[result.verdict].icon}
        <p className="text-3xl font-black tracking-wide">
          {V[result.verdict].word}
        </p>
        <p className="max-w-sm text-base font-medium opacity-95">
          {verdictText(result, gate, staffName)}
        </p>
      </div>
      {result.ticket ? (
        <div className="mx-auto mt-5 w-full max-w-sm rounded-card bg-surface p-4 text-ink shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <Chip tone={result.verdict === "valid" ? "success" : "neutral"}>
              {result.ticketType?.name}
            </Chip>
            <span className="text-xs text-ink-4">
              {result.position
                ? `Ticket ${result.position.index} of ${result.position.of}`
                : null}
            </span>
          </div>
          <p className="mt-2 text-lg font-semibold">
            {result.verdict === "already-used"
              ? `Ask for ID: ${result.sale?.buyerName}`
              : result.sale?.buyerName}
          </p>
          <p className="font-mono text-sm">{result.ticket.code}</p>
          {result.sale ? (
            <p className="mt-1 text-xs text-ink-4">
              {result.sale.channel === "comp"
                ? "Complimentary"
                : `Paid ${formatRWF(result.sale.total)} · ${result.sale.method.toUpperCase()}`}{" "}
              · {day(result.sale.soldAt)}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mx-auto mt-4 font-mono text-lg">{result.code}</p>
      )}
      <div className="mx-auto mt-auto flex w-full max-w-sm flex-col gap-2 pt-6">
        {result.verdict === "valid" && siblingsLeft.length ? (
          <Button
            size="lg"
            variant="secondary"
            onClick={() =>
              void scan(siblingsLeft[0]!.code).then(() =>
                toast.success(
                  `Ticket ${result.position!.of - siblingsLeft.length + 1} of ${result.position!.of} checked in`,
                ),
              )
            }
          >
            Check in {ordinal(result.position!.of - siblingsLeft.length + 1)}{" "}
            ticket
          </Button>
        ) : null}
        {result.verdict === "wrong-gate" && canOverride ? (
          <Button
            size="lg"
            variant="secondary"
            onClick={() => void scan(result.code, { allowGate: true })}
          >
            Allow anyway
          </Button>
        ) : null}
        {result.verdict === "not-yet-open" && canOverride ? (
          <Button
            size="lg"
            variant="secondary"
            onClick={() =>
              void eventsApi.openDoors(event.id).then(() => {
                ctx.retry();
                void loadList();
                notify.success("Doors are open. Scanning has started.");
                setResult(undefined);
              })
            }
          >
            <DoorOpenIcon /> Open doors now
          </Button>
        ) : null}
        {result.verdict === "already-used" && ctx.data.supervisor?.phone ? (
          <Button size="lg" variant="secondary" asChild>
            <a href={`tel:${ctx.data.supervisor.phone}`}>
              <PhoneIcon /> Call supervisor
            </a>
          </Button>
        ) : null}
        <div className="flex gap-2">
          {result.verdict === "valid" ? (
            <Button
              variant="ghost"
              className="flex-1 text-current hover:bg-white/15"
              onClick={() => void undo(result)}
            >
              <Undo2Icon /> Undo
            </Button>
          ) : null}
          <Button
            size="lg"
            variant="outline" className="flex-1 border-0 bg-white text-ink hover:bg-white/90"
            onClick={() => setResult(undefined)}
          >
            {result.verdict === "valid" && leftMs
              ? `Next scan in ${Math.ceil(leftMs / 1000)} s`
              : "Scan next"}
          </Button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="flex min-h-dvh flex-col bg-ink text-white lg:bg-canvas lg:text-ink">
      <header className="flex items-center gap-3 border-b border-white/10 bg-ink px-3 py-2.5 text-white">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back to event"
          className="text-white hover:bg-white/10"
          onClick={() =>
            queue.length ? setLeaving(true) : router.push(`/events/${slug}`)
          }
        >
          <ArrowLeftIcon />
        </Button>
        <EventPoster
          event={event}
          ratio="1/1"
          className="size-9 shrink-0 rounded-[8px]"
          sizes="36px"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{event.name}</p>
          <p className="truncate text-xs text-white/70">
            {gate} · {ctx.data.user.name.split(" ")[0]}{" "}
            {ctx.data.user.name.split(" ")[1]?.[0]}.
          </p>
        </div>
        <OfflineSyncBadge
          online={online}
          queued={queue.length}
          syncing={syncing}
        />
        <ActionMenu
          label="Check-in options"
          items={[
            {
              label: "Manual entry",
              icon: <KeyboardIcon />,
              onSelect: () => setCamera("off"),
            },
            {
              label: camera === "on" ? "Turn camera off" : "Use camera",
              icon: <ScanLineIcon />,
              onSelect: () => setCamera(camera === "on" ? "off" : "on"),
            },
            {
              label: sound ? "Sound off" : "Sound on",
              icon: sound ? <VolumeXIcon /> : <Volume2Icon />,
              onSelect: () => setSound(!sound),
            },
            {
              label: "Switch gate",
              icon: <ShuffleIcon />,
              onSelect: () => setGateOpen(true),
            },
            {
              label: "Sync now",
              icon: <RefreshCwIcon />,
              disabled: !online,
              onSelect: () =>
                queue.length
                  ? void sync()
                  : void loadList().then(() =>
                      notify.success("Ticket list up to date."),
                    ),
            },
          ]}
        />
      </header>
      {!online ? (
        <div
          role="status"
          className="bg-warning px-4 py-2 text-center text-sm font-medium text-ink"
        >
          Offline — other gates&apos; scans may not show. {queue.length} scan
          {queue.length === 1 ? "" : "s"} will sync when back online.
        </div>
      ) : null}
      {doorsClosed ? (
        <div className="flex items-center justify-between gap-3 bg-info-tint px-4 py-2 text-sm text-ink">
          <span>
            Doors open at {hm(doorsAt(event))} · {eventWhen(event.startsAt)}
          </span>
          {canOverride ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void eventsApi.openDoors(event.id).then(() => {
                  ctx.retry();
                  notify.success("Doors are open. Scanning has started.");
                })
              }
            >
              <DoorOpenIcon /> Open doors now
            </Button>
          ) : null}
        </div>
      ) : null}
      <section
        aria-label="Checked in"
        className="bg-ink px-4 pt-3 pb-4 text-white"
      >
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-white/70">Checked in</span>
          <span
            aria-live="polite"
            className="text-2xl font-semibold tabular-nums"
          >
            {counter.checkedIn.toLocaleString("en-US")}{" "}
            <span className="text-base font-normal text-white/60">
              / {counter.sold.toLocaleString("en-US")} sold
            </span>
          </span>
        </div>
        <div role="progressbar" aria-label="Checked in of sold" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${pct * 100}%` }} /></div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/80 tabular-nums">
          {counter.byType.map((t) => (
            <span key={t.ticketType.id}>
              {t.ticketType.name} {t.checkedIn}/{t.sold}
            </span>
          ))}
        </div>
      </section>
      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)] lg:gap-6 lg:p-6">
        <div className="relative min-h-[52dvh] flex-1 overflow-hidden bg-black lg:rounded-card">
          {camera === "on" ? (
            <>
              <QrScanner
                paused={Boolean(result) || busy}
                onCode={(c) => void scan(c)}
                onDenied={() => setCamera("denied")}
              />
              <ScanFrame shape="square" tone="white" />
              <p className="absolute inset-x-0 bottom-4 text-center text-sm font-medium text-white">
                Point at the ticket QR
              </p>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
              {camera === "denied" ? (
                <CameraOffIcon className="size-10 text-white/70" />
              ) : (
                <KeyboardIcon className="size-10 text-white/70" />
              )}
              <p className="font-semibold">
                {camera === "denied" ? "Camera blocked" : "Manual entry"}
              </p>
              <p className="max-w-xs text-sm text-white/70">
                {camera === "denied"
                  ? "Allow camera in browser settings, or type the ticket code / search by name or phone."
                  : "Type the ticket code or use a USB scanner."}
              </p>
            </div>
          )}
          {panel}
        </div>
        <div className="flex flex-col gap-3 bg-surface p-4 text-ink lg:rounded-card lg:border lg:border-line lg:shadow-xs">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void scan(manual).then(() => setManual(""));
            }}
          >
            <Input
              ref={manualRef}
              aria-label="Ticket code"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="TKT-JZ-00413"
              className="font-mono uppercase"
              autoCapitalize="characters"
            />
            <Button type="submit" loading={busy} disabled={!manual.trim()}>
              Check
            </Button>
          </form>
          <Button variant="outline" onClick={() => setSearchOpen(true)}>
            <SearchIcon /> Search name or phone
          </Button>
          {recent.length ? (
            <div>
              <h2 className="mb-1 text-xs font-semibold tracking-wide text-ink-4 uppercase">
                Recent scans
              </h2>
              <ul className="divide-y divide-divider text-sm">
                {recent.map((r) => (
                  <li
                    key={`${r.code}-${r.at}`}
                    className="flex items-center gap-2 py-1.5"
                  >
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        {
                          success: "bg-success",
                          danger: "bg-danger",
                          warning: "bg-warning",
                          info: "bg-info",
                        }[V[r.verdict].tone],
                      )}
                      aria-hidden
                    />
                    <span className="font-mono text-xs">{r.code}</span>
                    <span className="truncate text-ink-3">
                      {r.sale?.buyerName}
                    </span>
                    <span className="ml-auto text-xs font-semibold">
                      {V[r.verdict].word}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-ink-4">Last scan: none yet</p>
          )}
          <div className="max-lg:hidden">
            <TicketSplitBar
              compact
              categories={counter.byType.map((t) => ({
                name: t.ticketType.name,
                sold: t.checkedIn,
                quantity: t.sold,
              }))}
              showLegend
            />
          </div>
        </div>
      </div>
      <SearchSheet
        open={searchOpen}
        onOpenChange={setSearchOpen}
        list={list}
        eventId={event.id}
        onPick={(code) => (setSearchOpen(false), void scan(code))}
      />
      <Modal
        open={gateOpen}
        onOpenChange={setGateOpen}
        title="Switch gate"
        size="sm"
      >
        <div
          role="radiogroup"
          aria-label="Gate"
          className="flex flex-col gap-2"
        >
          {gates.map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={g === gate}
              onClick={() => {
                setGate(g);
                setGateOpen(false);
                notify.info(`Now scanning at ${g}.`);
              }}
              className={cn(
                "rounded-control border px-4 py-3 text-left text-sm font-medium",
                g === gate
                  ? "border-brand bg-brand-tint text-brand-ink"
                  : "border-line",
              )}
            >
              {g}
            </button>
          ))}
        </div>
      </Modal>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={`${queue.length} scan${queue.length === 1 ? "" : "s"} not synced yet.`}
        description="They stay on this device and sync next time you open check-in online. Leave anyway?"
        confirmLabel="Leave"
        onConfirm={() => router.push(`/events/${slug}`)}
      />
    </div>
  );
}
const ordinal = (n: number) =>
  `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;

function SearchSheet({
  open,
  onOpenChange,
  list,
  eventId,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  list: CheckInList;
  eventId: string;
  onPick: (code: string) => void;
}) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const hits =
    needle.length < 2
      ? []
      : list.ticketSales
          .filter(
            (s) =>
              s.eventId === eventId &&
              (s.buyerName.toLowerCase().includes(needle) ||
                s.buyerPhone
                  ?.replace(/\D/g, "")
                  .includes(needle.replace(/\D/g, "") || "~")),
          )
          .slice(0, 20)
          .flatMap((s) =>
            list.tickets
              .filter((t) => t.saleId === s.id)
              .map((t) => ({
                t,
                s,
                type: list.ticketTypes.find((x) => x.id === t.ticketTypeId),
              })),
          );
  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      title="Search name or phone"
    >
      <div className="flex flex-col gap-3">
        <Input
          autoFocus
          aria-label="Name or phone"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Grace or 0788…"
        />
        {needle.length >= 2 && !hits.length ? (
          <EmptyState
            title="No ticket holder found"
            description="Check the spelling or ask for the SMS ticket."
          />
        ) : (
          <ul className="divide-y divide-divider">
            {hits.map(({ t, s, type }) => (
              <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{s.buyerName}</p>
                  <p className="text-xs text-ink-4">
                    {type?.name} · <span className="font-mono">{t.code}</span>
                  </p>
                </div>
                <Button size="sm" onClick={() => onPick(t.code)}>
                  Check in
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SidePanel>
  );
}

/** /events/check-in: pick today's (or next) event and a gate. */
export function CheckInPicker() {
  const q = useQuery(() => eventsApi.listEvents(), []);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load events."
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <ProcessingState title="Loading events…" />;
  const rows = q.data
    .filter((r) => r.event.status === "on-sale")
    .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <h1 className="text-[24px] font-semibold md:text-[30px]">Check-in</h1>
      <p className="text-sm text-ink-4">
        Pick the event and your gate. The ticket list downloads so scanning
        keeps working offline.
      </p>
      {!rows.length ? (
        <EmptyState
          icon={<ScanLineIcon />}
          title="No events to check in."
          description="Events show here once tickets are on sale."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li
              key={r.event.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-line bg-surface p-3 shadow-xs"
            >
              <EventPoster
                event={r.event}
                ratio="1/1"
                className="size-16 shrink-0 rounded-[10px]"
                sizes="64px"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-balance">{r.event.name}</p>
                <p className="text-sm text-ink-4">
                  {eventWhen(r.event.startsAt)} · {r.summary.checkedIn}/
                  {r.summary.sold} in
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                {(r.event.gates?.length ? r.event.gates : ["Gate 1"]).map(
                  (g) => (
                    <Button key={g} size="sm" variant="outline" asChild>
                      <Link
                        href={`/events/${r.event.slug}/check-in?gate=${encodeURIComponent(g)}`}
                      >
                        {g}
                      </Link>
                    </Button>
                  ),
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Banner tone="info">
        Tip: on a phone, add check-in to your home screen for a full-screen
        scanner.
      </Banner>
    </div>
  );
}
