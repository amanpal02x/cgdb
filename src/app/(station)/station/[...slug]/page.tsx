import type { Metadata } from "next";
import { getAllNavItemsForRole } from "@/config/navigation";
import { RoleModuleRoute } from "@/components/dashboard/role-module-route";

interface StationModulePageProps {
  params: Promise<{ slug: string[] }>;
}

export const metadata: Metadata = {
  title: "Station Module",
};

export function generateStaticParams() {
  return getAllNavItemsForRole("STATION_ADMIN")
    .filter((item) => item.href !== "/station/dashboard")
    .map((item) => ({
      slug: item.href.replace(/^\/station\//, "").split("/"),
    }));
}

export default function StationModulePage({ params }: StationModulePageProps) {
  return (
    <RoleModuleRoute
      params={params}
      role="STATION_ADMIN"
      basePathPrefix="/station"
    />
  );
}
