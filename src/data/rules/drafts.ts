/** Pure drafts rules. No I/O. */

/** New draft id. */
export const newDraftId = () => Math.random().toString(36).slice(2, 10);
