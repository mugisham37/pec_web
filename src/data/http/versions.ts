/** Record versions seen in server responses, sent back as If-Match so editing a stale record is a 409. */
// shortcut: a refetch while a form is open moves the version on; capture it in the form if two people often edit one record.
const seen = new Map<string, number>();

export function noteVersion(key: string, version: number) {
  // Versions only grow, so an older copy in a response (an undo "before" snapshot) never wins.
  if (version > (seen.get(key) ?? 0)) seen.set(key, version);
}

/** Remembers every `{ id | ref, version }` record in a response. */
export function noteVersions(data: unknown) {
  if (Array.isArray(data)) return data.forEach(noteVersions);
  if (!data || typeof data !== "object") return;
  const { id, ref, version } = data as { id?: unknown; ref?: unknown; version?: unknown };
  if (typeof version === "number") for (const key of [id, ref]) if (typeof key === "string") noteVersion(key, version);
  Object.values(data).forEach(noteVersions);
}

/** Request config for an edit of the record with this id or ref. */
export const ifMatch = (key: string | undefined) => {
  const version = key === undefined ? undefined : seen.get(key);
  return version === undefined ? {} : { headers: { "If-Match": String(version) } };
};
