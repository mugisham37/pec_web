import type { ReactNode } from "react";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";

export type MoneyColumn = {
  key: string;
  label: ReactNode;
  dot?: string;
  emphasis?: boolean;
};

export type MoneyLine =
  | { kind: "section"; label: string }
  | {
      kind: "line" | "subtotal" | "result";
      id: string;
      label: ReactNode;
      /** Amount per column key; null/undefined renders "—". */
      values: Record<string, number | null | undefined>;
      /** Extra trailing cell (change %, "46 invoices", chip). */
      trailing?: ReactNode;
      tone?: "warning";
    };

/**
 * Accountant-style worksheet: section headers, lines, subtotals and a double-ruled result.
 * P&L by department (S46), VAT worksheet (S49), budgets (S44). Cells are buttons when drillable.
 */
export function GroupedMoneyTable({
  columns,
  lines,
  trailingLabel,
  onCellClick,
  activeCell,
  className,
}: {
  columns: MoneyColumn[];
  lines: MoneyLine[];
  trailingLabel?: ReactNode;
  onCellClick?: (lineId: string, columnKey: string) => void;
  activeCell?: { lineId: string; columnKey: string };
  className?: string;
}) {
  const colSpan = columns.length + 1 + (trailingLabel !== undefined ? 1 : 0);
  return (
    <div
      className={cn(
        "overflow-hidden rounded-card border border-line bg-surface shadow-xs",
        className,
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm tabular-nums">
          <thead className="sticky top-0 z-[2] bg-sunken">
            <tr className="border-b border-line">
              <th
                scope="col"
                className="sticky left-0 h-11 bg-sunken px-4 text-left text-[12px] font-medium text-ink-4"
              >
                Line
              </th>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className="px-4 text-right text-[12px] font-medium whitespace-nowrap text-ink-4"
                >
                  {c.dot ? (
                    <span
                      className="mr-1.5 inline-block size-2 rounded-full"
                      style={{ background: c.dot }}
                    />
                  ) : null}
                  {c.label}
                </th>
              ))}
              {trailingLabel !== undefined ? (
                <th
                  scope="col"
                  className="px-4 text-right text-[12px] font-medium text-ink-4"
                >
                  {trailingLabel}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) =>
              l.kind === "section" ? (
                <tr key={`s${i}`}>
                  <th
                    colSpan={colSpan}
                    scope="rowgroup"
                    className="px-4 pt-4 pb-1 text-left text-[11px] font-semibold tracking-wide text-ink-4 uppercase"
                  >
                    {l.label}
                  </th>
                </tr>
              ) : (
                <tr
                  key={l.id}
                  className={cn(
                    "border-b border-divider",
                    l.kind === "subtotal" &&
                      "border-t border-line font-semibold",
                    l.kind === "result" &&
                      "border-t-[3px] border-double border-line-strong bg-sunken text-[15px] font-semibold",
                    l.tone === "warning" && "bg-warning-soft",
                  )}
                >
                  <th
                    scope="row"
                    className="sticky left-0 h-10 bg-inherit px-4 text-left font-[inherit] text-ink-2"
                  >
                    {l.label}
                  </th>
                  {columns.map((c) => {
                    const v = l.values[c.key];
                    const isActive =
                      activeCell?.lineId === l.id &&
                      activeCell.columnKey === c.key;
                    const content =
                      v === null || v === undefined ? (
                        <span className="text-line-strong">—</span>
                      ) : (
                        <Money amount={v} negativeRed />
                      );
                    return (
                      <td
                        key={c.key}
                        className={cn(
                          "px-4 text-right",
                          c.emphasis && "font-semibold",
                        )}
                      >
                        {onCellClick && v != null && l.kind === "line" ? (
                          <button
                            type="button"
                            onClick={() => onCellClick(l.id, c.key)}
                            className={cn(
                              "rounded-[6px] px-1.5 py-0.5 hover:bg-brand-tint hover:underline",
                              isActive &&
                                "bg-brand-tint ring-[1.5px] ring-brand",
                            )}
                          >
                            {content}
                          </button>
                        ) : (
                          content
                        )}
                      </td>
                    );
                  })}
                  {trailingLabel !== undefined ? (
                    <td className="px-4 text-right">{l.trailing}</td>
                  ) : null}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
