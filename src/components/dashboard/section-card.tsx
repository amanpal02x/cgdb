import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "cn";

interface SectionCardProps {
  title: string;
  icon?: LucideIcon;
  iconClassName?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export function SectionCard({
  title,
  icon: Icon,
  iconClassName,
  headerAction,
  children,
  className,
  contentClassName,
}: SectionCardProps) {
  return (
    <Card
      className={cn(
        "gap-0 border border-slate-200/90 bg-white py-0 shadow-2xs ring-0",
        className
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {Icon && (
            <Icon
              className={cn(
                "size-4.5 shrink-0 text-blue-600",
                iconClassName
              )}
            />
          )}
          <CardTitle className="truncate text-sm font-semibold text-slate-900 sm:text-[15px]">
            {title}
          </CardTitle>
        </div>
        {headerAction && (
          <div className="flex shrink-0 items-center">{headerAction}</div>
        )}
      </CardHeader>
      <CardContent className={cn("p-5", contentClassName)}>
        {children}
      </CardContent>
    </Card>
  );
}
