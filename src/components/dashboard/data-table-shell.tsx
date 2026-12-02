import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { EmptyState } from "@/components/dashboard/empty-state";
import { cn } from "cn";

interface DataTableShellProps<T> {
  columns: string[];
  rows: T[];
  renderRow?: (row: T, index: number) => React.ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  emptyIcon?: LucideIcon;
  className?: string;
}

/**
 * Reusable Data Table Shell with column structure & standardized empty state.
 * Ready for TanStack Table integration when backend endpoints are connected.
 */
export function DataTableShell<T>({
  columns,
  rows,
  renderRow,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  className,
}: DataTableShellProps<T>) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-slate-200/90",
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              {columns.map((col) => (
                <th key={col} scope="col" className="px-4 py-2.5 whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {rows.length === 0 || !renderRow ? (
              <tr>
                <td colSpan={columns.length} className="p-3">
                  <EmptyState
                    compact
                    icon={emptyIcon}
                    title={emptyTitle}
                    description={emptyDescription}
                    className="border-0 bg-slate-50/50 py-7"
                  />
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => renderRow(row, idx))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
