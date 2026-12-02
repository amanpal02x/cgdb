"use client";

import * as React from "react";
import { dashboardService } from "@/services/api.service";
import type {
  AdminUserProfile,
  LiveDashboardSummary,
} from "@/types/coachguide";

interface DashboardContextValue {
  isRefreshing: boolean;
  triggerRefresh: () => void;
  ensureSummaryLoaded: () => void;
  liveSummary: LiveDashboardSummary | null;
  user: AdminUserProfile;
  apiConnected: boolean;
}

const DashboardContext = React.createContext<DashboardContextValue | null>(
  null
);

export function DashboardStateProvider({
  children,
  user,
}: {
  children: React.ReactNode;
  user: AdminUserProfile;
}) {
  const [liveSummary, setLiveSummary] = React.useState<LiveDashboardSummary | null>(null);
  const [apiConnected, setApiConnected] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const inflightRef = React.useRef<Promise<void> | null>(null);
  const loadedRef = React.useRef(false);

  const fetchSummary = React.useCallback(async (force = false) => {
    if (inflightRef.current) return inflightRef.current;
    setIsRefreshing(true);
    const task = (async () => {
      try {
        const data = await dashboardService.summary(force);
        setLiveSummary(data);
        setApiConnected(true);
        loadedRef.current = true;
      } catch {
        setApiConnected(false);
      } finally {
        setIsRefreshing(false);
        inflightRef.current = null;
      }
    })();
    inflightRef.current = task;
    return task;
  }, []);

  const ensureSummaryLoaded = React.useCallback(() => {
    if (!loadedRef.current) {
      void fetchSummary(false);
    }
  }, [fetchSummary]);

  const value = React.useMemo<DashboardContextValue>(
    () => ({
      isRefreshing,
      triggerRefresh: () => {
        void fetchSummary(true);
      },
      ensureSummaryLoaded,
      liveSummary,
      user,
      apiConnected,
    }),
    [apiConnected, ensureSummaryLoaded, fetchSummary, isRefreshing, liveSummary, user]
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
