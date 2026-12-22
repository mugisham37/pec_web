import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type MatrixRow = { id: string; label: ReactNode; group?: string };
export type MatrixColumn = { id: string; label: ReactNode; sub?: ReactNode };

/**
 * Rows × columns grid with sticky row labels and header: roles × permissions (S55),
 * departments × months budget planning (S44-b). Cell content comes from `renderCell`.
 */
export function MatrixGrid({
  rows,
  columns,
  renderCell,
  activeColumn,
  onColumnClick,
  className,
}: {
  rows: MatrixRow[];
  columns: MatrixColumn[];
  renderCell: (rowId: string, columnId: string) => ReactNode;
  activeColumn?: string;
  onColumnClick?: (columnId: string) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-auto rounded-card border border-line bg-surface shadow-xs",
        className,
      )}
    >
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-[2] bg-sunken">
          <tr className="border-b border-line">
            <th
              scope="col"
              className="sticky left-0 z-[3] min-w-56 bg-sunken px-4 py-3 text-left text-[12px] font-medium text-ink-4"
            />
            {columns.map((c) => (
              <th
                key={c.id}
                scope="col"
                className={cn(
                  "min-w-32 px-3 py-3 text-center align-bottom text-[13px] font-semibold text-ink",
                  activeColumn === c.id &&
                    "border-t-2 border-brand bg-brand-tint",
                )}
              >
                {onColumnClick ? (
                  <button
                    type="button"
                    onClick={() => onColumnClick(c.id)}
                    className="hover:text-brand-ink"
                  >
                    {c.label}
                  </button>
                ) : (
                  c.label
                )}
                {c.sub ? (
                  <div className="text-xs font-normal text-ink-4">{c.sub}</div>
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <MatrixRowView
              key={r.id}
              row={r}
              showGroup={
                r.group !== undefined && r.group !== rows[i - 1]?.group
              }
              columns={columns}
              renderCell={renderCell}
              activeColumn={activeColumn}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MatrixRowView({
  row,
  showGroup,
  columns,
  renderCell,
  activeColumn,
}: {
  row: MatrixRow;
  showGroup: boolean;
  columns: MatrixColumn[];
  renderCell: (rowId: string, columnId: string) => ReactNode;
  activeColumn?: string;
}) {
  return (
    <>
      {showGroup ? (
        <tr>
          <th
            colSpan={columns.length + 1}
            scope="rowgroup"
            className="sticky left-0 bg-surface px-4 pt-4 pb-1 text-left text-[11px] font-semibold tracking-wide text-ink-4 uppercase"
          >
            {row.group}
          </th>
        </tr>
      ) : null}
      <tr className="border-b border-divider">
        <th
          scope="row"
          className="sticky left-0 z-[1] bg-surface px-4 py-2.5 text-left font-normal text-ink-2"
        >
          {row.label}
        </th>
        {columns.map((c) => (
          <td
            key={c.id}
            className={cn(
              "px-3 py-2 text-center",
              activeColumn === c.id && "bg-brand-tint/60",
            )}
          >
            {renderCell(row.id, c.id)}
          </td>
        ))}
      </tr>
    </>
  );
}
