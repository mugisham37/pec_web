/** Plan §13 flows 23-33. */
import { CONSOLE, SITE, as, click, cookies, day, expect, fill, one, row, saved, settles, sql, state, submit, test } from "./helpers";

const m = (name: string) => `${CONSOLE}/ecommerce/m/${name}`;
type Page = import("@playwright/test").Page;

async function create(page: Page, section: string, label: string, values: Record<string, string | RegExp | boolean>) {
  await page.goto(m(section));
  await click(page, label);
  await fill(page, values);
  await submit(page, label);
}

/** A guest orders one product on the site; returns the order ref. */
async function order(page: Page, how: "delivery" | "pickup", method: "momo" | "cash", code?: string) {
  await page.goto(`${SITE}/shop/product/${state().productSlug}`);
  await click(page, "Add to cart");
  await page.goto(`${SITE}/shop/checkout`);
  if (how === "pickup") await page.getByLabel("How do you want it?").selectOption("pickup");
  else await page.getByLabel("Delivery zone").selectOption(state().zoneId);
  if (code) {
    await page.getByRole("textbox", { name: "Coupon code" }).fill(code);
    await click(page, "Apply");
  }
  await fill(page, { name: "Online Buyer", phone: "0788300999", method, ...(how === "delivery" ? { address: "KG 1", slot: "Morning" } : {}) });
  await saved(page, () => click(page, "Place order"));
  await expect(page).toHaveURL(/shop\/order\/|\/pay\//);
  if (page.url().includes("/pay/")) await page.getByRole("link", { name: "Continue" }).click({ timeout: 45_000 });
  await expect(page).toHaveURL(/shop\/order\//);
  return (await one(`select order_ref from commerce.checkout_orders where order_ref is not null order by created_at desc limit 1`)) as string;
}

const pack = async (staff: Page, ref: string) => {
  await staff.goto(m("fulfilment"));
  await saved(staff, () => click(row(staff, ref), "Packed"));
};

/** Pack, assign, dispatch, then the rider (the same user) proves delivery with the customer's code. */
async function deliver(staff: Page, ref: string, cash: boolean) {
  await pack(staff, ref);
  await click(row(staff, ref), "Assign rider");
  await fill(staff, { riderId: /Test store/ });
  await submit(staff, "Assign rider");
  await saved(staff, () => click(row(staff, ref), "Dispatch"));
  const code = (await one(`select code from commerce.deliveries where order_ref = $1`, [ref])) as string;
  await staff.goto(`${CONSOLE}/field/rider`);
  const stop = staff.locator("main li").filter({ hasText: ref });
  await stop.getByRole("button", { name: "Deliver" }).click();
  await fill(stop, { code });
  if (cash) await fill(stop, { cash: (await one(`select amount::text from commerce.checkout_orders where order_ref = $1`, [ref])) as string });
  await submit(staff, "Confirm delivery");
  await settles(`select status from commerce.deliveries where order_ref = $1`, "delivered", [ref]);
}

test("23: a product is described and visible on the shop", async ({ page, context }) => {
  await cookies(context, "store");
  await page.goto(m("catalogue"));
  await click(row(page, "HK-WB-1L"), "Edit details");
  await fill(page, { description: "A sturdy steel bottle", imageUrl: "https://example.com/bottle.jpg" });
  await submit(page, "Edit details");
  await page.goto(`${SITE}/shop/product/${state().productSlug}`);
  await expect(page.getByText("A sturdy steel bottle")).toBeVisible();
});

test("24: online order paid by MoMo, picked, dispatched and delivered with a code", async ({ page }) => {
  const ref = await order(page, "delivery", "momo");
  await settles(`select payment_status from ecommerce.orders where ref = $1`, "paid", [ref]);
  await deliver(await as(page, "store"), ref, false);
});

test("25: cash on delivery is collected by the rider and handed over", async ({ page }) => {
  const ref = await order(page, "delivery", "cash");
  const staff = await as(page, "store");
  await deliver(staff, ref, true);
  const ceo = await as(page, "ceo");
  await ceo.goto(m("cod-cash"));
  await click(ceo, "Receive cash");
  await fill(ceo, { received: (await one(`select amount::text from commerce.checkout_orders where order_ref = $1`, [ref])) as string });
  await submit(ceo, "Receive cash");
  await settles(`select payment_status from ecommerce.orders where ref = $1`, "paid", [ref]);
});

test("26: till: open with a float, sell for cash, close the shift", async ({ page, context }) => {
  await cookies(context, "store");
  await page.goto(`${CONSOLE}/field/till`);
  await fill(page, { openingFloat: "20000" });
  await submit(page, "Open shift");
  const scan = page.getByRole("textbox", { name: "Barcode or SKU" });
  await scan.fill("HK-WB-1L");
  await scan.press("Enter");
  await saved(page, () => click(page, "Take payment"));
  await expect(page.getByRole("heading", { name: /Receipt/ })).toBeVisible();
  await click(page, "Next sale");
  await page.getByText("Cash up and close").click();
  await fill(page, { counted: "35000" });
  await submit(page, "Close shift");
});

test("27: click and collect with a pickup code", async ({ page }) => {
  const ref = await order(page, "pickup", "momo");
  await settles(`select payment_status from ecommerce.orders where ref = $1`, "paid", [ref]);
  const staff = await as(page, "store");
  await pack(staff, ref);
  await click(row(staff, ref), "Customer collected");
  await fill(staff, { code: (await one(`select code from commerce.deliveries where order_ref = $1`, [ref])) as string });
  await submit(staff, "Customer collected");
  await settles(`select status from ecommerce.orders where ref = $1`, "delivered", [ref]);
});

test("28: a return is asked for from the account and approved", async ({ page, context }) => {
  await cookies(context, "customer");
  // The signed-in customer needs a delivered order of their own: the guest orders above belong to the buyer's number.
  await page.goto(`${SITE}/sign-in`);
  const { otpFor } = await import("./helpers");
  await context.clearCookies();
  await page.goto(`${SITE}/sign-in`);
  await page.getByLabel(/phone/i).first().fill("0788300999");
  await click(page, /code|continue|send/i);
  await page.getByLabel(/code/i).first().fill(await otpFor("0788300999"));
  const verify = page.getByRole("button", { name: /verify|sign in|continue/i });
  if (await verify.isVisible()) await verify.click();
  await expect(page).toHaveURL(/\/account/);
  await page.goto(`${SITE}/account/customer/orders`);
  await page.locator('a[href^="/account/customer/orders/"]').filter({ hasText: /delivered/i }).first().click();
  await click(page, "Return or exchange");
  await fill(page, { resolution: "refund", reason: "Dented" });
  await submit(page, "Confirm: Return or exchange");

  const staff = await as(page, "store");
  await staff.goto(`${CONSOLE}/ecommerce/returns`);
  await staff.locator("main tbody tr").filter({ hasText: /RET|RMA|Online Buyer/i }).first().click();
  await saved(staff, () => click(staff, /^Approve/));
});

test("29: business customer: credit terms, quote, accept and order on credit", async ({ page, context }) => {
  await cookies(context, "store");
  const customer = state().customerSlug;
  await create(page, "business-accounts", "Set credit terms", { customer, creditLimit: "500000" });
  await create(page, "quotes", "New quote", { customer, lines: "HK-WB-1L, 2", validUntil: day(14) });
  const account = await as(page, "customer");
  await account.goto(`${SITE}/account/customer/business`);
  await account.locator('a[href^="/account/customer/business/"]').first().click();
  await click(account, "Accept quote");
  await submit(account, "Confirm: Accept quote");
  await page.goto(m("quotes"));
  await saved(page, () => click(page, "Make order on credit"));
});

test("30: purchasing: order, approval, goods received, supplier invoice matched", async ({ page, context }) => {
  await cookies(context, "store");
  await create(page, "rfqs", "Ask for quotes", { lines: "HK-WB-1L, 10", suppliers: "Test Supplier", closesOn: day(7) });
  await click(page, "Record a quote");
  await fill(page, { supplier: "Test Supplier", total: "79000", leadDays: "5" });
  await submit(page, "Record a quote");
  await click(page, "Award");
  await fill(page, { supplier: "Test Supplier" });
  await submit(page, "Award");
  const [po] = await sql(`select ref, status from ecommerce.purchase_orders order by created_at desc limit 1`);
  expect(po, "awarding made a purchase order").toBeTruthy();
  await page.goto(`${CONSOLE}/ecommerce/purchases/${po!.ref}`);
  const send = page.getByRole("button", { name: /submit|send/i });
  if (po!.status === "draft" && (await send.count())) await saved(page, () => send.first().click());
  if ((await one(`select status from ecommerce.purchase_orders where ref = $1`, [po!.ref])) === "pending-approval") {
    const ceo = await as(page, "ceo");
    await ceo.goto(`${CONSOLE}/approvals`);
    await ceo.getByText(po!.ref).first().click();
    await saved(ceo, () => click(ceo, /^Approve/));
  }
  await page.goto(`${CONSOLE}/ecommerce/purchases/${po!.ref}/receive`);
  const arrived = page.getByRole("textbox", { name: /^Received / }).or(page.getByRole("spinbutton", { name: /^Received / })).first();
  await arrived.fill("10");
  await arrived.blur();
  await page.getByLabel(/supplier invoice no/i).fill("INV-30");
  await saved(page, () => page.getByRole("button", { name: /receive|confirm/i }).last().click());
  await create(page, "supplier-invoices", "Match an invoice", { poRef: po!.ref, number: "INV-30", net: "79000" });
  await expect(row(page, "INV-30")).toContainText("matched");
});

test("31: stock count planned, counted and approved", async ({ page, context }) => {
  await cookies(context, "store");
  await create(page, "counts", "Plan a count", { location: state().mainLocation });
  await saved(page, () => click(page, "Start"));
  await page.goto(`${CONSOLE}/field/stock`);
  await page.getByRole("button", { name: /CNT-/ }).first().click();
  const counted = page.getByRole("spinbutton", { name: /^Counted/ }).first();
  // One less than the system expects.
  const expected = Number(await one(`select l.expected from stock.stock_count_lines l join stock.stock_counts c on c.id = l.count_id order by c.created_at desc limit 1`));
  await counted.fill(String(expected - 1));
  await saved(page, () => click(page, /submit|send for approval/i));
  const ceo = await as(page, "ceo");
  await ceo.goto(m("counts"));
  await saved(ceo, () => click(ceo, "Approve and post"));
});

test("32: stock is transferred, dispatched and received", async ({ page, context }) => {
  await cookies(context, "store");
  await create(page, "transfers", "Request transfer", { from: state().mainLocation, to: "Shop floor", lines: "HK-WB-1L, 3" });
  await saved(page, () => click(page, "Dispatch"));
  await saved(page, () => click(page, "Receive"));
  await expect(page.locator("main tbody").getByText("received").first()).toBeVisible();
});

test("33: a promotion is created and applied at checkout", async ({ page }) => {
  const staff = await as(page, "store");
  await create(staff, "promotions", "Add promotion", { name: "Ten off", kind: "percent", value: "10", code: "SAVE10" });
  const ref = await order(page, "pickup", "momo", "SAVE10");
  expect(Number(await one(`select amount from commerce.checkout_orders where order_ref = $1`, [ref]))).toBe(13_500);
});
