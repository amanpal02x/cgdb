import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatCountValue } from "@/lib/dashboard-adapter";
import { cn } from "cn";

export type KpiTone =
  | "blue"
  | "indigo"
  | "emerald"
  | "amber"
  | "rose"
  | "slate";

const TONE_STYLES: Record<
  KpiTone,
  { iconText: string; pillBg: string; pillText: string }
> = {
  blue: {
    iconText: "text-blue-600",
    pillBg: "bg-blue-50/90",
    pillText: "text-slate-700",
  },
  indigo: {
    iconText: "text-indigo-600",
    pillBg: "bg-indigo-50/90",
    pillText: "text-slate-700",
  },
  emerald: {
    iconText: "text-emerald-600",
    pillBg: "bg-emerald-50/90",
    pillText: "text-slate-700",
  },
  amber: {
    iconText: "text-amber-600",
    pillBg: "bg-amber-50/90",
    pillText: "text-slate-700",
  },
  rose: {
    iconText: "text-rose-500",
    pillBg: "bg-rose-50/90",
    pillText: "text-slate-700",
  },
  slate: {
    iconText: "text-slate-600",
    pillBg: "bg-slate-100",
    pillText: "text-slate-700",
  },
};

interface KpiStatCardProps {
  title: string;
  value: number | null | undefined;
  icon: LucideIcon;
  tone?: KpiTone;
  href?: string;
  onClick?: () => void;
  actionHint?: string;
  className?: string;
}

export function KpiStatCard({
  title,
  value,
  icon: Icon,
  tone = "blue",
  href,
  onClick,
  actionHint,
  className,
}: KpiStatCardProps) {
  const styles = TONE_STYLES[tone];
  const displayValue = formatCountValue(value);
  const interactive = Boolean(href || onClick);

  const cardInner = (
    <Card
      className={cn(
        "h-full border border-slate-200/90 bg-white py-3 shadow-2xs ring-0 transition-all duration-200",
        interactive &&
          "group cursor-pointer hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md",
        className
      )}
    >
      <CardContent className="flex items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200",
              interactive && "group-hover:scale-105",
              styles.pillBg,
              styles.iconText
            )}
          >
            <Icon className="size-4.5 stroke-[1.75]" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-700">{title}</p>
            {actionHint && (
              <p className="truncate text-[11px] font-medium text-blue-600 group-hover:underline">
                {actionHint}
              </p>
            )}
          </div>
        </div>
        <div
          className={cn(
            "flex min-w-[2.75rem] shrink-0 items-center justify-center rounded-md px-2.5 py-1 font-mono text-base font-bold tabular-nums",
            styles.pillBg,
            styles.pillText
          )}
        >
          {displayValue}
        </div>
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {cardInner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block h-full w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {cardInner}
      </button>
    );
  }

  return cardInner;
}
