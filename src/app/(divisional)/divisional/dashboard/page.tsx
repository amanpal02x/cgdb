import type { Metadata } from "next";
import { RoleDashboardView } from "@/components/dashboard/role-dashboard-view";

export const metadata: Metadata = {
  title: "Divisional Dashboard",
};

export default function DivisionalDashboardPage() {
  return <RoleDashboardView role="DIVISIONAL_ADMIN" />;
}
