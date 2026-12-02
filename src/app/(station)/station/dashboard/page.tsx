import type { Metadata } from "next";
import { RoleDashboardView } from "@/components/dashboard/role-dashboard-view";

export const metadata: Metadata = {
  title: "Station Dashboard",
};

export default function StationDashboardPage() {
  return <RoleDashboardView role="STATION_ADMIN" />;
}
