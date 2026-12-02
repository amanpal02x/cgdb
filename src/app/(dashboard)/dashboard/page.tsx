import type { Metadata } from "next";
import { SuperAdminDashboardView } from "@/components/dashboard/super-admin-dashboard-view";

export const metadata: Metadata = {
  title: "Central Dashboard",
};

export default function CentralDashboardPage() {
  return <SuperAdminDashboardView />;
}
