import { authFetch } from "@/lib/api-client";
import type {
  DivisionRecord,
  LiveDashboardSummary,
  ManagedUserRecord,
  UserRole,
} from "@/types/coachguide";
import type { DisplayBoardState, StationConfig } from "@/types/legacy-board";

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const authService = {
  async login(email: string, password: string) {
    const res = await authFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    return parseJson<{ token: string; user: ManagedUserRecord }>(res);
  },
  async me() {
    const res = await authFetch("/api/auth/me");
    return parseJson<{ user: ManagedUserRecord }>(res);
  },
  async logout() {
    await authFetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  },
  async changePassword(currentPassword: string, newPassword: string) {
    const res = await authFetch("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return parseJson<{ ok: boolean }>(res);
  },
};

export const divisionsService = {
  async list() {
    const res = await authFetch("/api/divisions");
    return parseJson<{ divisions: DivisionRecord[] }>(res);
  },
  async create(input: { code: string; name: string; zoneCode: string }) {
    const res = await authFetch("/api/divisions", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return parseJson<{ division: DivisionRecord }>(res);
  },
  async update(id: string, patch: { code?: string; name?: string; zoneCode?: string }) {
    const res = await authFetch(`/api/divisions/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    return parseJson<{ division: DivisionRecord }>(res);
  },
  async remove(id: string) {
    const res = await authFetch(`/api/divisions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return parseJson<{ ok: boolean }>(res);
  },
};

export const usersService = {
  async list() {
    const res = await authFetch("/api/users");
    return parseJson<{ users: ManagedUserRecord[] }>(res);
  },
  async create(input: {
    name: string;
    email: string;
    password: string;
    role: Exclude<UserRole, "SUPER_ADMIN">;
    divisionId?: string | null;
    stationCode?: string | null;
  }) {
    const res = await authFetch("/api/users", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return parseJson<{ user: ManagedUserRecord }>(res);
  },
  async update(
    id: string,
    patch: {
      name?: string;
      email?: string;
      password?: string;
      role?: Exclude<UserRole, "SUPER_ADMIN">;
      divisionId?: string | null;
      stationCode?: string | null;
      isActive?: boolean;
    }
  ) {
    const res = await authFetch(`/api/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    return parseJson<{ user: ManagedUserRecord }>(res);
  },
  async remove(id: string) {
    const res = await authFetch(`/api/users/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return parseJson<{ ok: boolean }>(res);
  },
};

export const stationsService = {
  async list() {
    const res = await authFetch("/api/stations");
    return parseJson<{
      activeStationCode: string;
      stations: StationConfig[];
    }>(res);
  },
  async getByCode(code: string) {
    const res = await authFetch(`/api/stations/${encodeURIComponent(code)}`);
    return parseJson<{
      station: StationConfig;
      board: DisplayBoardState;
      inferredDirections?: Record<string, "UP" | "DOWN">;
    }>(res);
  },
  async search(query: string, divisionId?: string | null) {
    const params = new URLSearchParams({ q: query });
    if (divisionId) params.set("divisionId", divisionId);
    const res = await authFetch(`/api/stations/search?${params.toString()}`);
    return parseJson<{
      suggestions: {
        code: string;
        name: string;
        division?: string;
        divisionName?: string;
        railway?: string;
        matchesDivision?: boolean;
      }[];
    }>(res);
  },
  async lookup(code: string) {
    const res = await authFetch(`/api/station/lookup/${encodeURIComponent(code)}`);
    return parseJson<{
      ok: boolean;
      data: { code?: string; name?: string; division?: string; divisionName?: string } | null;
      platformCount: number | null;
      platformNumbers: string[];
      rawPlatforms: string | null;
    }>(res);
  },
  async create(input: Record<string, unknown>) {
    const res = await authFetch("/api/stations", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return parseJson<{
      station: StationConfig;
      displayPath: string;
      fetchedTrainsCount: number;
    }>(res);
  },
  async syncTrains(code: string) {
    const res = await authFetch(`/api/stations/${encodeURIComponent(code)}/sync-trains`, {
      method: "POST",
    });
    return parseJson<{ ok: boolean; fetchedTrainsCount: number }>(res);
  },
  async activate(code: string) {
    const res = await authFetch(`/api/stations/${encodeURIComponent(code)}/activate`, {
      method: "POST",
    });
    return parseJson<{ activeStationCode: string; config: StationConfig }>(res);
  },
  async setDisplayPower(code: string, enabled: boolean) {
    const res = await authFetch(`/api/stations/${encodeURIComponent(code)}/display-power`, {
      method: "POST",
      body: JSON.stringify({ enabled }),
    });
    return parseJson<{ station: StationConfig; displayEnabled: boolean }>(res);
  },
  async setCoachGuidance(code: string, enabled: boolean) {
    const res = await authFetch(`/api/stations/${encodeURIComponent(code)}/coach-guidance`, {
      method: "POST",
      body: JSON.stringify({ enabled }),
    });
    return parseJson<{ station: StationConfig; coachGuidanceEnabled: boolean }>(res);
  },
  async reloadScreens(code: string) {
    const res = await authFetch(`/api/stations/${encodeURIComponent(code)}/reload-screens`, {
      method: "POST",
    });
    return parseJson<{
      ok: boolean;
      stationCode: string;
      reloadToken: string;
      notifiedClients: number;
    }>(res);
  },
  async updateConfig(patch: Partial<StationConfig> & { stationCode: string }) {
    const res = await authFetch("/api/config", {
      method: "PUT",
      body: JSON.stringify(patch),
    });
    return parseJson<{ config: StationConfig }>(res);
  },
  async remove(code: string) {
    const res = await authFetch(`/api/stations/${encodeURIComponent(code)}`, {
      method: "DELETE",
    });
    return parseJson<{ activeStationCode: string; stations: StationConfig[] }>(res);
  },
};

let prefetchedSummary: {
  promise: Promise<LiveDashboardSummary>;
  createdAt: number;
} | null = null;

export const dashboardService = {
  prefetchSummary() {
    const promise = authFetch("/api/dashboard/summary").then((res) =>
      parseJson<LiveDashboardSummary>(res)
    );
    promise.catch(() => {
      prefetchedSummary = null;
    });
    prefetchedSummary = { promise, createdAt: Date.now() };
    return promise;
  },
  async summary(force = false) {
    if (
      !force &&
      prefetchedSummary &&
      Date.now() - prefetchedSummary.createdAt < 10_000
    ) {
      const hit = prefetchedSummary.promise;
      prefetchedSummary = null;
      return hit;
    }
    const res = await authFetch("/api/dashboard/summary");
    return parseJson<LiveDashboardSummary>(res);
  },
};
