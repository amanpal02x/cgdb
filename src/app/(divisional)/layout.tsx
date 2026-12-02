import * as React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default function DivisionalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell allowedRoles={["DIVISIONAL_ADMIN"]}>
      {children}
    </DashboardShell>
  );
}
