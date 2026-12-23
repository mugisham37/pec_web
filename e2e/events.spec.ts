/** Plan §13 flows 14-22. */
import { CONSOLE, SITE, as, click, cookies, day, expect, fill, row, saved, settles, sql, state, submit, test } from "./helpers";

const manage = (view: string, event: string) => `${CONSOLE}/events/manage/${view}?event=${event}`;
const section = (page: import("@playwright/test").Page, name: string) => page.getByRole("region", { name });

/** A guest buys on the public site with MoMo; the worker's simulator confirms. Returns the order page URL. */
async function buy(page: import("@playwright/test").Page, slug: string, phone: string, qty: number) {
  await page.goto(`${SITE}/tickets/events/${slug}`);
  await page.getByRole("link", { name: "Get tickets" }).click();
  for (let i = 0; i < qty; i++) await page.getByRole("button", { name: "More Standard" }).click();
  await click(page, "Continue");
  await expect(page).toHaveURL(/tickets\/checkout/);
  await fill(page, { name: "Aline Buyer", phone, method: "momo" });
  await submit(page, "Pay");
  await expect(page).toHaveURL(/\/pay\//);
  await page.getByRole("link", { name: "Continue" }).click({ timeout: 45_000 });
  await expect(page.getByRole("heading", { name: /You're going/ }).or(page.getByText(/You're going/))).toBeVisible({ timeout: 45_000 });
}

test("14: an event is planned: artist offer, permit and roster", async ({ page, context }) => {
  await cookies(context, "events");
  await page.goto(manage("artist", state().other.slug));
  const artists = section(page, "Artists");
  await click(artists, "Draft an offer");
  await fill(artists, { title: "The Band", phone: "0788444111", amount: "500000" });
  await submit(page, "Save");
  await saved(page, () => click(row(page, "The Band"), /offer/i));
  await page.goto(manage("shift", state().other.slug));
  const permits = section(page, "Permits and compliance");
  await click(permits, "Add permit");
  await fill(permits, { title: "Public event permit", authority: "City of Kigali" });
  await submit(page, "Save");
  await expect(permits.getByText("Public event permit")).toBeVisible();
});

test("15: tickets are bought on the site, paid by MoMo and issued", async ({ page }) => {
  await buy(page, state().show.slug, "0788111333", 3);
  await expect(page.getByRole("link", { name: /Open ticket/ })).toHaveCount(3);
  await page.getByRole("link", { name: /Open ticket/ }).first().click();
  await expect(page.getByRole("heading", { name: "Rooftop Sessions" })).toBeVisible();
});

test("16: tickets are allocated to an agent, who sells from the account", async ({ page, context }) => {
  await cookies(context, "events");
  await page.goto(manage("agent", state().other.slug));
  const allocations = section(page, "Allocations");
  await click(allocations, "Allocate tickets");
  await fill(allocations, { title: "Corner Shop 20", agentId: /Corner Shop/, ticketTypeId: /Standard/, qty: "20" });
  await submit(page, "Save");

  const agent = await as(page, "agent");
  await agent.goto(`${SITE}/account/agent/allocations`);
  await agent.locator('a[href^="/account/agent/allocations/"]').first().click();
  await click(agent, "Sell");
  await fill(agent, { buyerName: "Walk In", phone: "0788555111", qty: "2" });
  await submit(agent, "Confirm: Sell");
});

test("17: a corporate booking is quoted and invoiced", async ({ page, context }) => {
  await cookies(context, "events");
  await page.goto(manage("booking", state().other.slug));
  await click(page, "New booking");
  await fill(page, { title: "Acme Ltd", ticketTypeId: /Standard/, qty: "3", email: "events@acme.rw", phone: "0788666000" });
  await submit(page, "Save");
  await saved(page, () => click(row(page, "Acme Ltd"), "quote"));
  await saved(page, () => click(row(page, "Acme Ltd"), "invoice"));
  await expect(row(page, "Acme Ltd")).toContainText(/invoice ref/);
});

test("18: a guest is requested by staff and answers the invitation link", async ({ page, context }) => {
  await page.goto(`${SITE}/tickets/respond/${state().guestCode}`);
  await saved(page, () => click(page, "Yes, I will come"));
  await expect(page.getByText(/accepted/)).toBeVisible();

  await cookies(context, "events");
  await page.goto(manage("guest", state().other.slug));
  const guests = section(page, "Guest list");
  await click(guests, "Request a guest");
  await fill(guests, { title: "Friend of the Mayor", category: "vip" });
  await submit(page, "Save");
  await saved(page, () => click(row(page, "Friend of the Mayor"), "approve"));
});

test("19: a buyer transfers a ticket and asks for a refund, which staff approve", async ({ page }) => {
  // The buyer of flow 15 signs in with that number.
  const [buyer] = await sql(`select s.party_id from events.ticket_sales s join events.events e on e.id = s.event_id where e.slug = $1 and s.status = 'paid' limit 1`, [state().show.slug]);
  expect(buyer, "flow 15 sold tickets").toBeTruthy();
  await page.goto(`${SITE}/sign-in`);
  await page.getByLabel(/phone/i).first().fill("0788111333");
  await click(page, /code|continue|send/i);
  const { otpFor } = await import("./helpers");
  await page.getByLabel(/code/i).first().fill(await otpFor("0788111333"));
  const verify = page.getByRole("button", { name: /verify|sign in|continue/i });
  if (await verify.isVisible()) await verify.click();
  await expect(page).toHaveURL(/\/account/);

  const tickets = page.locator('a[href^="/account/buyer/tickets/"]');
  await page.goto(`${SITE}/account/buyer/tickets`);
  await tickets.first().click();
  await click(page, "Transfer");
  await fill(page, { phone: "0788222444", name: "Eric Friend" });
  await submit(page, "Confirm: Transfer");

  await page.goto(`${SITE}/account/buyer/tickets`);
  await tickets.first().click();
  await click(page, "Ask for a refund");
  await fill(page, { reason: "Travelling" });
  await submit(page, "Confirm: Ask for a refund");

  const staff = await as(page, "events");
  await staff.goto(manage("sales", state().show.slug));
  await saved(staff, () => click(section(staff, "Upgrade and refund requests"), "approve"));
});

test("20: door: box-office cash sale, doors open, scan admits once, incident, cash-up", async ({ page, context }) => {
  const { slug, typeId } = state().doors;
  await cookies(context, "door");
  await page.goto(`${CONSOLE}/events/sell?event=${slug}`);
  // Payment appears once there is a ticket and a buyer; a tap before the event has loaded is reset.
  await expect(async () => {
    await page.getByRole("button", { name: "Clear sale" }).click({ timeout: 500 }).catch(() => {});
    await page.getByRole("group", { name: "Ticket categories" }).getByRole("button", { name: /Standard/ }).click();
    await page.getByRole("button", { name: "One more" }).first().click();
    await page.getByLabel("Phone").first().fill("788888000");
    await page.getByRole("textbox", { name: /^Name/ }).fill("Counter Buyer");
    await expect(page.getByRole("radiogroup", { name: "Payment method" })).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 25_000 });
  await page.getByRole("radiogroup", { name: "Payment method" }).getByRole("radio", { name: "Cash" }).click();
  await page.getByRole("textbox", { name: "Cash received" }).fill("20000");
  await saved(page, () => page.getByRole("button", { name: /record|complete|confirm|take|issue|received/i }).last().click());
  const [ticket] = await sql(`select t.code from events.tickets t join events.ticket_types y on y.id = t.ticket_type_id where y.id = $1 limit 1`, [typeId]);
  expect(ticket).toBeTruthy();

  const manager = await as(page, "events");
  await manager.goto(`${CONSOLE}/events/${slug}/check-in`);
  await saved(manager, () => manager.getByRole("button", { name: "Open doors now" }).first().click());

  await page.goto(`${CONSOLE}/field/door`);
  const event = page.getByRole("combobox").first();
  await event.selectOption(slug).catch(() => {});
  const code = page.getByRole("textbox", { name: /code|scan/i }).first();
  await code.fill(ticket!.code);
  await code.press("Enter");
  await expect(page.getByText(/Let them in|Doors are not open/)).toBeVisible();
  await expect(page.getByText("Let them in")).toBeVisible();
  await code.fill(ticket!.code);
  await code.press("Enter");
  await expect(page.getByText("Already used")).toBeVisible();

  await manager.goto(manage("incident", slug));
  await click(manager, "Log incident");
  await fill(manager, { title: "Lost phone", category: "lost-found", severity: "low" });
  await submit(manager, "Save");
});

test("21: the partner signs the deal and sees it; staff see settlements", async ({ page, context }) => {
  await cookies(context, "partner");
  await page.goto(`${SITE}/account/partner/contracts`);
  await page.locator('a[href^="/account/partner/contracts/"]').first().click();
  await click(page, "Sign");
  await fill(page, { name: "Co Promoter", agree: true });
  await submit(page, "Confirm: Sign");
  // The settlement is drawn up when the event closes: close it from the console.
  const staff = await as(page, "events");
  await staff.goto(`${CONSOLE}/events/${state().show.slug}/close`);
  await expect(staff.getByRole("heading", { name: /close/i }).first()).toBeVisible();
  await staff.goto(manage("settlement", state().show.slug));
  await expect(section(staff, "Partner settlements")).toBeVisible();
});

test("22: a sold event is postponed and the buyer takes the refund", async ({ page }) => {
  const { slug, name } = state().later;
  await buy(page, slug, "0788999111", 1);
  const staff = await as(page, "events");
  await staff.goto(`${CONSOLE}/events/${slug}`);
  await staff.getByRole("button", { name: /more|actions/i }).first().click();
  await staff.getByRole("menuitem", { name: "Postpone event" }).click();
  const dialog = staff.getByRole("dialog", { name: `Postpone ${name}` });
  const date = dialog.getByLabel(/new date/i);
  await date.fill(day(50)).catch(() => date.click());
  await dialog.getByLabel(/start time/i).fill("19:00");
  await dialog.getByLabel(/reason/i).fill("Venue works");
  await saved(staff, () => dialog.getByRole("button", { name: "Postpone event" }).click());
  await staff.goto(manage("dashboard", slug));
  await saved(staff, () => click(staff, "Ask buyers: keep or refund"));
  await settles(`select count(*) > 0 from events.event_records r join events.events e on e.id = r.event_id where e.slug = $1 and r.kind = 'choice' and r.status = 'asked'`, true, [slug]);
  const [choice] = await sql(`select r.code from events.event_records r join events.events e on e.id = r.event_id where e.slug = $1 and r.kind = 'choice' and r.status = 'asked' order by r.created_at desc`, [slug]);
  await page.goto(`${SITE}/tickets/respond/${choice!.code}`);
  page.on("dialog", (d) => void d.accept());
  await saved(page, () => click(page, "Refund me"));
  await expect(page.getByText(/on the way/)).toBeVisible();
});
