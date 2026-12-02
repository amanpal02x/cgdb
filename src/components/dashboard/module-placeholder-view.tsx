"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useDashboardState } from "@/components/layout/dashboard-context";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";
import { getNavIcon } from "@/lib/nav-icons";
import { cn } from "cn";
import type { NavItemConfig } from "@/types/coachguide";

interface ModulePlaceholderViewProps {
  item: NavItemConfig;
}

/**
 * Clean empty-state module shell shared across Super, Divisional, and Station Admin pages.
 * Ready for future backend integration with zero dummy data.
 */
export function ModulePlaceholderView({ item }: ModulePlaceholderViewProps) {
  const { user } = useDashboardState();
  const emptyIcon = getNavIcon(item.iconKey);
  const homeHref = ROLE_HOME_PATH[user.role];

  React.useEffect(() => {
    document.title = `${item.title} | COACHGUIDE CENTRAL`;
  }, [item.title]);

  return (
    <div className="animate-fade-slide-up space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {item.title}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {item.description}
          </p>
        </div>

        <Link
          href={homeHref}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "h-8.5 w-fit gap-1.5 bg-white text-xs text-slate-700 shadow-2xs"
          )}
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <SectionCard title={item.title} icon={emptyIcon}>
        <EmptyState
          icon={emptyIcon}
          title={`No ${item.title.toLowerCase()} data available`}
          description={`${item.title} records will appear here once backend services are connected.`}
        />
      </SectionCard>
    </div>
  );
}
