import type {
  AdminUserProfile,
  DashboardSummaryData,
  JurisdictionOption,
  UserRole,
} from "@/types/coachguide";

/**
 * Empty baseline summary matching /api/v1/dashboard/summary.
 * Zero dummy data: all metrics start as null and render as "—".
 */
export const EMPTY_DASHBOARD_SUMMARY: DashboardSummaryData = {
  counts: {
    divisions: null,
    stations: null,
    upcomingArrivals: null,
    onlineDisplays: null,
    offlineDisplays: null,
    activeAlerts: null,
  },
  stationReadiness: {
    totalStations: null,
    activeStations: null,
    inOnboarding: null,
    pendingApproval: null,
    directionVerifiedCount: null,
    platformsApprovedCount: null,
    zonesValidatedCount: null,
    displaysPairedCount: null,
  },
  displayHealth: {
    totalDevices: null,
    online: null,
    offline: null,
    awaitingPairing: null,
    disabled: null,
    staleHeartbeats: null,
    pendingCommands: null,
  },
  upcomingArrivals: [],
  recentAlerts: [],
  lastRefreshedUtc: null,
};

export const GLOBAL_JURISDICTION_OPTION: JurisdictionOption = {
  id: "GLOBAL",
  label: "All Jurisdictions (Global)",
  level: "GLOBAL",
};

export const ROLE_JURISDICTION_DEFAULTS: Record<UserRole, JurisdictionOption> =
  {
    SUPER_ADMIN: GLOBAL_JURISDICTION_OPTION,
    DIVISIONAL_ADMIN: {
      id: "DIVISION_SCOPED",
      label: "Assigned Division",
      level: "DIVISION",
    },
    STATION_ADMIN: {
      id: "STATION_SCOPED",
      label: "Assigned Station",
      level: "STATION",
    },
  };

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  SUPER_ADMIN: "/dashboard",
  DIVISIONAL_ADMIN: "/divisional/dashboard",
  STATION_ADMIN: "/station/dashboard",
};

export const ROLE_SHELL_IDENTITIES: Record<UserRole, AdminUserProfile> = {
  SUPER_ADMIN: {
    name: "Super Administrator",
    email: "—",
    role: "SUPER_ADMIN",
    roleLabel: "Super Admin",
    scopeLabel: "Global Scope",
  },
  DIVISIONAL_ADMIN: {
    name: "Divisional Administrator",
    email: "—",
    role: "DIVISIONAL_ADMIN",
    roleLabel: "Divisional Admin",
    scopeLabel: "Division Scope",
  },
  STATION_ADMIN: {
    name: "Station Administrator",
    email: "—",
    role: "STATION_ADMIN",
    roleLabel: "Station Admin",
    scopeLabel: "Station Scope",
  },
};

export const SUPER_ADMIN_SHELL_IDENTITY = ROLE_SHELL_IDENTITIES.SUPER_ADMIN;

/**
 * Formats an ISO-8601 UTC timestamp for display in Asia/Kolkata (IST).
 * Returns "—" when timestamp is null or unavailable.
 */
export function formatIstTimestamp(isoUtc: string | null | undefined): string {
  if (!isoUtc) return "—";
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(parsed);
}

/**
 * Formats nullable numeric counts consistently as "—".
 */
export function formatCountValue(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-IN").format(value);
}

/**
 * Formats delay minutes into compact hours and minutes (e.g. "2h 50m", "2h", "45m").
 */
export function formatDelayHoursMinutes(delayMinutes: number): string {
  const safeMin = Math.max(0, Math.round(delayMinutes));
  const hours = Math.floor(safeMin / 60);
  const mins = safeMin % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${safeMin}m`;
}

export const DEFAULT_ZONE_TIMING_MINUTES = 30;

export const ZONE_TIMING_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 10, label: "10 min" },
  { value: 15, label: "15 min" },
  { value: 20, label: "20 min" },
  { value: 30, label: "30 min (Default)" },
  { value: 45, label: "45 min" },
  { value: 60, label: "60 min" },
  { value: 90, label: "90 min" },
  { value: 120, label: "2 hr" },
  { value: 180, label: "3 hr" },
  { value: 240, label: "4 hr" },
];

export function formatZoneTimingLabel(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    return `${minutes / 60} hr`;
  }
  return `${minutes} min`;
}

export function getTrainArrivalStatusBadge(tr: {
  cancelled?: boolean;
  liveStatus?: string;
  delayMinutes: number;
}): { label: string; className: string } {
  const delayed = tr.delayMinutes > 0;
  const dur = delayed ? formatDelayHoursMinutes(tr.delayMinutes) : "";

  if (tr.cancelled) {
    return { label: "Cancelled", className: "bg-red-100 text-red-700" };
  }
  if (delayed) {
    const prefix =
      tr.liveStatus === "ARRIVED"
        ? "Arrived · Delayed"
        : tr.liveStatus === "DEPARTED"
          ? "Departed · Delayed"
          : "Delayed";
    return {
      label: `${prefix} ${dur}`,
      className: "bg-red-100 text-red-700",
    };
  }
  if (tr.liveStatus === "ARRIVED") {
    return { label: "Arrived", className: "bg-emerald-100 text-emerald-800" };
  }
  if (tr.liveStatus === "DEPARTED") {
    return { label: "Departed", className: "bg-amber-100 text-amber-800" };
  }
  return { label: "On Time", className: "bg-emerald-100 text-emerald-800" };
}
