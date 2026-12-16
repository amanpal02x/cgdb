export type UserRole =
  | "SUPER_ADMIN"
  | "DIVISIONAL_ADMIN"
  | "STATION_ADMIN";

export interface DivisionRecord {
  id: string;
  code: string;
  name: string;
  zoneCode: string;
  stationCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedUserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  divisionId: string | null;
  divisionCode?: string | null;
  divisionName?: string | null;
  stationCode: string | null;
  stationName?: string | null;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LiveDashboardSummary {
  counts: {
    divisions: number;
    stations: number;
    platforms: number;
    users: number;
    upcomingArrivals: number;
  };
  stations: Array<{
    stationCode: string;
    stationName: string;
    zoneCode: string;
    division: string;
    platformCount: number;
    stoppingTrainCount: number;
    displayEnabled?: boolean;
    coachGuidanceWindowMinutes?: number;
    displayPath: string;
  }>;
  upcomingArrivals: Array<{
    stationCode: string;
    stationName: string;
    trainNo: string;
    trainName: string;
    expectedArrival: string;
    delayMinutes: number;
    platform: string;
    stage: string;
    liveStatus: string;
  }>;
  apiHealth: {
    status: string;
    hasApiKey: boolean;
    lastError: string | null;
  };
}

export interface JurisdictionOption {
  id: string;
  label: string;
  level: "GLOBAL" | "DIVISION" | "STATION";
  code?: string;
}

export interface DashboardCounts {
  divisions: number | null;
  stations: number | null;
  upcomingArrivals: number | null;
  onlineDisplays: number | null;
  offlineDisplays: number | null;
  activeAlerts: number | null;
}

export interface StationReadinessMetrics {
  totalStations: number | null;
  activeStations: number | null;
  inOnboarding: number | null;
  pendingApproval: number | null;
  directionVerifiedCount: number | null;
  platformsApprovedCount: number | null;
  zonesValidatedCount: number | null;
  displaysPairedCount: number | null;
}

export interface DisplayHealthMetrics {
  totalDevices: number | null;
  online: number | null;
  offline: number | null;
  awaitingPairing: number | null;
  disabled: number | null;
  staleHeartbeats: number | null;
  pendingCommands: number | null;
}

export interface DashboardSummaryData {
  counts: DashboardCounts;
  stationReadiness: StationReadinessMetrics;
  displayHealth: DisplayHealthMetrics;
  upcomingArrivals: unknown[];
  recentAlerts: unknown[];
  lastRefreshedUtc: string | null;
}

export interface AdminUserProfile {
  id?: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  scopeLabel: string;
  divisionId?: string | null;
  divisionName?: string | null;
  stationCode?: string | null;
}

export interface NavItemConfig {
  id: string;
  order: number;
  title: string;
  shortTitle?: string;
  href: string;
  iconKey: string;
  description: string;
  backendEndpoints: string[];
  roles: UserRole[];
  categoryId: string;
}

export interface NavCategoryConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}
