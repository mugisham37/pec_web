import assert from "node:assert/strict";
import test from "node:test";
import { problemToError, toMoney } from "./errors.ts";

test("toMoney converts digit strings and rejects unsafe values", () => {
  assert.deepEqual(toMoney({ a: "1500", b: null, c: "x" }, "a", "b"), { a: 1500, b: null, c: "x" });
  assert.throws(() => toMoney({ a: "9007199254740993" }, "a"));
});

test("problemToError keeps known codes, else network", () => {
  assert.equal(problemToError({ code: "conflict", detail: "no" }).code, "conflict");
  assert.equal(problemToError("<html>").code, "network");
});
