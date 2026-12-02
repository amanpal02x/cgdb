import type { Metadata } from "next";
import { getAllNavItemsForRole } from "@/config/navigation";
import { RoleModuleRoute } from "@/components/dashboard/role-module-route";

interface DivisionalModulePageProps {
  params: Promise<{ slug: string[] }>;
}

export const metadata: Metadata = {
  title: "Divisional Module",
};

export function generateStaticParams() {
  return getAllNavItemsForRole("DIVISIONAL_ADMIN")
    .filter((item) => item.href !== "/divisional/dashboard")
    .map((item) => ({
      slug: item.href.replace(/^\/divisional\//, "").split("/"),
    }));
}

export default function DivisionalModulePage({
  params,
}: DivisionalModulePageProps) {
  return (
    <RoleModuleRoute
      params={params}
      role="DIVISIONAL_ADMIN"
      basePathPrefix="/divisional"
    />
  );
}
