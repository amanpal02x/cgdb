import { Suspense } from "react";
import { notFound } from "next/navigation";
import { findNavItemByPath } from "@/config/navigation";
import { ModulePlaceholderView } from "@/components/dashboard/module-placeholder-view";
import { Skeleton } from "@/components/ui/skeleton";
import type { UserRole } from "@/types/coachguide";

interface RoleModuleRouteProps {
  params: Promise<{ slug: string[] }>;
  role: UserRole;
  basePathPrefix?: string;
}

function ModulePageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading module">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56 rounded-md" />
          <Skeleton className="h-4 w-80 max-w-full rounded-md" />
        </div>
        <Skeleton className="h-8.5 w-36 rounded-lg" />
      </div>
      <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
        <Skeleton className="h-5 w-44 rounded-md" />
        <div className="mt-6 flex flex-col items-center justify-center space-y-2 py-8">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-4 w-52 rounded-md" />
          <Skeleton className="h-3 w-64 rounded-md" />
        </div>
      </div>
    </div>
  );
}

async function RoleModuleContent({
  params,
  role,
  basePathPrefix = "",
}: RoleModuleRouteProps) {
  const { slug } = await params;
  const path = `${basePathPrefix}/${slug.join("/")}`;
  const item = findNavItemByPath(path, role);

  if (!item) {
    notFound();
  }

  return <ModulePlaceholderView item={item} />;
}

/**
 * Shared Suspense-wrapped module resolver for catch-all role routes.
 * Keeps `await params` strictly inside <Suspense> for Cache Components & Partial Prefetching.
 */
export function RoleModuleRoute({
  params,
  role,
  basePathPrefix = "",
}: RoleModuleRouteProps) {
  return (
    <Suspense fallback={<ModulePageSkeleton />}>
      <RoleModuleContent
        params={params}
        role={role}
        basePathPrefix={basePathPrefix}
      />
    </Suspense>
  );
}
