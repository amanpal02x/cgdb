"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  StationQuickLauncher,
  type QuickStationSummary,
} from "@/components/kiosk/station-quick-launcher";
import { useAuth } from "@/hooks/use-auth";
import { apiUrl } from "@/lib/api-client";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";

export default function HomePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [quickLaunch, setQuickLaunch] = React.useState<{
    checked: boolean;
    enabled: boolean;
    stations: QuickStationSummary[];
    apiStatus: string | null;
    apiError: string | null;
  }>({
    checked: false,
    enabled: false,
    stations: [],
    apiStatus: null,
    apiError: null,
  });

  React.useEffect(() => {
    let active = true;
    const checkQuickLaunch = async () => {
      try {
        const res = await fetch(apiUrl("/api/station/quick-status"), {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => ({}))) as {
          quickLaunchEnabled?: boolean;
          stations?: QuickStationSummary[];
          apiHealth?: { status?: string; lastError?: string | null };
        };
        if (active && res.ok && data.quickLaunchEnabled) {
          setQuickLaunch({
            checked: true,
            enabled: true,
            stations: Array.isArray(data.stations) ? data.stations : [],
            apiStatus: data.apiHealth?.status ?? null,
            apiError:
              data.apiHealth?.status === "ERROR"
                ? data.apiHealth.lastError ?? "RailKit API error"
                : null,
          });
          return;
        }
      } catch {
        // Fall through to standard authenticated portal routing
      }
      if (active) {
        setQuickLaunch({
          checked: true,
          enabled: false,
          stations: [],
          apiStatus: null,
          apiError: null,
        });
      }
    };

    void checkQuickLaunch();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!quickLaunch.checked || quickLaunch.enabled || loading) return;
    if (!user) {
      router.replace("/login");
    } else {
      router.replace(ROLE_HOME_PATH[user.role]);
    }
  }, [loading, quickLaunch.checked, quickLaunch.enabled, router, user]);

  if (quickLaunch.checked && quickLaunch.enabled) {
    return (
      <StationQuickLauncher
        initialStations={quickLaunch.stations}
        initialApiStatus={quickLaunch.apiStatus}
        initialApiError={quickLaunch.apiError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#081625] text-slate-200 flex items-center justify-center text-sm">
      Loading CoachGuide...
    </div>
  );
}
