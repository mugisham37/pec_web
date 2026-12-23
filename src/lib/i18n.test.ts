import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { STRINGS } from "./i18n.strings.ts";

test("every string has Kinyarwanda and French", () => {
  for (const [en, [rw, fr]] of Object.entries(STRINGS)) assert.ok(rw && fr, en);
});

test("the public site, account and contractor screen have no untranslated copy", () => {
  const files = ["site/primitives", "site/chrome", "site/access", "site/company", "site/rentals", "site/shop", "site/tickets", "account/screens", "account/sections", "account/security", "field/contractor", "blocks/loadable", "blocks/auto-form"];
  const found = new Set<string>();
  const str = `"((?:[^"\\\\\\n]|\\\\.)*)"`;
  const patterns = [
    new RegExp(`\\bt\\(\\s*${str}`, "g"),
    // Props and config keys whose value is shown to people (translated by the component that renders them).
    new RegExp(`\\b(?:label|title|lead|eyebrow|description|placeholder|submit|empty|hint|body|line|name|q|a|text|prefix|suffix)(?:=|: )${str}`, "g"),
    new RegExp(`\\bcol\\("\\w+", ${str}`, "g"),
    new RegExp(`\\bt\\([^"()]*\\? ${str} : ${str}`, "g"),
  ];
  for (const f of files) {
    const source = readFileSync(new URL(`../components/${f}.ts${f.endsWith("sections") ? "" : "x"}`, import.meta.url), "utf8");
    for (const p of patterns) for (const m of source.matchAll(p)) m.slice(1).forEach((s: string) => found.add(s.replace(/\\(.)/g, "$1")));
  }
  // Written the same in all three.
  const SAME = new Set(["+250 7XX XXX XXX", "MTN MoMo", "Airtel Money", "English", "Kinyarwanda", "Français"]);
  // Field names and ids match `name:` too: they are lower-case single words.
  assert.deepEqual([...found].filter((s) => !STRINGS[s] && !/^[a-z][A-Za-z0-9_.-]*$/.test(s) && !SAME.has(s)), []);
});
