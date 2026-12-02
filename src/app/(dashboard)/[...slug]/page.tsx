import type { Metadata } from "next";
import { ALL_SUPER_ADMIN_NAV_ITEMS } from "@/config/navigation";
import { RoleModuleRoute } from "@/components/dashboard/role-module-route";

interface SectionPageProps {
  params: Promise<{ slug: string[] }>;
}

export const metadata: Metadata = {
  title: "Console Module",
};

export function generateStaticParams() {
  return ALL_SUPER_ADMIN_NAV_ITEMS.filter(
    (item) => item.href !== "/dashboard"
  ).map((item) => ({
    slug: item.href.replace(/^\//, "").split("/"),
  }));
}

export default function DashboardModulePage({ params }: SectionPageProps) {
  return <RoleModuleRoute params={params} role="SUPER_ADMIN" />;
}
