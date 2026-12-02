"use client";

import * as React from "react";
import {
  EMPTY_DASHBOARD_SUMMARY,
  GLOBAL_JURISDICTION_OPTION,
} from "@/lib/dashboard-adapter";
import type {
  AdminUserProfile,
  DashboardSummaryData,
  JurisdictionOption,
} from "@/types/coachguide";

interface DashboardContextValue {
  jurisdictionId: string;
  setJurisdictionId: (id: string) => void;
  jurisdictions: JurisdictionOption[];
  isRefreshing: boolean;
  triggerRefresh: () => void;
  summary: DashboardSummaryData;
  user: AdminUserProfile;
  apiConnected: boolean;
}

const DashboardContext = React.createContext<DashboardContextValue | null>(
  null
);

export function DashboardStateProvider({
  children,
  user,
  initialJurisdictions = [GLOBAL_JURISDICTION_OPTION],
}: {
  children: React.ReactNode;
  user: AdminUserProfile;
  initialJurisdictions?: JurisdictionOption[];
}) {
  const [jurisdictionId, setJurisdictionId] = React.useState<string>(
    initialJurisdictions[0]?.id ?? "GLOBAL"
  );
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const triggerRefresh = React.useCallback(() => {
    setIsRefreshing(true);
    // Future backend integration: trigger GET /api/v1/dashboard/summary query invalidation
    const timer = window.setTimeout(() => {
      setIsRefreshing(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, []);

  const value = React.useMemo<DashboardContextValue>(
    () => ({
      jurisdictionId,
      setJurisdictionId,
      jurisdictions: initialJurisdictions,
      isRefreshing,
      triggerRefresh,
      summary: EMPTY_DASHBOARD_SUMMARY,
      user,
      apiConnected: false,
    }),
    [initialJurisdictions, isRefreshing, jurisdictionId, triggerRefresh, user]
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboardState() {
  const ctx = React.useContext(DashboardContext);
  if (!ctx) {
    throw new Error(
      "useDashboardState must be used within a DashboardStateProvider."
    );
  }
  return ctx;
}
