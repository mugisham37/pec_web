import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { STOCK, galleryFor, imageFor } from "./media.ts";

test("every listed stock photo exists in public/", () => {
  for (const list of Object.values(STOCK)) for (const p of list) assert.ok(existsSync(`public${p}`), p);
});

test("mapping is deterministic and galleries are distinct", () => {
  assert.equal(imageFor("properties", "prop-1"), imageFor("properties", "prop-1"));
  const g = galleryFor("properties", "prop-1", 4);
  assert.equal(new Set(g).size, 4);
  assert.equal(g[0], imageFor("properties", "prop-1"));
});
