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
  className?: string;
}

export function KpiStatCard({
  title,
  value,
  icon: Icon,
  tone = "blue",
  href,
  className,
}: KpiStatCardProps) {
  const styles = TONE_STYLES[tone];
  const displayValue = formatCountValue(value);

  const cardInner = (
    <Card
      className={cn(
        "border border-slate-200/90 bg-white py-4 shadow-2xs ring-0 transition-all duration-200",
        href &&
          "group cursor-pointer hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md",
        className
      )}
    >
      <CardContent className="flex flex-col items-center justify-center px-3 text-center">
        <div
          className={cn(
            "mb-2 flex size-9 items-center justify-center rounded-lg transition-transform duration-200",
            href && "group-hover:scale-105",
            styles.iconText
          )}
        >
          <Icon className="size-6 stroke-[1.75]" />
        </div>
        <p className="line-clamp-1 text-xs font-medium text-slate-600">
          {title}
        </p>
        <div
          className={cn(
            "mt-2.5 flex h-8 w-full items-center justify-center rounded-md font-mono text-base font-semibold",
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
        className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {cardInner}
      </Link>
    );
  }

  return cardInner;
}
