import type {
  NavCategoryConfig,
  NavItemConfig,
  UserRole,
} from "@/types/coachguide";

/**
 * Strict Role-Only Sidebar Catalog:
 * Only pages that actually exist and are enabled for each logged-in role.
 */
const SUPER_ADMIN_CATEGORIES: NavCategoryConfig[] = [
  {
    id: "super-nav",
    label: "",
    items: [
      {
        id: "central-dashboard",
        order: 1,
        title: "Central Dashboard",
        href: "/dashboard",
        iconKey: "layout-dashboard",
        description: "Global divisions, stations, and live train arrivals",
        backendEndpoints: ["GET /api/dashboard/summary"],
        roles: ["SUPER_ADMIN"],
        categoryId: "super-nav",
      },
      {
        id: "divisions",
        order: 2,
        title: "Division Management",
        href: "/divisions",
        iconKey: "network",
        description: "Create and manage railway divisions",
        backendEndpoints: ["GET /api/divisions", "POST /api/divisions"],
        roles: ["SUPER_ADMIN"],
        categoryId: "super-nav",
      },
      {
        id: "stations",
        order: 3,
        title: "Station Management",
        href: "/stations",
        iconKey: "building-2",
        description: "Add stations across divisions and manage live displays",
        backendEndpoints: ["GET /api/stations", "POST /api/stations"],
        roles: ["SUPER_ADMIN"],
        categoryId: "super-nav",
      },
      {
        id: "users",
        order: 4,
        title: "User Management",
        href: "/users",
        iconKey: "users",
        description: "Create and manage Divisional Admins and Station Admins",
        backendEndpoints: ["GET /api/users", "POST /api/users"],
        roles: ["SUPER_ADMIN"],
        categoryId: "super-nav",
      },
      {
        id: "simulator",
        order: 5,
        title: "Simulator",
        href: "/simulator",
        iconKey: "flask-conical",
        description: "Inject a dummy train and clock override to test station displays",
        backendEndpoints: ["GET /api/stations", "PUT /api/config"],
        roles: ["SUPER_ADMIN"],
        categoryId: "super-nav",
      },
    ],
  },
];

const DIVISIONAL_ADMIN_CATEGORIES: NavCategoryConfig[] = [
  {
    id: "div-nav",
    label: "",
    items: [
      {
        id: "divisional-dashboard",
        order: 1,
        title: "Dashboard",
        href: "/divisional/dashboard",
        iconKey: "layout-dashboard",
        description: "Stations and live arrivals in your division",
        backendEndpoints: ["GET /api/dashboard/summary"],
        roles: ["DIVISIONAL_ADMIN"],
        categoryId: "div-nav",
      },
      {
        id: "divisional-stations",
        order: 2,
        title: "Stations List",
        href: "/divisional/stations",
        iconKey: "building-2",
        description: "Manage stations within your assigned division",
        backendEndpoints: ["GET /api/stations", "POST /api/stations"],
        roles: ["DIVISIONAL_ADMIN"],
        categoryId: "div-nav",
      },
      {
        id: "divisional-users",
        order: 3,
        title: "Station Admins",
        href: "/divisional/users",
        iconKey: "users",
        description: "Create and manage Station Admins for your division",
        backendEndpoints: ["GET /api/users", "POST /api/users"],
        roles: ["DIVISIONAL_ADMIN"],
        categoryId: "div-nav",
      },
    ],
  },
];

const STATION_ADMIN_CATEGORIES: NavCategoryConfig[] = [
  {
    id: "stn-nav",
    label: "",
    items: [
      {
        id: "station-dashboard",
        order: 1,
        title: "Station Dashboard",
        href: "/station/dashboard",
        iconKey: "layout-dashboard",
        description: "Live arrivals and status for your station",
        backendEndpoints: ["GET /api/dashboard/summary"],
        roles: ["STATION_ADMIN"],
        categoryId: "stn-nav",
      },
    ],
  },
];

export function getNavCategoriesForRole(role: UserRole): NavCategoryConfig[] {
  if (role === "SUPER_ADMIN") return SUPER_ADMIN_CATEGORIES;
  if (role === "DIVISIONAL_ADMIN") return DIVISIONAL_ADMIN_CATEGORIES;
  return STATION_ADMIN_CATEGORIES;
}

export function getAllNavItemsForRole(role: UserRole): NavItemConfig[] {
  return getNavCategoriesForRole(role).flatMap((category) => category.items);
}

export function findNavItemByPath(
  pathname: string,
  role?: UserRole
): NavItemConfig | undefined {
  const normalized = pathname === "/" ? "/dashboard" : pathname.replace(/\/+$/, "");

  const matchForRole = (r: UserRole) => {
    const items = getAllNavItemsForRole(r);
    return (
      items.find((item) => item.href === normalized) ||
      items.find((item) => normalized.startsWith(`${item.href}/`))
    );
  };

  if (role) {
    return matchForRole(role);
  }

  for (const r of ["SUPER_ADMIN", "DIVISIONAL_ADMIN", "STATION_ADMIN"] as UserRole[]) {
    const match = matchForRole(r);
    if (match) return match;
  }
  return undefined;
}
