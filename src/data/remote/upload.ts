/**
 * Presigned upload: `POST /uploads` → PUT to storage. Returns the `uploadKey`; confirm it with the
 * owning command (`POST /documents { uploadKey, name, folder }`, `…/receipts/scan { uploadKey }`, …).
 */
import { ApiError } from "../http/errors.ts";
import { http } from "../http/client.ts";
import { outbox, type Queued } from "../../lib/outbox.ts";

const picked = new Map<string, File>();
/** Screens pass a file name to commands; this keeps the file until the command uploads it. */
export function stageFile(file: File) {
  picked.set(file.name, file);
  return file.name;
}
export async function uploadStaged(name: string) {
  const file = picked.get(name);
  if (!file) throw new ApiError("Attach the file again.");
  return uploadFile(file);
}

export async function uploadFile(file: File, presignPath = "/uploads", client = http): Promise<string> {
  const { data } = await client.post<{ uploadKey: string; url: string; headers: Record<string, string> }>(presignPath, {
    mime: file.type,
    sizeBytes: file.size,
  });
  // Plain fetch: the storage host must not receive our cookies or CSRF token.
  const res = await fetch(data.url, {
    method: "PUT",
    body: file,
    // The browser sets Content-Length itself and refuses it as a header.
    headers: Object.fromEntries(Object.entries(data.headers).filter(([k]) => k.toLowerCase() !== "content-length")),
  }).catch(() => undefined);
  if (!res?.ok) throw new ApiError("The file didn't upload. Check your connection and try again.");
  return data.uploadKey;
}

/** Sends one offline write, uploading its photo first. The upload is remembered, so a retry resends the same body. */
export async function sendQueued(item: Queued) {
  if (item.photo) {
    const file = new File([item.photo], "photo", { type: item.photo.type });
    item.body = { ...(item.body as object), photoKey: await uploadFile(file) };
    delete item.photo;
    await outbox.put(item);
  }
  const { files, ...body } = (item.body ?? {}) as { files?: File[] };
  if (files?.length) {
    const keys: string[] = [];
    for (const file of files) keys.push(await uploadFile(file, "/real-estate/uploads"));
    item.body = { ...body, [item.url.startsWith("/maintenance/") ? "uploadKeys" : "photos"]: keys };
    await outbox.put(item);
  }
  await http.post(item.url, item.body, { idempotencyKey: item.id });
}
