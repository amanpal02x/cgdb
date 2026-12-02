"use client";

import * as React from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AuthGuard } from "@/components/layout/auth-guard";
import { DashboardStateProvider } from "@/components/layout/dashboard-context";
import { TopHeader } from "@/components/layout/top-header";
import { getNavCategoriesForRole } from "@/config/navigation";
import { useAuth } from "@/hooks/use-auth";
import type { AdminUserProfile, UserRole } from "@/types/coachguide";

interface DashboardShellProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

function toProfile(user: NonNullable<ReturnType<typeof useAuth>["user"]>): AdminUserProfile {
  const roleLabel =
    user.role === "SUPER_ADMIN"
      ? "Super Admin"
      : user.role === "DIVISIONAL_ADMIN"
        ? "Divisional Admin"
        : "Station Admin";
  const scopeLabel =
    user.role === "SUPER_ADMIN"
      ? "Global Scope"
      : user.role === "DIVISIONAL_ADMIN"
        ? user.divisionName || user.divisionCode || "Division Scope"
        : user.stationName || user.stationCode || "Station Scope";

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roleLabel,
    scopeLabel,
    divisionId: user.divisionId,
    divisionName: user.divisionName,
    stationCode: user.stationCode,
  };
}

function ShellBody({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;

  const profile = toProfile(user);
  const categories = getNavCategoriesForRole(user.role);

  return (
    <TooltipProvider delay={150}>
      <DashboardStateProvider user={profile}>
        <SidebarProvider defaultOpen={true}>
          <AppSidebar
            categories={categories}
            role={profile.role}
            roleLabel={profile.roleLabel}
            scopeLabel={profile.scopeLabel}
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

export function DashboardShell({ children, allowedRoles }: DashboardShellProps) {
  return (
    <AuthGuard allowedRoles={allowedRoles}>
      <ShellBody>{children}</ShellBody>
    </AuthGuard>
  );
}
