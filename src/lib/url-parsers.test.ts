import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAsArrayOf, parseAsBoolean, parseAsEnum, parseAsInteger, parseAsPeriod, parseAsString, withParam } from "./url-parsers.ts";

test("parsers round-trip and reject junk", () => {
  assert.equal(parseAsInteger.parse("12"), 12);
  assert.equal(parseAsInteger.parse("1.5"), null);
  assert.equal(parseAsBoolean.parse("1"), true);
  assert.equal(parseAsBoolean.parse("yes"), null);
  const view = parseAsEnum(["board", "list"] as const);
  assert.equal(view.parse("board"), "board");
  assert.equal(view.parse("grid"), null);
  const arr = parseAsArrayOf(parseAsInteger);
  assert.deepEqual(arr.parse("1,2,x,3"), [1, 2, 3]);
  assert.equal(arr.serialize([4, 5]), "4,5");
  assert.equal(parseAsPeriod.parse("2026-13"), null);
  assert.equal(parseAsString.serialize("a b"), "a b");
});

test("withParam sets, replaces and removes keys", () => {
  assert.equal(withParam("", "tab", "units"), "?tab=units");
  assert.equal(withParam("?tab=units&unit=A-102", "unit", null), "?tab=units");
  assert.equal(withParam("?tab=units", "tab", null), "");
  assert.equal(withParam("?q=x", "status", "a,b"), "?q=x&status=a%2Cb");
});
