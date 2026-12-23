import assert from "node:assert/strict";
import { test } from "node:test";
import { STRINGS } from "./i18n.strings.ts";

test("every string has Kinyarwanda and French", () => {
  for (const [en, [rw, fr]] of Object.entries(STRINGS)) assert.ok(rw && fr, en);
});
