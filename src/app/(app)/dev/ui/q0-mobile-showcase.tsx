"use client";

import {
  BuildingIcon,
  CheckIcon,
  FileTextIcon,
  MessageCircleQuestionIcon,
  ShieldIcon,
  ShoppingCartIcon,
  TicketIcon,
  XIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  ApprovalCard,
  CameraCapture,
  CoverageCard,
  MobileActionBar,
  ReadFieldRow,
  ReasonChips,
  ReceiptLineCard,
  SwipeAction,
  UploadQueueList,
} from "@/components/blocks/mobile";
import { ResponsiveSheet } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DragHandle,
  OverlayPill,
  ScanFrame,
  ShutterButton,
  StateIcon,
} from "@/components/ui/mobile";
import { Textarea } from "@/components/ui/textarea";
import { toastUndo } from "@/lib/feedback";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium text-ink-3">{title}</h3>
      {children}
    </section>
  );
}

/** 390-wide phone frame so phone parts read at their real size on desktop. */
function Phone({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <div
      className={`relative mx-auto h-[640px] w-full max-w-[390px] overflow-hidden rounded-[32px] border-8 border-ink shadow-dialog ${dark ? "bg-black" : "bg-canvas"}`}
    >
      {children}
    </div>
  );
}

const receiptPhoto = (
  <div className="grid size-full place-items-center bg-[radial-gradient(circle_at_50%_40%,#3a3833,#111)]">
    <div className="w-[62%] rotate-[-4deg] rounded-sm bg-[#f6f3ec] p-4 font-mono text-[11px] leading-relaxed text-ink shadow-xl">
      <p className="font-bold">KIGALI STAGE CO LTD</p>
      <p>TIN 109 887 214</p>
      <p>EBM SDC-0042-118734</p>
      <p>21/12/2026</p>
      <p className="mt-2 border-t border-ink/30 pt-2">TOTAL 1,180,000</p>
      <p>VAT 180,000</p>
    </div>
  </div>
);

export function Q0MobileShowcase() {
  const [sheet, setSheet] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState<string>();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tin, setTin] = useState("109887214");
  const [total, setTotal] = useState("1,180,000");
  const [tinEdited, setTinEdited] = useState(false);
  const [queue, setQueue] = useState([
    {
      id: "1",
      label: "Receipt · Sound system rental",
      detail: "Captured 14:05",
      state: "uploading" as const,
    },
    {
      id: "2",
      label: "Receipt · Transport & rigging",
      detail: "Captured 14:07",
      state: "failed" as const,
    },
    {
      id: "3",
      label: "Receipt · Stage build",
      detail: "Captured 14:02",
      state: "done" as const,
    },
    {
      id: "4",
      label: "Other proof · Fuel",
      detail: "Captured 14:09",
      state: "queued" as const,
    },
  ] as {
    id: string;
    label: string;
    detail: string;
    state: "queued" | "uploading" | "failed" | "done";
  }[]);

  const approve = (ref: string) =>
    toastUndo(`Approved ${ref}`, () => {
      toast("Approval undone");
    });
  const menu = (ref: string) => [
    { label: "Approve", icon: <CheckIcon />, onSelect: () => approve(ref) },
    {
      label: "Ask for info",
      icon: <MessageCircleQuestionIcon />,
      onSelect: () => toast("Ask sheet"),
    },
    "separator" as const,
    {
      label: "Reject…",
      icon: <XIcon />,
      danger: true,
      onSelect: () => setSheet("reject"),
    },
  ];
  const rejectOk = !!reason && (reason !== "Other" || note.trim().length >= 10);

  return (
    <div className="flex flex-col gap-10">
      <Block title="Atoms · StateIcon (tones × sizes), DragHandle, ShutterButton, ScanFrame, OverlayPill">
        <div className="flex flex-wrap items-end gap-4">
          {(
            [
              "brand",
              "danger",
              "neutral",
              "warning",
              "success",
              "info",
            ] as const
          ).map((t) => (
            <StateIcon key={t} tone={t}>
              <FileTextIcon />
            </StateIcon>
          ))}
          <StateIcon size="sm">
            <FileTextIcon />
          </StateIcon>
          <StateIcon size="lg">
            <FileTextIcon />
          </StateIcon>
          <div className="w-24 rounded-[12px] border border-line bg-surface py-3">
            <DragHandle />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ["brand", "Receipt found · hold still", "neutral"],
              ["success", "Captured", "success"],
              ["danger", "Too dark — try the flash", "warning"],
            ] as const
          ).map(([tone, text, pt]) => (
            <div
              key={tone}
              className="relative grid h-56 place-items-start justify-center overflow-hidden rounded-card bg-black pt-3"
            >
              <ScanFrame tone={tone} />
              <OverlayPill tone={pt}>{text}</OverlayPill>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-6 rounded-card bg-black p-4">
          <ShutterButton onPress={() => toast("Snap")} />
          <ShutterButton onPress={() => undefined} busy />
          <ShutterButton onPress={() => undefined} disabled />
        </div>
      </Block>

      <Block title="ApprovalCard + SwipeAction (swipe right approves with Undo, left opens reject sheet; long-press / ⋯ for menu)">
        <div className="mx-auto flex w-full max-w-[420px] flex-col gap-3">
          <SwipeAction
            onSwipeRight={() => approve("Landlord payout")}
            onSwipeLeft={() => setSheet("reject")}
            actions={menu("Landlord payout")}
          >
            <ApprovalCard
              icon={<BuildingIcon />}
              title="Landlord payout – Nzeyimana"
              department="Real Estate"
              amount={4725000}
              waitingDays={18}
            />
          </SwipeAction>
          <SwipeAction
            onSwipeLeft={() => setSheet("reject")}
            actions={menu("KK Security")}
          >
            <ApprovalCard
              icon={<ShieldIcon />}
              title="KK Security Ltd – Office guards Dec"
              department="Admin"
              amount={510000}
              waitingDays={4}
            />
          </SwipeAction>
          <SwipeAction
            onSwipeRight={() => setSheet("approve")}
            onSwipeLeft={() => setSheet("reject")}
            actions={menu("REQ-2026-0066")}
          >
            <ApprovalCard
              icon={<TicketIcon />}
              title="REQ-2026-0066 · Kigali Jazz Night stage"
              department="Patrick Nshuti · Events"
              amount={1850000}
              waitingDays={2}
              status={{ label: "Manager approved", tone: "success" }}
            />
          </SwipeAction>
          <SwipeAction disabled actions={menu("Restock")}>
            <ApprovalCard
              icon={<ShoppingCartIcon />}
              title="Restock – 120 pcs"
              department="E-commerce"
              amount={2640000}
              waitingDays={0}
            />
          </SwipeAction>
        </div>
      </Block>

      <Block title="ResponsiveSheet (bottom sheet on phone, modal from md) · ReasonChips · MobileActionBar">
        <Phone>
          <div className="flex h-full flex-col">
            <div className="flex-1 overflow-y-auto p-4">
              <p className="text-2xl font-semibold tabular-nums">
                1,850,000 RWF
              </p>
              <p className="mt-1 font-medium">
                Countdown stage build – Kigali Jazz Night
              </p>
              <p className="text-sm text-ink-4">
                Patrick Nshuti · Events &amp; Ticketing · 19 Dec
              </p>
            </div>
            <MobileActionBar className="static">
              <Button variant="outline" onClick={() => setSheet("reject")}>
                Reject
              </Button>
              <Button variant="outline">Ask</Button>
              <Button onClick={() => setSheet("approve")}>
                Approve 1,850,000
              </Button>
            </MobileActionBar>
          </div>
        </Phone>
        <ResponsiveSheet
          open={sheet === "approve"}
          onOpenChange={(o) => !o && setSheet(null)}
          dismissible={!busy}
          title="Approve 1,850,000 RWF?"
          description="Payment will be queued to Kigali Stage Co via MTN MoMo. Patrick Nshuti will be told."
          footnote="Within your limit of 5,000,000 RWF"
          footer={
            <>
              <Button
                loading={busy}
                onClick={() => {
                  setBusy(true);
                  setTimeout(() => {
                    setBusy(false);
                    setSheet(null);
                    approve("REQ-2026-0066");
                  }, 800);
                }}
              >
                Approve
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setSheet(null)}
              >
                Cancel
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Textarea placeholder="Add a note (optional)" aria-label="Note" />
            <label className="flex min-h-12 items-center gap-3 text-sm">
              <Checkbox /> Pay now from Bank of Kigali – Main
            </label>
          </div>
        </ResponsiveSheet>
        <ResponsiveSheet
          open={sheet === "reject"}
          onOpenChange={(o) => !o && setSheet(null)}
          title="Reject REQ-2026-0066?"
          description="Patrick Nshuti will be told why. Nothing is paid."
          footer={
            <>
              <Button
                variant="danger"
                disabled={!rejectOk}
                onClick={() => {
                  setSheet(null);
                  toast.success("Rejected — Patrick Nshuti told");
                }}
              >
                Reject
              </Button>
              <Button variant="ghost" onClick={() => setSheet(null)}>
                Cancel
              </Button>
            </>
          }
        >
          <ReasonChips
            options={[
              "Over budget",
              "Missing quotes",
              "Wrong supplier",
              "Not needed now",
            ]}
            value={reason}
            onChange={setReason}
            note={note}
            onNoteChange={setNote}
          />
        </ResponsiveSheet>
      </Block>

      <Block title="ReadFieldRow (read · low confidence · not read · edited · error) + ReceiptLineCard + CoverageCard">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-card border border-line bg-surface">
            <ReadFieldRow
              label="Supplier"
              value="Kigali Stage Co Ltd"
              confidence={0.96}
              onChange={() => undefined}
            />
            <ReadFieldRow
              label="TIN"
              value={tin}
              display={tin.replace(/(\d{3})(?=\d)/g, "$1 ")}
              confidence={0.93}
              edited={tinEdited}
              inputMode="numeric"
              status={
                /^\d{9}$/.test(tin)
                  ? { tone: "success", text: "Matches payee" }
                  : undefined
              }
              error={/^\d{9}$/.test(tin) ? undefined : "TIN must be 9 digits"}
              onChange={(v) => {
                setTin(v.replace(/\D/g, ""));
                setTinEdited(true);
              }}
            />
            <ReadFieldRow
              label="EBM number"
              value="SDC-0042-118734"
              confidence={0.9}
              status={{ tone: "success", text: "Valid format" }}
              onChange={() => undefined}
            />
            <ReadFieldRow
              label="Date"
              value="21 Dec 2026"
              confidence={0.55}
              onChange={() => undefined}
            />
            <ReadFieldRow
              label="Total"
              value={total}
              inputMode="numeric"
              onChange={setTotal}
            />
            <ReadFieldRow
              label="VAT (18% incl.)"
              value=""
              onChange={() => undefined}
            />
          </div>
          <div className="flex flex-col gap-3">
            <CoverageCard paid={1850000} covered={1180000} due="28 Dec" />
            <CoverageCard paid={1850000} covered={1180000} returned={670000} />
            <CoverageCard paid={1850000} covered={1880000} />
            <ReceiptLineCard
              name="Stage build – labour & materials"
              amount={1180000}
              state="covered"
              thumbSrc="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'><rect width='10' height='10' fill='%23eee'/></svg>"
              onOpen={() => toast("Open viewer")}
            />
            <ReceiptLineCard
              name="Sound system rental"
              amount={520000}
              state="needs"
              onScan={() => toast("Open camera ?line=2")}
            />
            <ReceiptLineCard
              name="Transport & rigging"
              amount={150000}
              state="queued"
            />
          </div>
        </div>
      </Block>

      <Block title="UploadQueueList (queued · uploading · failed · done)">
        <div className="max-w-lg">
          <UploadQueueList
            items={queue}
            onRetry={(id) =>
              setQueue((q) =>
                q.map((i) => (i.id === id ? { ...i, state: "uploading" } : i)),
              )
            }
          />
        </div>
      </Block>

      <Block title="CameraCapture (demo preview; live camera only on the real capture route)">
        <div className="grid gap-6 lg:grid-cols-2">
          <Phone dark>
            <div className="[&>div]:h-full! h-full">
              <CameraCapture
                title="Receipt for REQ-2026-0066"
                preview={receiptPhoto}
                pill={{ text: "Receipt found · hold still" }}
                count={1}
                onClose={() => toast("Close")}
                onCapture={() => toast("Captured")}
                onUpload={(f) => toast(`Uploaded ${f.name}`)}
                onDone={() => toast("Done")}
              />
            </div>
          </Phone>
          <Phone dark>
            <div className="[&>div]:h-full! h-full">
              <CameraCapture
                title="Receipt for REQ-2026-0066"
                preview={<div className="size-full bg-ink" />}
                pill={{ text: "Too dark — try the flash", tone: "warning" }}
                frameTone="white"
                busy
                onClose={() => undefined}
                onCapture={() => undefined}
                onUpload={() => undefined}
              />
            </div>
          </Phone>
        </div>
      </Block>
    </div>
  );
}
