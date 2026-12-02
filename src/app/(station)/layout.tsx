import * as React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  ROLE_JURISDICTION_DEFAULTS,
  ROLE_SHELL_IDENTITIES,
} from "@/lib/dashboard-adapter";

export default function StationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell
      user={ROLE_SHELL_IDENTITIES.STATION_ADMIN}
      jurisdictions={[ROLE_JURISDICTION_DEFAULTS.STATION_ADMIN]}
    >
      {children}
    </DashboardShell>
  );
}
