import * as React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell allowedRoles={["SUPER_ADMIN"]}>
      {children}
    </DashboardShell>
  );
}
