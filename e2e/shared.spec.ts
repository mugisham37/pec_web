/** Plan §13 flows 34-37. */
import { CONSOLE, SITE, as, click, cookies, expect, fill, saved, settles, sql, state, submit, test } from "./helpers";

test("34: a person is added and the duplicate is spotted and merged", async ({ page, context }) => {
  await cookies(context, "ceo");
  for (const name of ["Claire Uwera", "C. Uwera"]) {
    await page.goto(`${CONSOLE}/people`);
    await page.getByRole("button", { name: /add person|new person/i }).first().click();
    await fill(page, { name, kind: "person", role: "customer", phone: "0788412412" });
    await submit(page, "Add person");
  }
  await page.goto(`${CONSOLE}/people/duplicates`);
  await expect(page.getByText("Claire Uwera").first()).toBeVisible();
  page.on("dialog", (d) => void d.accept());
  await saved(page, () => page.getByRole("button", { name: "Keep this one" }).first().click());
  await expect(page.getByText("No duplicates found.")).toBeVisible();
});

test("35: support request from the account, answered by staff, rated", async ({ page, context }) => {
  await cookies(context, "customer");
  await page.goto(`${SITE}/account/support`);
  await click(page, "Ask for help");
  await fill(page, { subject: "Wrong amount", body: "I was charged twice." });
  await submit(page, "Ask for help");

  const staff = await as(page, "ceo");
  await staff.goto(`${CONSOLE}/support`);
  await staff.getByText("Wrong amount").first().click();
  await fill(staff, { body: "We refunded it." });
  await submit(staff, "Send reply");
  await saved(staff, () => staff.getByRole("button", { name: /done|close|resolve/i }).first().click());

  await page.goto(`${SITE}/account/support`);
  await page.getByRole("link", { name: /Wrong amount/ }).click();
  await expect(page.getByText("We refunded it.")).toBeVisible();
  await click(page, "Rate the help");
  await fill(page, { rating: "5" });
  await submit(page, "Confirm: Rate the help");
});

test("36: a data export is asked for, approved and produced", async ({ page, context }) => {
  await cookies(context, "customer");
  await page.goto(`${SITE}/account/privacy`);
  await click(page, "Ask about my data");
  await fill(page, { kind: "export", reason: "I want a copy" });
  await submit(page, "Ask about my data");
  const staff = await as(page, "ceo");
  await staff.goto(`${CONSOLE}/people/requests`);
  await saved(staff, () => staff.getByRole("button", { name: /approve/i }).first().click());
  await settles(`select status from identity.data_requests order by created_at desc limit 1`, "done");
  await page.reload();
  await expect(page.getByRole("main")).toContainText(/done/i);
});

test("37: a provider outage shows a banner to staff and on the site", async ({ page, context }) => {
  // The simulator cannot be made to fail on demand, so the failed calls are written directly.
  await sql(`insert into finance.provider_calls (id, company_id, provider, operation, ok, ms) select gen_random_uuid(), $1, 'momo', 'collect', false, 1 from generate_series(1, 3)`, [state().companyId]);
  await page.goto(`${SITE}/shop`);
  await expect(page.getByText(/MTN MoMo/).first()).toBeVisible();
  await cookies(context, "ceo");
  await page.goto(`${CONSOLE}/`);
  await expect(page.getByText(/MTN MoMo/).first()).toBeVisible();
  await sql(`delete from finance.provider_calls where operation = 'collect' and ok = false`);
});
