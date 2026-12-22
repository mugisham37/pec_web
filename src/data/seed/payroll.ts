/** S61 payroll: monthly lines per employee and versioned tax rates. PAYROLL totals are derived from these. */
import type { DepartmentId, User } from "../../domain/index.ts";
import { payrollTotals, TAX_RATES_2026, type PayrollLine, type TaxRateVersion } from "../../domain/payroll.ts";
import { lastPeriods } from "../clock.ts";
import { userId } from "./people.ts";

/** Gross monthly pay (RWF). Sums to 14,000,000, the figure P6 finance was built on. */
const GROSS: [name: string, gross: number][] = [
  ["Patrick Nshuti", 2_800_000], ["Diane Kamanzi", 1_690_000], ["Eric Mugabo", 900_000], ["Jeanne Uwamahoro", 800_000],
  ["Samuel Niyonzima", 550_000], ["Liliane Munyaneza", 550_000], ["Jean Bosco Habimana", 900_000], ["Eric Habimana", 850_000],
  ["Olivier Mugenzi", 850_000], ["Claudine Ingabire", 450_000], ["Theogene Nsengimana", 400_000], ["Aline Mukamana", 450_000],
  ["Fabrice Nkusi", 500_000], ["Moses Iradukunda", 400_000], ["Claudine Kamikazi", 350_000], ["Yvonne Umutoni", 350_000],
  ["Didier Gasana", 300_000], ["Ange Uwineza", 300_000], ["Emmanuel Twagira", 250_000], ["Josiane Mutesi", 180_000], ["Kevin Rukundo", 180_000],
];

/** 2025 rates (pension 3% + 3%) kept so the versions list has history. */
export const taxRateVersions: TaxRateVersion[] = [
  { ...TAX_RATES_2026, id: "rates-2025-01", effectiveFrom: "2025-01-01", pensionEE: 0.03, pensionER: 0.03, toConfirm: undefined, note: "Before the 2025 pension reform.", createdAt: "2025-01-02T09:00:00+02:00" },
  TAX_RATES_2026,
];

const deptOf = (u: Pick<User, "role" | "department">): DepartmentId =>
  u.department ?? (u.role === "finance-manager" || u.role === "accountant" ? "finance" : "admin");

export function seedPayrollLines(users: readonly User[]): PayrollLine[] {
  return lastPeriods(6).flatMap((period) =>
    GROSS.map(([name, gross], i) => {
      const u = users.find((x) => x.id === userId(name))!;
      const allowances = Math.round((gross * 0.15) / 1000) * 1000;
      return {
        id: `pay-${period}-${u.slug}`, period, userId: u.id, departmentId: deptOf(u), basic: gross - allowances, allowances,
        // Fabrice Nkusi has no RSSB number yet (S61 "missing" row).
        ...(name !== "Fabrice Nkusi" && { rssbNumber: `RS${String(1_040_220 + i * 137).padStart(9, "0")}` }),
      };
    }),
  );
}

/** One month's totals (pay is flat across the six months). */
export const PAYROLL = payrollTotals(GROSS.map(([, g]) => ({ basic: g, allowances: 0 })), TAX_RATES_2026);
