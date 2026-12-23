import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Reads the real tokens so a palette edit that breaks readability fails CI.
const css = readFileSync(new URL("../styles/tokens/colors.css", import.meta.url), "utf8");
const token = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(m, `token --${name} missing`);
  return m[1]!;
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

test("text tokens meet WCAG AA (4.5:1)", () => {
  const pairs: [string, string][] = [
    ["ink", "surface"], ["ink-2", "surface"], ["ink-3", "surface"], ["ink-4", "surface"], ["ink-4", "canvas"],
    ["brand-ink", "surface"], ["brand-ink", "brand-tint"],
    ["success", "success-tint"], ["warning", "warning-tint"], ["danger", "danger-tint"], ["info", "info-tint"],
    ["neutral", "neutral-tint"],
    ["dept-real-estate", "dept-real-estate-tint"], ["dept-events", "dept-events-tint"],
    ["dept-ecommerce", "dept-ecommerce-tint"], ["dept-finance", "dept-finance-tint"], ["dept-tax", "dept-tax-tint"],
  ];
  for (const [fg, bg] of pairs) {
    const r = ratio(token(fg), token(bg));
    assert.ok(r >= 4.5, `${fg} on ${bg} is ${r.toFixed(2)}:1`);
  }
});

test("white button text is readable on brand and danger fills (3:1, large/bold UI)", () => {
  for (const fill of ["brand", "danger"]) assert.ok(ratio("#ffffff", token(fill)) >= 3, fill);
});
