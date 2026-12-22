import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { sha256 } from "./sha256.ts";

test("sha256 matches node:crypto (empty, ASCII, UTF-8, multi-block)", () => {
  for (const s of ["", "abc", "Uwase Aimée · 1.150.000 Frw", "x".repeat(55), "x".repeat(56), "y".repeat(1000)])
    assert.equal(sha256(s), createHash("sha256").update(s, "utf8").digest("hex"));
});
