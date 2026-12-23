import { ADMIN, CONSOLE, SITE, click, expect, fill, otpFor, sql, state, submit, test, totp } from "./helpers";

test("staff sign in with email and password", async ({ page }) => {
  await page.goto(`${CONSOLE}/sign-in`);
  await fill(page, { email: "property.manager@pec.rw", password: state().password });
  await click(page, /^sign in/i);
  await expect(page).not.toHaveURL(/sign-in/);
});

test("staff sign in with 2-step verification", async ({ page }) => {
  await page.goto(`${CONSOLE}/sign-in`);
  await fill(page, { email: "finance@pec.rw", password: state().password });
  await click(page, /^sign in/i);
  await expect(page).toHaveURL(/sign-in\/verify/);
  await page.getByRole("textbox", { name: "Verification code" }).pressSequentially(totp(state().totp.finance, 1));
  await expect(page).not.toHaveURL(/sign-in/);
});

test("customer signs in with a one-time code", async ({ page }) => {
  await page.goto(`${SITE}/sign-in`);
  await page.getByLabel(/phone/i).first().fill("0788001000");
  await click(page, /code|continue|send/i);
  const code = await otpFor("0788001000");
  await page.getByLabel(/code/i).first().fill(code);
  if (await page.getByRole("button", { name: /verify|sign in|continue/i }).isVisible()) await click(page, /verify|sign in|continue/i);
  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByRole("heading", { name: /hello/i })).toBeVisible();
});

test("platform owner creates a company in the admin console", async ({ page }) => {
  await page.goto(`${ADMIN}/sign-in`);
  await fill(page, { email: state().owner.email, password: state().owner.password });
  await click(page, /^sign in$/i);
  await fill(page, { code: totp(state().totp.owner, 1) });
  await submit(page, "Verify");
  await expect(page.getByRole("heading", { name: "Verification code" })).toBeHidden();
  await page.goto(`${ADMIN}/companies`);
  const add = page.getByRole("button", { name: /new company|add company|create company/i });
  if (await add.count()) await add.first().click();
  await fill(page, { name: "Browser Test Ltd", slug: "browser-test", tin: "102030405", ownerName: "Test Owner", ownerEmail: "owner@browser.test" });
  await submit(page, "Create and invite owner");
  await expect(page.getByText("Browser Test Ltd").first()).toBeVisible();
  expect(await sql(`select 1 from platform.companies where slug = 'browser-test'`)).toHaveLength(1);
});
