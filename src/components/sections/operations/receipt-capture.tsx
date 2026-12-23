"use client";

import { useOpsDb } from "@/data/api/ops-db";
import { useRouter } from "next/navigation";
import {  useState } from "react";
import { CameraCapture } from "@/components/blocks/mobile";
import { ErrorState } from "@/components/blocks/states";
import { useQuery } from "@/data/api";
import { receiptsApi } from "@/data/api";
import type { ReceiptFields } from "@/data/api/receipts";
import { today } from "@/data/clock";
import { newKey } from "@/data/http/client";
import { receiptContext, suggestLine } from "@/data/selectors/receipts";
import type { Requisition } from "@/domain";
import { useOnline } from "@/hooks/use-online";
import { rememberThumb } from "@/hooks/use-receipt-queue";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { enqueueReceipt } from "@/lib/receipt-queue";
import type { ReadResult } from "@/lib/receipt-reader";
import { parseAsInteger } from "@/lib/url-parsers";
import { useQueryState } from "@/lib/url-state";
import { requisitionError } from "./requisition-parts";
import { ReceiptCheckSheet } from "./receipt-check-sheet";

type Data = Awaited<ReturnType<typeof receiptsApi.getReceipts>>;

/** Photo/file → server read → check sheet → save (online) or queue (offline). Shared by the camera and the desktop dropzone. */
export function useReceiptFlow(
  d: Data | undefined,
  askedLine?: number,
  onSaved?: () => void,
) {
  const db = useOpsDb("requisition", d?.requisition.id);
  const [uploadKey, setUploadKey] = useState<string>();
  const online = useOnline();
  const [photo, setPhoto] = useState<{
    blob: Blob;
    url: string;
    source: ReceiptFields["source"];
    name?: string;
  }>();
  const [result, setResult] = useState<ReadResult | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [count, setCount] = useState(0);
  const [lastThumb, setLastThumb] = useState<string>();
  const r = d?.requisition;

  const start = async (
    blob: Blob,
    source: ReceiptFields["source"],
    name?: string,
  ) => {
    if (!d || !r) return;
    setPhoto({ blob, url: URL.createObjectURL(blob), source, name });
    setResult(null);
    setOpen(true);
    const line = suggestLine(d, undefined, askedLine).index;
    setUploadKey(undefined);
    const ctx = {
      payee: r.payee.name,
      payeeTin: r.payee.tin,
      lineAmount: d.lines[line]!.amount,
      paidAt: d.paidAt ?? today(),
      seed: `${r.ref}-${line}`,
    };
    // Offline or a failed read: the fields are typed by hand and the photo uploads with the save.
    const res = await receiptsApi.readReceipt(r.ref, blob, ctx).catch(() => ({ confidence: 0, uploadKey: undefined }));
    setUploadKey(res.uploadKey);
    setResult(res);
  };

  const save = async (f: Omit<ReceiptFields, "source">) => {
    if (!r || !photo) return;
    const fields: ReceiptFields = {
      ...f,
      source: photo.source,
      fileName: photo.name,
      uploadKey,
      idempotencyKey: newKey(),
    };
    setSaving(true);
    try {
      if (!online) {
        await enqueueReceipt(r.ref, fields, photo.blob);
        notify.info("Saved offline · will upload when you're back online");
      } else {
        const row = await receiptsApi.saveReceipt(r.ref, fields, photo.blob);
        rememberThumb(row.id, photo.blob);
        toastUndo("Receipt saved", async () => {
          try {
            await receiptsApi.removeReceipt(r.ref, row.id);
            notify.info("Receipt removed");
          } catch (e) {
            notify.error("Couldn't undo.", { description: errorText(e) });
          }
        });
      }
      setCount((n) => n + 1);
      setLastThumb(photo.url);
      setOpen(false);
      onSaved?.();
    } catch (e) {
      notify.error("Couldn't save the receipt.", { description: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const sheet = d && r && (
    <ReceiptCheckSheet
      open={open}
      onOpenChange={(o) => !saving && setOpen(o)}
      photoUrl={photo?.url}
      result={result}
      lines={d.lines}
      line={suggestLine(d, result?.total, askedLine).index}
      payeeTin={r.payee.tin}
      ctxFor={(line) =>
        receiptContext(db.receipts, r as Requisition, line, today())
      }
      onSave={(f) => void save(f)}
      onRetake={() => setOpen(false)}
      saving={saving}
    />
  );
  return {
    start,
    sheet,
    count,
    lastThumb,
    reopen: () => photo && setOpen(true),
    open,
  };
}

/** S64 `/requisitions/[reqRef]/receipts/scan?line=`: full-screen camera. */
export function ReceiptCaptureScreen({ reqRef }: { reqRef: string }) {
  const router = useRouter();
  const q = useQuery(() => receiptsApi.getReceipts(reqRef), [reqRef]);
  const [line] = useQueryState("line", { ...parseAsInteger, default: -1 });
  const back = `/requisitions/${encodeURIComponent(reqRef)}/receipts`;
  const flow = useReceiptFlow(q.data, line >= 0 ? line : undefined);
  const d = q.data;
  if (q.error && !d)
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas p-4">
        <ErrorState
          title="Couldn't open the camera for this request"
          description={requisitionError(q.error)}
          onRetry={q.retry}
        />
      </div>
    );
  const lineName = d && line >= 0 ? d.lines[line]?.name : undefined;
  return (
    <>
      <CameraCapture
        title={`Receipt for ${reqRef}${lineName ? ` · ${lineName}` : ""}`}
        onClose={() => router.push(back)}
        onDone={() => router.push(back)}
        count={flow.count}
        lastThumb={flow.lastThumb}
        onOpenLast={flow.reopen}
        enabled={!flow.open}
        busy={flow.open && !d}
        pill={
          d
            ? {
                text: flow.count
                  ? `${flow.count} saved · next receipt`
                  : "Fit the receipt in the frame",
              }
            : undefined
        }
        onCapture={(b) => void flow.start(b, "scan")}
        onUpload={(f) => void flow.start(f, "upload", f.name)}
      />
      {flow.sheet}
    </>
  );
}
