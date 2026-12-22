/** Something owed that a payment can settle (rent invoice, bill, order). */
export type Allocatable = { id: string; label: string; dueDate: string; balance: number };
export type AllocationLine = Allocatable & { applied: number; remaining: number };
export type Allocation = { lines: AllocationLine[]; applied: number; credit: number; outstanding: number };

/**
 * Applies a payment to open items oldest due date first (ties keep input order).
 * Whatever is left over becomes credit on the account.
 */
export function allocate(amount: number, items: Allocatable[]): Allocation {
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError("Payment amount must be zero or more");
  let left = Math.round(amount);
  const ordered = items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => it.balance > 0)
    .sort((a, b) => a.it.dueDate.localeCompare(b.it.dueDate) || a.i - b.i);
  const lines = ordered.map(({ it }) => {
    const applied = Math.min(left, it.balance);
    left -= applied;
    return { ...it, applied, remaining: it.balance - applied };
  });
  const applied = lines.reduce((s, l) => s + l.applied, 0);
  return { lines, applied, credit: left, outstanding: lines.reduce((s, l) => s + l.remaining, 0) };
}
