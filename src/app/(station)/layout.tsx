import * as React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default function StationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell allowedRoles={["STATION_ADMIN"]}>
      {children}
    </DashboardShell>
  );
}
