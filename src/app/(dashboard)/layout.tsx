import * as React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { getSuperAdminSidebarCategories } from "@/config/navigation";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sidebarCategories = getSuperAdminSidebarCategories();
  return (
    <DashboardShell sidebarCategories={sidebarCategories}>
      {children}
    </DashboardShell>
  );
}
