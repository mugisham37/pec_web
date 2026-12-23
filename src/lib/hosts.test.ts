import { test } from "node:test";
import assert from "node:assert/strict";
import { publicPath, route } from "./hosts.ts";

const hosts = { site: "site.localhost:3000", admin: "admin.localhost:3000" };

test("each host only reaches its own pages", () => {
  assert.deepEqual(route("site.localhost:3000", "/", hosts), { kind: "rewrite", path: "/site" });
  assert.deepEqual(route("site.localhost:3000", "/dashboard", hosts), { kind: "rewrite", path: "/site/dashboard" });
  assert.deepEqual(route("site.localhost:3000", "/account/profile", hosts), { kind: "next" });
  assert.deepEqual(route("admin.localhost:3000", "/account", hosts), { kind: "rewrite", path: "/admin/account" });
  assert.deepEqual(route("localhost:3000", "/admin/companies", hosts), { kind: "404" });
  assert.deepEqual(route("localhost:3000", "/site", hosts), { kind: "404" });
  assert.deepEqual(route("localhost:3000", "/account", hosts), { kind: "redirect", host: hosts.site });
  assert.deepEqual(route("localhost:3000", "/platform", hosts), { kind: "redirect", host: hosts.admin, path: "/" });
  assert.deepEqual(route("localhost:3000", "/settings", hosts), { kind: "next" });
  assert.deepEqual(route("site.localhost:3000", "/field/contractor", hosts), { kind: "next" });
  assert.deepEqual(route("localhost:3000", "/field/contractor", hosts), { kind: "redirect", host: hosts.site });
  assert.equal(publicPath("/site/shop"), "/shop");
  assert.equal(publicPath("/site"), "/");
});
