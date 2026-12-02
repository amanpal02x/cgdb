"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";
import type { UserRole } from "@/types/coachguide";

interface AuthGuardProps {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}

export function AuthGuard({ allowedRoles, children }: AuthGuardProps) {
  const router = useRouter();
  const { user, loading } = useAuth();

  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      router.replace(ROLE_HOME_PATH[user.role]);
    }
  }, [allowedRoles, loading, router, user]);

  if (loading || !user || (allowedRoles && !allowedRoles.includes(user.role))) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] text-slate-600 flex items-center justify-center text-sm">
        Verifying session...
      </div>
    );
  }

  return <>{children}</>;
}
