"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";

export default function HomePage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else {
      router.replace(ROLE_HOME_PATH[user.role]);
    }
  }, [loading, router, user]);

  return (
    <div className="min-h-screen bg-[#081625] text-slate-200 flex items-center justify-center text-sm">
      Loading CoachGuide...
    </div>
  );
}
