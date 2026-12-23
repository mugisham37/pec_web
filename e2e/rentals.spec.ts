/** Plan §13 flows 1-13. In order: later flows use what earlier ones made. */
import { CONSOLE, SITE, as, click, cookies, day, expect, fill, otpFor, row, saved, settles, state, submit, test } from "./helpers";

const register = (name: string) => `${CONSOLE}/real-estate/${name}`;
const applicant = { name: "Aline Uwase", phone: "0788555001", email: "aline@example.com" };

test("1: a vacant unit is listed, published and visible on the site", async ({ page, context }) => {
  await cookies(context, "manager");
  await page.goto(register("listings"));
  await click(page, "Add");
  await fill(page, { kind: "rent", unitId: state().vacantUnit, title: "Sunny flat on KG 7", bedrooms: "2" });
  await submit(page, "Save");
  await saved(page, () => row(page, "Sunny flat on KG 7").getByRole("button", { name: "Publish" }).click());
  await page.goto(`${SITE}/rentals/search`);
  await expect(page.getByText("Sunny flat on KG 7").first()).toBeVisible();
});

test("2: viewing, application, screening, approval, holding deposit by MoMo, lease sent to sign", async ({ page }) => {
  const unit = state().listedUnit;
  await page.goto(`${SITE}/rentals/unit/${unit}/viewing`);
  const slot = page.locator('[name="slotId"] option').nth(1);
  await expect(slot).toBeAttached();
  await fill(page, { slotId: (await slot.getAttribute("value"))!, ...applicant });
  await submit(page, "Book viewing");

  await page.goto(`${SITE}/rentals/unit/${unit}/apply`);
  await fill(page, { ...applicant, nationalId: "1199080012345678", moveIn: day(0) });
  await click(page, "Continue");
  await fill(page, { employer: "BK", monthlyIncome: "1500000", referenceName: "Jean", referencePhone: "0788555002" });
  await click(page, "Continue");
  // Any further optional steps (documents), then consent.
  while (await page.getByRole("button", { name: "Continue", exact: true }).isVisible()) await click(page, "Continue");
  await fill(page, { consent: true });
  await submit(page, "Submit application");

  const staff = await as(page, "manager");
  await staff.goto(register("applications"));
  await row(staff, applicant.name).getByRole("button", { name: "Screen" }).click();
  await fill(staff, { idVerified: true, incomeVerified: true, referencesChecked: true });
  await submit(staff, "Screen");
  await row(staff, applicant.name).getByRole("button", { name: "Approve" }).click();
  await submit(staff, "Approve");

  // The applicant signs in with a code and pays the holding deposit.
  await page.goto(`${SITE}/sign-in`);
  await page.getByLabel(/phone/i).first().fill(applicant.phone);
  await click(page, /code|continue|send/i);
  await page.getByLabel(/code/i).first().fill(await otpFor(applicant.phone));
  const verify = page.getByRole("button", { name: /verify|sign in|continue/i });
  if (await verify.isVisible()) await verify.click();
  await expect(page).toHaveURL(/\/account/);
  await page.goto(`${SITE}/account/payments`);
  await page.locator('a[href^="/account/payments/"]').first().click();
  await click(page, "Pay now");
  await fill(page, { method: "momo", phone: applicant.phone });
  await submit(page, "Confirm: Pay now");
  await expect.poll(async () => (await staff.reload(), row(staff, applicant.name).textContent()), { timeout: 30_000 }).toContain("deposit-paid");
  await row(staff, applicant.name).getByRole("button", { name: "Draft lease" }).click();
  await fill(staff, { start: day(0), months: "12", rent: "400000", deposit: "800000", dueDay: "28" });
  await submit(staff, "Draft lease");
  await saved(staff, () => row(staff, applicant.name).getByRole("button", { name: "Send lease to sign" }).click());
});

test("3: the tenant pays the rent statement from the account by MoMo", async ({ page, context }) => {
  await cookies(context, "tenant");
  await page.goto(`${SITE}/account/tenant/rent`);
  await page.locator('a[href^="/account/tenant/rent/"]').first().click();
  await click(page, "Pay now");
  await fill(page, { method: "momo", phone: "0788555111" });
  await submit(page, "Confirm: Pay now");
  await settles(`select status from finance.payment_intents order by created_at desc limit 1`, "succeeded");
});

test("4: an arrears case is opened and advanced", async ({ page, context }) => {
  await cookies(context, "manager");
  await page.goto(register("collections"));
  const add = async () => {
    await click(page, "Add");
    await fill(page, { leaseId: state().leaseId });
    await submit(page, "Save");
  };
  // The daily job may already have opened it.
  await expect(page.getByRole("button", { name: "Next stage" }).or(page.getByText(/no collections yet/i)).first()).toBeVisible();
  if (!(await page.getByRole("button", { name: "Next stage" }).count())) await add();
  await saved(page, () => page.getByRole("button", { name: "Next stage" }).first().click());
});

test("5: a rent change notice is written and sent", async ({ page, context }) => {
  await cookies(context, "manager");
  await page.goto(register("notices"));
  await click(page, "Add");
  await fill(page, { leaseId: state().leaseId, type: "rent-change", body: "Rent becomes RWF 385,000.", effectiveOn: day(120) });
  await submit(page, "Save");
  await saved(page, () => row(page, "385,000").getByRole("button", { name: "Send" }).click());
  await expect(row(page, "385,000")).toContainText("sent");
});

test("6: repair request, quote, landlord approval, work, sign-off and bill", async ({ page, context }) => {
  await cookies(context, "tenant");
  await page.goto(`${SITE}/account/tenant/maintenance`);
  await click(page, "New request");
  await fill(page, { title: "Kitchen tap leaks", description: "Under the sink.", priority: "urgent" });
  await submit(page, "New request");

  const staff = await as(page, "manager");
  await staff.goto(register("quotes"));
  await click(staff, "Add");
  await fill(staff, { ticketRef: /Kitchen tap leaks/, contractorId: /Fundi Ltd/, amount: "80000" });
  await submit(staff, "Save");
  await saved(staff, () => row(staff, "Kitchen tap leaks").getByRole("button", { name: "Accept" }).click());

  const owner = await as(page, "landlord");
  await owner.goto(`${SITE}/account/landlord/approvals`);
  await owner.locator('a[href^="/account/landlord/approvals/"]').first().click();
  await click(owner, "Approve");
  await submit(owner, "Confirm: Approve");

  await staff.goto(register("work-orders"));
  await row(staff, "Kitchen tap leaks").getByRole("button", { name: "Mark done" }).click();
  await fill(staff, { notes: "Replaced the washer" });
  await submit(staff, "Mark done");

  await page.goto(`${SITE}/account/tenant/maintenance`);
  await page.getByRole("link", { name: /Kitchen tap leaks/ }).click();
  await click(page, "Confirm the work is done");
  await submit(page, /^Confirm: /);

  await staff.reload();
  await row(staff, "Kitchen tap leaks").getByRole("button", { name: "Match bill" }).click();
  await fill(staff, { cost: "80000", chargeTo: "landlord" });
  await submit(staff, "Match bill");
});

test("7: a preventive schedule is set up", async ({ page, context }) => {
  await cookies(context, "manager");
  await page.goto(register("preventive"));
  await click(page, "Add");
  await fill(page, { propertyId: state().propertyId, title: "Service the water pump", everyMonths: "3", nextDue: day(10) });
  await submit(page, "Save");
  await expect(row(page, "Service the water pump")).toBeVisible();
});

test("8: an inspection is scheduled and completed with a follow-up job", async ({ page, context }) => {
  await cookies(context, "manager");
  await page.goto(register("inspections"));
  await click(page, "Add");
  await fill(page, { unitId: state().vacantUnit, type: "periodic", date: day(0) });
  await submit(page, "Save");
  await page.getByRole("button", { name: "Complete" }).first().click();
  await fill(page, { score: "3", findings: "Broken window latch" });
  await submit(page, "Complete");
  await settles(`select count(*)::int from real_estate.maintenance_tickets where title = 'Broken window latch'`, 1);
});

test("9: move-out notice, acknowledgement and deposit settlement", async ({ page, context }) => {
  await cookies(context, "tenant");
  await page.goto(`${SITE}/account/tenant/move-out`);
  await click(page, "Give notice");
  await fill(page, { moveOutDate: day(35), reason: "Relocating" });
  await submit(page, "Give notice");

  const staff = await as(page, "manager");
  await staff.goto(register("move-outs"));
  await saved(staff, () => row(staff, "Relocating").getByRole("button", { name: "Acknowledge" }).click());
  await staff.goto(register("settlements"));
  await click(staff, "Add");
  await fill(staff, { leaseId: state().leaseId, deductions: "Worktop: 100000" });
  await submit(staff, "Save");
  await saved(staff, () => staff.getByRole("button", { name: "Submit" }).first().click());
});

test("10: the landlord approves the month's statement", async ({ page, context }) => {
  await cookies(context, "landlord");
  await page.goto(`${SITE}/account/landlord/statements`);
  await page.locator('a[href^="/account/landlord/statements/"]').first().click();
  await click(page, "Approve");
  await submit(page, "Confirm: Approve").catch(async () => {
    await expect(page.getByText("Done")).toBeVisible();
  });
});

test("11: an owner enquiry from the site becomes a lead", async ({ page }) => {
  await page.goto(`${SITE}/rentals/list-property`);
  await fill(page, { name: "Grace Ingabire", phone: "0788555020", district: "Gasabo", propertyType: "House" });
  await submit(page, "Request a call");
  const staff = await as(page, "manager");
  await staff.goto(register("leads"));
  await expect(row(staff, "Grace Ingabire")).toBeVisible();
});

test("12: an offer on a sale is recorded and accepted", async ({ page, context }) => {
  await cookies(context, "manager");
  await page.goto(register("offers"));
  await click(page, "Add");
  await fill(page, { dealRef: state().dealRef, buyerName: "Paul Kagabo", phone: "0788555030", amount: "48000000" });
  await submit(page, "Save");
  await row(page, "Paul Kagabo").getByRole("button", { name: "Accept" }).click();
  await fill(page, { agreementDocument: "Sale agreement" });
  await submit(page, "Accept");
  await page.goto(register("checklist"));
  await expect(page.getByRole("button", { name: "Done" }).first()).toBeVisible();
});

test("13: off-plan project, unit and reservation", async ({ page, context }) => {
  await cookies(context, "manager");
  const add = async (name: string, values: Record<string, string | RegExp>) => {
    await page.goto(register(name));
    await click(page, "Add");
    await fill(page, values);
    await submit(page, "Save");
  };
  await add("projects", { name: "Vision Heights", district: "Gasabo" });
  await add("project-units", { projectId: /Vision Heights/, label: "A1", price: "30000000" });
  await add("reservations", { projectUnitId: /A1/, name: "Diane Mutesi", phone: "0788555040", deposit: "10000000", instalments: "2" });
  await page.goto(register("instalments"));
  await expect(page.getByRole("button", { name: "Record payment" }).first()).toBeVisible();
});
