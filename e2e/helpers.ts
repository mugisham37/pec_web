/* eslint-disable @typescript-eslint/no-explicit-any -- untyped pg rows and seed state */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test as base, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { ADMIN, API_LOG, CONSOLE, DATABASE_URL, SITE, STATE } from "./env";

export { ADMIN, CONSOLE, SITE, expect };
const need = createRequire(resolve(process.cwd(), "../pec_server/package.json"));

/** Ids and signed-in cookies written by pec_server/test/browser-fixture.ts. */
export const state = () => JSON.parse(readFileSync(STATE, "utf8")) as Record<string, any>;

/** Read-only checks of what a screen did. */
export async function sql<T = Record<string, any>>(text: string, params: unknown[] = []) {
  const { Client } = need("pg") as { Client: new (o: object) => any };
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}
export const one = async (text: string, params: unknown[] = []) => Object.values((await sql(text, params))[0] ?? {})[0] as any;
/** Polls until the query's first value matches (jobs run in the worker). */
export const settles = (text: string, value: unknown, params: unknown[] = []) => expect.poll(() => one(text, params), { timeout: 30_000, message: text }).toEqual(value);

const STAFF = ["ceo", "finance", "manager", "events", "store", "door", "staff", "owner"];
export async function cookies(context: BrowserContext, who: string) {
  const origin = who === "owner" ? ADMIN : STAFF.includes(who) ? CONSOLE : SITE;
  await context.addCookies(Object.entries(state().cookies[who] as Record<string, string>).map(([name, value]) => ({ name, value, url: origin })));
}

/** A second signed-in window, for the other side of a flow. */
export async function as(page: Page, who: string) {
  const context = await page.context().browser()!.newContext();
  await cookies(context, who);
  return context.newPage();
}

/** Every test fails on an uncaught page error: a crashed screen is an app bug. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await use(errors);
      expect(errors, "uncaught errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

/** Fills the fields of a form by their `name`; a RegExp picks a select option by its text. */
export async function fill(scope: Page | Locator, values: Record<string, string | boolean | RegExp>) {
  for (const [name, value] of Object.entries(values)) {
    const field = scope.locator(`[name="${name}"]`).last();
    await expect(field, `field ${name}`).toBeVisible();
    if (typeof value === "boolean") await field.setChecked(value);
    else if ((await field.evaluate((e) => e.tagName)) === "SELECT") {
      if (value instanceof RegExp) {
        await expect(field.locator("option", { hasText: value }).first()).toBeAttached();
        const texts = await field.locator("option").allTextContents();
        await field.selectOption({ index: texts.findIndex((t) => value.test(t)) });
      } else await field.selectOption(value);
    } else await field.fill(value as string);
  }
}

export const button = (scope: Page | Locator, name: string | RegExp) => scope.getByRole("button", { name, exact: typeof name === "string" });
export const click = (scope: Page | Locator, name: string | RegExp) => button(scope, name).first().click();
/** The list row or table row that holds `text`. */
export const row = (page: Page, text: string | RegExp) => page.locator("main li, main tbody tr").filter({ hasText: text }).first();

/** Clicks and waits for the write it causes to succeed. */
export async function saved(page: Page, act: () => Promise<unknown>) {
  const done = page.waitForResponse((r) => r.url().includes("/api/") && !["GET", "OPTIONS"].includes(r.request().method()) && !r.url().includes("/price"), { timeout: 15_000 });
  await act();
  const res = await done;
  expect(res.status(), `${res.request().method()} ${res.url()} ${res.ok() ? "" : await res.text().catch(() => "")}`).toBeLessThan(300);
  return res;
}
/** The submit button of a form: a row or toggle button may carry the same label. */
export const submit = (page: Page, label: string | RegExp) => saved(page, () => page.locator('button[type="submit"]').and(button(page, label)).last().click());

/** RFC 6238, as authenticator apps do it. */
export function totp(uri: string, offset = 0) {
  const secret = new URL(uri).searchParams.get("secret")!;
  const bits = [...secret].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + offset));
  const h = createHmac("sha1", Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))).update(counter).digest();
  return String((h.readUInt32BE(h[h.length - 1]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The comms simulator logs each message in development; the newest code sent to this number. */
export async function otpFor(phone: string) {
  const line = new RegExp(`to …${phone.slice(-4)} \\(simulator\\):[^\\n]*?(\\d{6})`, "g");
  let code: string | undefined;
  await expect.poll(() => (code = [...(readFileSync(API_LOG, "utf8") + readFileSync(API_LOG.replace("api.log", "worker.log"), "utf8")).matchAll(line)].at(-1)?.[1]), { message: `code for ${phone}` }).toBeTruthy();
  return code!;
}

export const day = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali" }).format(new Date(Date.now() + n * 86_400_000));
