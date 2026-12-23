import assert from "node:assert/strict";
import { test } from "node:test";
import { withFirstPage } from "./first-page.ts";

test("a later page keeps first-page totals", () => {
  const first = { items: [1], nextCursor: "a" as string | null, total: 3, counts: { all: 3 } as object | undefined };
  const page = { items: [2], nextCursor: null, total: undefined as unknown as number, counts: undefined };
  assert.deepEqual(withFirstPage(first, page), { items: [2], nextCursor: null, total: 3, counts: { all: 3 } });
});
