"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Receipt } from "@/domain";
import { receiptsApi } from "@/data/api";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify } from "@/lib/feedback";
import {
  flushQueue,
  loadQueue,
  queuedReceipts,
  subscribeQueue,
  type QueuedReceipt,
} from "@/lib/receipt-queue";
import { paintReceipt } from "@/lib/receipt-reader";

const EMPTY: QueuedReceipt[] = [];

/** Receipts captured offline and not yet uploaded (all requests). */
export function useReceiptQueue() {
  useEffect(() => void loadQueue(), []);
  return useSyncExternalStore(subscribeQueue, queuedReceipts, () => EMPTY);
}

const send = (q: QueuedReceipt) =>
  receiptsApi
    .saveReceipt(q.reqRef, q.fields, q.photo)
    .then((r) => q.photo && rememberThumb(r.id, q.photo));

/** Upload queued receipts now (or one, for Retry); toasts the outcome. */
export async function sendQueuedReceipts(only?: string) {
  try {
    const { sent, failed } = await flushQueue(send, { only });
    if (sent)
      notify.success(`${sent} receipt${sent === 1 ? "" : "s"} uploaded`);
    if (failed)
      notify.error(
        `Upload failed for ${failed} receipt${failed === 1 ? "" : "s"}`,
        { description: "Open the request to retry." },
      );
  } catch (e) {
    notify.error("Couldn't upload the receipts.", {
      description: errorText(e),
    });
  }
}

/** Mounted once in the shell: uploads the queue on start and whenever the connection comes back. */
export function useReceiptQueueSync() {
  const online = useOnline();
  const queue = useReceiptQueue();
  const waiting = queue.filter((q) => q.state === "queued").length;
  useEffect(() => {
    if (online && waiting) void sendQueuedReceipts();
  }, [online, waiting]);
  return queue.length;
}

// shortcut: photos live in memory for the session (no file storage in the demo); saved receipts without one get a painted thumbnail.
const thumbs = new Map<string, string>();
export function rememberThumb(id: string, photo: Blob) {
  thumbs.set(id, URL.createObjectURL(photo));
}
export function useReceiptThumb(r: Receipt | undefined) {
  const [painted, setPainted] = useState<string>();
  const known = r ? thumbs.get(r.id) : undefined;
  useEffect(() => {
    if (!r || known) return;
    let url: string | undefined;
    void paintReceipt({
      vendor: r.vendor,
      tin: r.tin,
      ebm: r.ebmNumber,
      date: r.date,
      total: r.amount,
      vat: r.vat,
    }).then((b) => {
      if (!b) return;
      url = URL.createObjectURL(b);
      thumbs.set(r.id, url);
      setPainted(url);
    });
  }, [r, known]);
  return known ?? painted;
}
