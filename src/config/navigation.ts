import type {
  NavCategoryConfig,
  NavItemConfig,
  UserRole,
} from "@/types/coachguide";

/**
 * Role-Aware Navigation Catalog
 * - Super Admin: 29 route mappings (14 sidebar items)
 * - Divisional Admin: 18 pages
 * - Station Admin: 14 pages
 */
export const SUPER_ADMIN_NAV_CATEGORIES: NavCategoryConfig[] = [
  {
    id: "command",
    label: "Command & Monitoring",
    items: [
      {
        id: "central-dashboard",
        order: 1,
        title: "Central Dashboard",
        href: "/dashboard",
        iconKey: "layout-dashboard",
        description: "Global counts, health, alerts; drill down and export",
        backendEndpoints: ["GET /api/v1/dashboard/summary"],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "command",
      },
      {
        id: "live-operations",
        order: 2,
        title: "Live Operations",
        href: "/operations",
        iconKey: "activity",
        description:
          "All station arrivals, mappings and devices; inspect run/stop",
        backendEndpoints: ["GET /api/v1/operations/live"],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN"],
        categoryId: "command",
      },
      {
        id: "alerts-notifications",
        order: 3,
        title: "Alerts & Notifications",
        href: "/alerts",
        iconKey: "bell-ring",
        description: "Filter severity, acknowledge, assign, resolve and escalate",
        backendEndpoints: [
          "GET /api/v1/alerts",
          "POST /api/v1/alerts/:id/acknowledge",
          "POST /api/v1/alerts/:id/resolve",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "command",
      },
    ],
  },
  {
    id: "infrastructure",
    label: "Railway Infrastructure",
    items: [
      {
        id: "divisions",
        order: 4,
        title: "Division Management",
        href: "/divisions",
        iconKey: "network",
        description: "Create/edit division and assign admin",
        backendEndpoints: [
          "GET /api/v1/divisions",
          "POST /api/v1/divisions",
          "PATCH /api/v1/divisions/:id",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "infrastructure",
      },
      {
        id: "stations",
        order: 5,
        title: "Station Management",
        href: "/stations",
        iconKey: "building-2",
        description:
          "Register, configure direction, onboarding, approve and activate",
        backendEndpoints: [
          "GET /api/v1/stations",
          "POST /api/v1/stations",
          "GET /api/v1/lookups/stations/:code",
          "PUT /api/v1/stations/:id/direction-config",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "infrastructure",
      },
      {
        id: "platforms",
        order: 6,
        title: "Platform Management",
        href: "/platforms",
        iconKey: "ruler",
        description:
          "Physical ends, dimensions, line type, stopping rules, version approval",
        backendEndpoints: [
          "GET /api/v1/stations/:id/platforms",
          "POST /api/v1/stations/:id/platforms",
          "POST /api/v1/platforms/:id/approve",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "infrastructure",
      },
      {
        id: "boarding-zones",
        order: 7,
        title: "Boarding Zone Management",
        href: "/boarding-zones",
        iconKey: "map-pin",
        description:
          "Generate/edit measured zones, sign locations, layout validation",
        backendEndpoints: [
          "GET /api/v1/platforms/:id/zones",
          "POST /api/v1/platforms/:id/zones/generate",
          "PUT /api/v1/platforms/:id/zones/bulk",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "infrastructure",
      },
    ],
  },
  {
    id: "trains",
    label: "Train & Coach Mapping",
    items: [
      {
        id: "train-master",
        order: 8,
        title: "Train Master",
        href: "/trains",
        iconKey: "train-front",
        description: "Import/sync routes, schedules, running days; archive",
        backendEndpoints: [
          "GET /api/v1/trains",
          "GET /api/v1/trains/:id/route",
          "GET /api/v1/lookups/trains/:number",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "trains",
      },
      {
        id: "train-import",
        order: 9,
        title: "Train Import & Sync",
        href: "/trains/import",
        iconKey: "refresh-cw",
        description:
          "Import timetable, review diffs, confirm records, job history",
        backendEndpoints: [
          "POST /api/v1/stations/:id/train-imports",
          "GET /api/v1/train-imports/:jobId",
          "POST /api/v1/train-imports/:jobId/confirm",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN"],
        categoryId: "trains",
      },
      {
        id: "train-platform-mapping",
        order: 10,
        title: "Train-Platform Mapping",
        href: "/trains/platform-mapping",
        iconKey: "git-branch",
        description:
          "Normal platform, suggest/verify direction, stopping rules, exceptions",
        backendEndpoints: [
          "GET /api/v1/stations/:id/trains",
          "POST /api/v1/station-trains/:id/verify-direction",
          "POST /api/v1/station-trains/bulk-verify",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "trains",
      },
      {
        id: "live-train-monitoring",
        order: 11,
        title: "Live Train Monitoring",
        href: "/trains/live",
        iconKey: "radar",
        description:
          "ETA, delay, platform, journey date, freshness; controlled refresh",
        backendEndpoints: [
          "GET /api/v1/stations/:id/trains/live",
          "GET /api/v1/train-runs/:id/live",
          "POST /api/v1/train-runs/:id/refresh",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "trains",
      },
      {
        id: "coach-composition",
        order: 12,
        title: "Coach Composition",
        href: "/trains/composition",
        iconKey: "layers",
        description:
          "Inspect sequence/timeline, verified variants, dimension master",
        backendEndpoints: [
          "GET /api/v1/train-runs/:id/composition",
          "GET /api/v1/train-runs/:id/composition-timeline",
          "GET /api/v1/coach-dimensions",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "trains",
      },
      {
        id: "coach-mapping-engine",
        order: 13,
        title: "Coach Mapping Engine",
        href: "/coach-mapping",
        iconKey: "compass",
        description:
          "Preview positions, validate, recalculate, resolve exceptions",
        backendEndpoints: [
          "GET /api/v1/stations/:id/coach-mappings",
          "POST /api/v1/coach-mappings/preview",
          "POST /api/v1/coach-mappings/:id/recalculate",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "trains",
      },
      {
        id: "automatic-scheduler",
        order: 14,
        title: "Automatic Scheduler",
        href: "/scheduler",
        iconKey: "clock",
        description: "60/15/10 rules, job status, retry and history",
        backendEndpoints: [
          "GET /api/v1/stations/:id/schedule",
          "GET /api/v1/scheduler/jobs",
          "PUT /api/v1/scheduler/rules",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "trains",
      },
    ],
  },
  {
    id: "displays",
    label: "Displays & Messaging",
    items: [
      {
        id: "display-devices",
        order: 15,
        title: "Display Devices",
        href: "/displays",
        iconKey: "monitor",
        description: "Register, edit, pair, copy URL, disable and revoke",
        backendEndpoints: [
          "GET /api/v1/displays",
          "POST /api/v1/displays",
          "POST /api/v1/displays/:id/pairing-code",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "displays",
      },
      {
        id: "display-details-control",
        order: 16,
        title: "Display Details & Control",
        href: "/displays/control",
        iconKey: "sliders-horizontal",
        description:
          "Preview, acknowledged version, heartbeat, reload/test/override",
        backendEndpoints: [
          "GET /api/v1/displays/:id/preview",
          "GET /api/v1/displays/:id/health",
          "POST /api/v1/displays/:id/commands",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "displays",
      },
      {
        id: "display-templates",
        order: 17,
        title: "Display Templates",
        href: "/display-templates",
        iconKey: "layout-template",
        description: "Create/edit/publish layouts, languages, resolution",
        backendEndpoints: [
          "GET /api/v1/display-templates",
          "POST /api/v1/display-templates",
          "PATCH /api/v1/display-templates/:id",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN"],
        categoryId: "displays",
      },
      {
        id: "announcements",
        order: 18,
        title: "Announcements",
        href: "/announcements",
        iconKey: "megaphone",
        description: "Target, schedule, publish, cancel, expiry and priority",
        backendEndpoints: [
          "GET /api/v1/announcements",
          "POST /api/v1/announcements",
          "POST /api/v1/announcements/:id/publish",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "displays",
      },
    ],
  },
  {
    id: "integrations",
    label: "API & Integrations",
    items: [
      {
        id: "api-overview",
        order: 19,
        title: "API Overview",
        href: "/api-management",
        iconKey: "server",
        description: "Provider health, quotas, usage and errors",
        backendEndpoints: [
          "GET /api/v1/integrations/usage",
          "GET /api/v1/integrations/health",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "integrations",
      },
      {
        id: "api-providers",
        order: 20,
        title: "API Provider Configuration",
        href: "/api-management/providers",
        iconKey: "key-round",
        description: "Secret reference, test connection, rotate credentials",
        backendEndpoints: [
          "GET /api/v1/integrations/providers",
          "POST /api/v1/integrations/providers/:id/test",
          "POST /api/v1/integrations/providers/:id/credentials/rotate",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "integrations",
      },
      {
        id: "api-endpoints",
        order: 21,
        title: "API Endpoint Management",
        href: "/api-management/endpoints",
        iconKey: "webhook",
        description: "Allowlisted capabilities, schemas, enable/test",
        backendEndpoints: [
          "GET /api/v1/integrations/endpoints",
          "PATCH /api/v1/integrations/endpoints/:id",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "integrations",
      },
      {
        id: "api-fetch-scheduler",
        order: 22,
        title: "API Fetch Scheduler",
        href: "/api-management/scheduler",
        iconKey: "timer",
        description: "Rate limits, adaptive polling, retry policies",
        backendEndpoints: [
          "GET /api/v1/integrations/fetch-rules",
          "PUT /api/v1/integrations/fetch-rules",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "integrations",
      },
      {
        id: "api-request-logs",
        order: 23,
        title: "API Request Logs",
        href: "/api-management/logs",
        iconKey: "file-code-2",
        description: "Filter endpoint, status, latency; sanitized export",
        backendEndpoints: ["GET /api/v1/integrations/logs"],
        roles: ["SUPER_ADMIN"],
        categoryId: "integrations",
      },
      {
        id: "api-data-explorer",
        order: 24,
        title: "API Data Explorer",
        href: "/api-management/explorer",
        iconKey: "search-code",
        description: "Allowlisted diagnostic queries, raw/normalized comparison",
        backendEndpoints: ["POST /api/v1/integrations/explorer/query"],
        roles: ["SUPER_ADMIN"],
        categoryId: "integrations",
      },
    ],
  },
  {
    id: "governance",
    label: "Governance & System",
    items: [
      {
        id: "user-management",
        order: 25,
        title: "User Management",
        href: "/users",
        iconKey: "users",
        description: "Create/edit/suspend users and assign scopes",
        backendEndpoints: [
          "GET /api/v1/users",
          "POST /api/v1/users",
          "POST /api/v1/users/:id/suspend",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN"],
        categoryId: "governance",
      },
      {
        id: "roles-permissions",
        order: 26,
        title: "Roles & Permissions",
        href: "/roles",
        iconKey: "shield-check",
        description: "Action-level permissions and scope constraints",
        backendEndpoints: [
          "GET /api/v1/roles",
          "GET /api/v1/permissions",
          "PATCH /api/v1/roles/:id/permissions",
        ],
        roles: ["SUPER_ADMIN"],
        categoryId: "governance",
      },
      {
        id: "reports-analytics",
        order: 27,
        title: "Reports & Analytics",
        href: "/reports",
        iconKey: "bar-chart-3",
        description: "Global reports, filters and exports",
        backendEndpoints: [
          "GET /api/v1/reports/operations",
          "GET /api/v1/reports/mapping",
          "GET /api/v1/reports/displays",
          "POST /api/v1/reports/export",
        ],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "governance",
      },
      {
        id: "audit-logs",
        order: 28,
        title: "Audit Logs",
        href: "/audit-logs",
        iconKey: "scroll-text",
        description: "Search and export immutable activity history",
        backendEndpoints: ["GET /api/v1/audit-logs"],
        roles: ["SUPER_ADMIN"],
        categoryId: "governance",
      },
      {
        id: "system-settings",
        order: 29,
        title: "System Settings",
        href: "/settings",
        iconKey: "settings",
        description: "Global defaults, security, retention, backups",
        backendEndpoints: ["GET /api/v1/settings", "PATCH /api/v1/settings"],
        roles: ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"],
        categoryId: "governance",
      },
    ],
  },
];

const ROLE_ROUTE_PREFIX: Record<UserRole, string> = {
  SUPER_ADMIN: "",
  DIVISIONAL_ADMIN: "/divisional",
  STATION_ADMIN: "/station",
};

const ROLE_ITEM_OVERRIDES: Partial<
  Record<UserRole, Record<string, { title: string; description: string }>>
> = {
  DIVISIONAL_ADMIN: {
    "central-dashboard": {
      title: "Divisional Dashboard",
      description: "Station readiness, devices, arrivals",
    },
    "coach-mapping-engine": {
      title: "Coach Mapping",
      description: "Validate physical mapping and corrections",
    },
    "system-settings": {
      title: "Audit & Settings",
      description: "Activity and permitted local defaults",
    },
  },
  STATION_ADMIN: {
    "central-dashboard": {
      title: "Station Dashboard",
      description: "Today trains, active guidance, LED health",
    },
    stations: {
      title: "Station Profile",
      description: "View direction and configuration; request changes",
    },
    platforms: {
      title: "Platform Layout",
      description: "View geometry and stopping rules; request corrections",
    },
    "boarding-zones": {
      title: "Boarding Zones",
      description: "View permanent signs and boundaries",
    },
    "coach-mapping-engine": {
      title: "Coach Guidance",
      description: "Preview mapping and authorized temporary correction",
    },
    "automatic-scheduler": {
      title: "Display Schedule",
      description: "Upcoming 60/15/10 events",
    },
    "reports-analytics": {
      title: "Reports & Activity",
      description: "Daily reports and audit history",
    },
    "system-settings": {
      title: "Station Settings",
      description: "Permitted local preferences",
    },
  },
};

export function getNavCategoriesForRole(role: UserRole): NavCategoryConfig[] {
  const prefix = ROLE_ROUTE_PREFIX[role];
  const overrides = ROLE_ITEM_OVERRIDES[role] ?? {};

  return SUPER_ADMIN_NAV_CATEGORIES.map((category) => ({
    ...category,
    items: category.items
      .filter((item) => item.roles.includes(role))
      .map((item) => {
        const override = overrides[item.id];
        return {
          ...item,
          title: override?.title ?? item.title,
          description: override?.description ?? item.description,
          href: `${prefix}${item.href}`,
        };
      }),
  })).filter((category) => category.items.length > 0);
}

export function getAllNavItemsForRole(role: UserRole): NavItemConfig[] {
  return getNavCategoriesForRole(role).flatMap((category) => category.items);
}

export const ALL_SUPER_ADMIN_NAV_ITEMS: NavItemConfig[] =
  getAllNavItemsForRole("SUPER_ADMIN");

const SUPER_ADMIN_SIDEBAR_GROUPS: Array<{ id: string; itemIds: string[] }> = [
  {
    id: "super-core",
    itemIds: [
      "central-dashboard",
      "live-operations",
      "alerts-notifications",
    ],
  },
  {
    id: "super-infra",
    itemIds: [
      "divisions",
      "stations",
      "platforms",
      "boarding-zones",
    ],
  },
  {
    id: "super-operations",
    itemIds: [
      "train-master",
      "train-platform-mapping",
      "live-train-monitoring",
      "coach-mapping-engine",
      "display-devices",
    ],
  },
  {
    id: "super-system",
    itemIds: ["user-management", "system-settings"],
  },
];

export function getSuperAdminSidebarCategories(): NavCategoryConfig[] {
  const byId = new Map(ALL_SUPER_ADMIN_NAV_ITEMS.map((item) => [item.id, item]));
  return SUPER_ADMIN_SIDEBAR_GROUPS.map((group) => ({
    id: group.id,
    label: "",
    items: group.itemIds
      .map((id) => byId.get(id))
      .filter((item): item is NavItemConfig => Boolean(item)),
  }));
}

export function findNavItemByPath(
  pathname: string,
  role?: UserRole
): NavItemConfig | undefined {
  const normalized =
    pathname === "/" ? "/dashboard" : pathname.replace(/\/+$/, "");

  if (role) {
    return getAllNavItemsForRole(role).find((item) => item.href === normalized);
  }

  const roles: UserRole[] = [
    "SUPER_ADMIN",
    "DIVISIONAL_ADMIN",
    "STATION_ADMIN",
  ];
  for (const r of roles) {
    const match = getAllNavItemsForRole(r).find(
      (item) => item.href === normalized
    );
    if (match) return match;
  }
  return undefined;
}

export function findCategoryById(
  categoryId: string
): NavCategoryConfig | undefined {
  return SUPER_ADMIN_NAV_CATEGORIES.find((cat) => cat.id === categoryId);
}
