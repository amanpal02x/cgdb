/**
 * COACHGUIDE CENTRAL — Shared Frontend Contracts
 * Derived from Frontend Development Specification v1.1 (/api/v1).
 * Designed for reuse across Super Admin, Divisional Admin, and Station Admin dashboards.
 */

export type UserRole =
  | "SUPER_ADMIN"
  | "DIVISIONAL_ADMIN"
  | "STATION_ADMIN";

export type DirectionStatus = "UP" | "DOWN" | "UNKNOWN";

export type PlatformConfidence = "CURRENT" | "PROVISIONAL" | "UNKNOWN";

export type MappingStatus = "VALIDATED" | "PROVISIONAL" | "BLOCKED" | "STALE";

export type DeviceStatus =
  | "AWAITING_PAIRING"
  | "ONLINE"
  | "OFFLINE"
  | "DISABLED";

export type CommandStatus =
  | "PENDING"
  | "DELIVERED"
  | "APPLIED"
  | "FAILED"
  | "EXPIRED";

export type AlertSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type AlertStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED" | "ESCALATED";

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiErrorResponse {
  code: string;
  message: string;
  requestId: string;
  fieldErrors?: Record<string, string[]>;
}

export interface AsyncJobResponse {
  jobId: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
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

export interface UpcomingArrivalItem {
  id: string;
  trainNumber: string;
  trainName: string;
  stationCode: string;
  stationName: string;
  direction: DirectionStatus;
  normalPlatform: string | null;
  reportedPlatform: string | null;
  platformConfidence: PlatformConfidence;
  etaUtc: string | null;
  delayMinutes: number | null;
  guidanceWindow: "T60" | "T15" | "T10" | "NONE";
  mappingStatus: MappingStatus;
}

export interface AlertItem {
  id: string;
  severity: AlertSeverity;
  source: string;
  affectedResource: string;
  resourceRoute?: string;
  message: string;
  createdAtUtc: string;
  status: AlertStatus;
  ownerName: string | null;
}

export interface DashboardSummaryData {
  counts: DashboardCounts;
  stationReadiness: StationReadinessMetrics;
  displayHealth: DisplayHealthMetrics;
  upcomingArrivals: UpcomingArrivalItem[];
  recentAlerts: AlertItem[];
  lastRefreshedUtc: string | null;
}

export interface AdminUserProfile {
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  scopeLabel: string;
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
  tableColumns?: string[];
  primaryActions?: string[];
}

export interface NavCategoryConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}
