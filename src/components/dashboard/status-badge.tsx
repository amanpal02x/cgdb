import { cn } from "cn";

type StatusKind =
  | "ONLINE"
  | "OFFLINE"
  | "AWAITING_PAIRING"
  | "DISABLED"
  | "VALIDATED"
  | "CURRENT"
  | "PROVISIONAL"
  | "BLOCKED"
  | "STALE"
  | "UNKNOWN"
  | "UP"
  | "DOWN"
  | "CRITICAL"
  | "HIGH"
  | "MEDIUM"
  | "LOW"
  | "ACTIVE"
  | "INACTIVE"
  | "OPEN"
  | "ACKNOWLEDGED"
  | "RESOLVED"
  | "ESCALATED";

const STATUS_STYLE_MAP: Record<StatusKind, string> = {
  ONLINE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  VALIDATED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CURRENT: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",

  AWAITING_PAIRING: "bg-sky-50 text-sky-700 ring-sky-200",
  UP: "bg-sky-50 text-sky-700 ring-sky-200",
  DOWN: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  ACKNOWLEDGED: "bg-sky-50 text-sky-700 ring-sky-200",

  PROVISIONAL: "bg-amber-50 text-amber-800 ring-amber-200",
  STALE: "bg-amber-50 text-amber-800 ring-amber-200",
  MEDIUM: "bg-amber-50 text-amber-800 ring-amber-200",
  HIGH: "bg-orange-50 text-orange-800 ring-orange-200",
  ESCALATED: "bg-orange-50 text-orange-800 ring-orange-200",

  OFFLINE: "bg-rose-50 text-rose-700 ring-rose-200",
  BLOCKED: "bg-rose-50 text-rose-700 ring-rose-200",
  CRITICAL: "bg-rose-50 text-rose-700 ring-rose-200",
  OPEN: "bg-rose-50 text-rose-700 ring-rose-200",

  DISABLED: "bg-slate-100 text-slate-600 ring-slate-200",
  INACTIVE: "bg-slate-100 text-slate-600 ring-slate-200",
  UNKNOWN: "bg-slate-100 text-slate-600 ring-slate-200",
  LOW: "bg-slate-100 text-slate-600 ring-slate-200",
};

interface StatusBadgeProps {
  status: StatusKind | string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const tone =
    STATUS_STYLE_MAP[status as StatusKind] ??
    "bg-slate-100 text-slate-700 ring-slate-200";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-medium ring-1 ring-inset",
        tone,
        className
      )}
    >
      {status}
    </span>
  );
}
