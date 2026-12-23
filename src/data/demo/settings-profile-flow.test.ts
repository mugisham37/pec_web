import { test } from "node:test";
import assert from "node:assert/strict";

// Minimal browser globals so the demo store and session work under node.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    key: () => null,
    get length() {
      return mem.size;
    },
  },
});

async function setup() {
  const { userId } = await import("../seed/people.ts");
  const as = (name: string) =>
    mem.set(
      "pec:session",
      JSON.stringify({
        userId: userId(name),
        expiresAt: Date.now() + 3_600_000,
      }),
    );
  const settings = await import("./settings.ts");
  const profile = await import("./profile.ts");
  const db = await import("../db.ts");
  const { verifyChain } = await import("../../domain/audit.ts");
  return { as, userId, settings, profile, ...db, verifyChain };
}

test("company profile: admin saves (audited, high risk for TIN), finance is read-only", async () => {
  const { as, settings, getDb, resetDemoData, verifyChain } = await setup();
  resetDemoData();
  const c = getDb().company;
  const input = {
    legalName: c.legalName,
    tradingName: c.tradingName,
    tin: c.tin,
    rdbCode: c.rdbCode,
    vatRegistered: !!c.vatRegistered,
    email: c.email!,
    phone: c.phone!,
    address: c.address,
  };
  as("Diane Kamanzi");
  await assert.rejects(
    settings.saveCompanyProfile({ ...input, phone: "+250 788 300 120" }),
    /only view|access/,
  );
  as("Eric Mugabo");
  await assert.rejects(
    settings.saveCompanyProfile({ ...input, tin: "12345" }),
    /TIN must be 9 digits/,
  );
  await settings.saveCompanyProfile({ ...input, tin: "102 345 678" });
  assert.equal(getDb().company.tin, "102345678");
  const e = getDb().auditEvents.at(-1)!;
  assert.equal(e.risk, "high");
  assert.deepEqual(e.diff?.tin, [c.tin, "102345678"]);
  assert.ok(verifyChain(getDb().auditEvents).ok);
});

test("departments: archive blocked with people or open requests", async () => {
  const { as, settings, resetDemoData, getDb } = await setup();
  resetDemoData();
  as("Eric Mugabo");
  await assert.rejects(
    settings.setDepartmentArchived("events", true),
    /still has/,
  );
  await assert.rejects(
    settings.saveDepartment("events", {
      name: "Events",
      code: "RE",
      headId: undefined,
    }),
    /already used by Real estate/,
  );
  await settings.saveDepartment("events", {
    name: "Events & tickets",
    code: "EVT",
    headId: getDb().departments.find((d) => d.id === "events")!.headId,
  });
  assert.equal(getDb().departments.find((d) => d.id === "events")!.code, "EVT");
});

test("numbering: nextRef reads the format; next can't go below the last used", async () => {
  const { as, settings, resetDemoData, getDb, nextRef, lastRefNumber } =
    await setup();
  resetDemoData();
  as("Eric Mugabo");
  const f = getDb().numberFormats.find((x) => x.docType === "requisition")!;
  const last = lastRefNumber(getDb().requisitions, f, "2026");
  assert.equal(
    nextRef(getDb().requisitions, "REQ"),
    `REQ-2026-${String(last + 1).padStart(4, "0")}`,
  );
  await assert.rejects(
    settings.updateNumberFormat(f.id, {
      prefix: "REQ",
      sep: "-",
      year: "YYYY",
      pad: 4,
      reset: "yearly",
      next: last,
    }),
    /Already used up to/,
  );
  await assert.rejects(
    settings.updateNumberFormat(f.id, {
      prefix: "BILL",
      sep: "-",
      year: "YYYY",
      pad: 4,
      reset: "yearly",
      next: last + 1,
    }),
    /already used by Bills/,
  );
  await settings.updateNumberFormat(f.id, {
    prefix: "RQ",
    sep: "/",
    year: "YY",
    pad: 5,
    reset: "yearly",
    next: 500,
  });
  assert.equal(nextRef(getDb().requisitions, "REQ"), "RQ/26/00500");
  assert.equal(nextRef(getDb().requisitions, "requisition"), "RQ/26/00500");
  // Payouts no longer collide with purchase orders on "PO".
  assert.match(nextRef(getDb().payouts, "payout"), /^PO-2026-\d{4}$/);
});

test("tax rates: Finance schedules a future version, admin can't; bands validated", async () => {
  const { as, settings, resetDemoData, getDb } = await setup();
  resetDemoData();
  const cur = getDb().taxRates[0]!;
  const input = { ...cur, effectiveFrom: "2027-02-01" } as Parameters<
    typeof settings.addTaxRateVersion
  >[0];
  as("Eric Mugabo");
  await assert.rejects(settings.addTaxRateVersion(input), /only view|access/);
  as("Diane Kamanzi");
  await assert.rejects(
    settings.addTaxRateVersion({ ...input, effectiveFrom: "2026-01-01" }),
    /after today/,
  );
  await assert.rejects(
    settings.addTaxRateVersion({
      ...input,
      payeBands: [{ upTo: 60_000, rate: 0 }],
    }),
    /open-ended/,
  );
  const n = getDb().taxRates.length;
  const v = await settings.addTaxRateVersion({ ...input, pensionEE: 0.07 });
  assert.equal(getDb().taxRates.length, n + 1);
  await settings.cancelTaxRateVersion(v.id);
  assert.equal(getDb().taxRates.length, n);
});

test("profile: details, password, sessions, backup codes", async () => {
  const { as, profile, resetDemoData, getDb, userId } = await setup();
  resetDemoData();
  as("Diane Kamanzi");
  const me = userId("Diane Kamanzi");
  await assert.rejects(
    profile.updateMyDetails({ name: "Diane", phone: "+250 788 412 330" }),
    /first and last/,
  );
  await profile.updateMyDetails({
    name: "Diane Kamanzi",
    phone: "+250 788 412 331",
  });
  assert.equal(
    getDb().users.find((u) => u.id === me)!.phone,
    "+250 788 412 331",
  );
  await assert.rejects(
    profile.changePassword("wrong", "NewPass2026x", "NewPass2026x"),
    /Current password is wrong/,
  );
  const sessions = profile.mySessions(getDb(), me);
  assert.equal(sessions.filter((s) => s.current).length, 1);
  await assert.rejects(
    profile.signOutSession(sessions.find((s) => s.current)!.id),
    /menu/,
  );
  await profile.signOutSession(sessions.find((s) => !s.current)!.id);
  const signedOut = await profile.signOutOtherSessions();
  assert.equal(signedOut, sessions.length - 2);
  assert.equal(profile.mySessions(getDb(), me).length, 1);
  await assert.rejects(profile.revealBackupCodes("000000"), /didn't work/);
  const codes = await profile.revealBackupCodes("246810");
  assert.equal(codes.length, 8);
  assert.deepEqual(await profile.revealBackupCodes("246810"), codes);
  assert.notDeepEqual(await profile.revealBackupCodes("246810", true), codes);
});

test("out of office: Jeanne warned (no limit), self blocked, delegations kept in step", async () => {
  const { as, profile, resetDemoData, getDb, userId } = await setup();
  resetDemoData();
  as("Diane Kamanzi");
  const diane = getDb().users.find((u) => u.id === userId("Diane Kamanzi"))!;
  const jeanne = profile
    .delegateChoices(getDb(), diane)
    .find((d) => d.name === "Jeanne Uwamahoro")!;
  assert.ok(jeanne.lower);
  assert.ok(!jeanne.limit);
  const ceo = profile
    .delegateChoices(getDb(), diane)
    .find((d) => d.name === "Patrick Nshuti")!;
  assert.equal(ceo.lower, false);
  await assert.rejects(
    profile.saveOutOfOffice({
      from: "2026-12-28",
      to: "2026-12-27",
      delegateId: ceo.id,
      notifyRequesters: true,
    }),
    /after start/,
  );
  await assert.rejects(
    profile.saveOutOfOffice({
      from: "2026-12-28",
      to: "2027-01-02",
      delegateId: diane.id,
      notifyRequesters: true,
    }),
    /Choose someone|yourself/,
  );
  await profile.saveOutOfOffice({
    from: "2026-12-28",
    to: "2027-01-02",
    delegateId: ceo.id,
    notifyRequesters: true,
  });
  assert.equal(
    getDb().delegations.filter((d) => d.fromId === diane.id).length,
    1,
  );
  assert.equal(
    getDb().delegations.find((d) => d.fromId === diane.id)!.toId,
    ceo.id,
  );
  await profile.saveOutOfOffice(null);
  assert.equal(
    getDb().delegations.filter(
      (d) => d.fromId === diane.id && d.end >= "2026-12-22",
    ).length,
    0,
  );
  // Door staff can't hand anything over.
  as("Eric Mugabo");
  assert.ok(
    profile
      .myActivity(
        getDb(),
        getDb().users.find((u) => u.id === userId("Eric Mugabo"))!,
      )
      .every(
        (e) =>
          e.actorId === userId("Eric Mugabo") ||
          e.onBehalfOf === userId("Eric Mugabo"),
      ),
  );
});
