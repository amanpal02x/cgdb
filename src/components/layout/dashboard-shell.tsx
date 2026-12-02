"use client";

import * as React from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { TopHeader } from "@/components/layout/top-header";
import { DashboardStateProvider } from "@/components/layout/dashboard-context";
import { getNavCategoriesForRole } from "@/config/navigation";
import {
  GLOBAL_JURISDICTION_OPTION,
  SUPER_ADMIN_SHELL_IDENTITY,
} from "@/lib/dashboard-adapter";
import type {
  AdminUserProfile,
  JurisdictionOption,
  NavCategoryConfig,
} from "@/types/coachguide";

interface DashboardShellProps {
  children: React.ReactNode;
  user?: AdminUserProfile;
  jurisdictions?: JurisdictionOption[];
  sidebarCategories?: NavCategoryConfig[];
}

/**
 * Reusable Dashboard Shell
 * Supports Super Admin, Divisional Admin, and Station Admin roles.
 */
export function DashboardShell({
  children,
  user = SUPER_ADMIN_SHELL_IDENTITY,
  jurisdictions = [GLOBAL_JURISDICTION_OPTION],
  sidebarCategories,
}: DashboardShellProps) {
  const categories = React.useMemo(
    () => sidebarCategories ?? getNavCategoriesForRole(user.role),
    [sidebarCategories, user.role]
  );

  return (
    <TooltipProvider delay={150}>
      <DashboardStateProvider user={user} initialJurisdictions={jurisdictions}>
        <SidebarProvider defaultOpen={true}>
          <AppSidebar
            categories={categories}
            role={user.role}
            roleLabel={user.roleLabel}
            scopeLabel={user.scopeLabel}
          />
          <SidebarInset className="min-w-0 bg-background">
            <TopHeader />
            <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6">
              <div className="mx-auto w-full max-w-[1600px]">{children}</div>
            </main>
          </SidebarInset>
        </SidebarProvider>
      </DashboardStateProvider>
    </TooltipProvider>
  );
}
