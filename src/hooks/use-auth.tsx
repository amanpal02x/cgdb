"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  clearAuthToken,
  getAuthToken,
  getCachedAuthUser,
  setAuthToken,
  setCachedAuthUser,
} from "@/lib/api-client";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";
import { authService, dashboardService } from "@/services/api.service";
import type { ManagedUserRecord } from "@/types/coachguide";

interface AuthContextValue {
  user: ManagedUserRecord | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<ManagedUserRecord>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = React.useState<ManagedUserRecord | null>(null);
  const [loading, setLoading] = React.useState(true);
  const verifiedRef = React.useRef(false);

  const isPublicDisplay =
    pathname.startsWith("/display") || pathname.startsWith("/d/");

  const refreshMe = React.useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setCachedAuthUser(null);
      setUser(null);
      setLoading(false);
      return;
    }

    // Hydrate cached user immediately so AuthGuard does not block page rendering
    const cached = getCachedAuthUser();
    if (cached) {
      setUser(cached);
      setLoading(false);
    }

    try {
      const { user: current } = await authService.me();
      setCachedAuthUser(current);
      setUser(current);
    } catch {
      clearAuthToken();
      setUser(null);
    } finally {
      verifiedRef.current = true;
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (isPublicDisplay) {
      setLoading(false);
      return;
    }
    if (!verifiedRef.current) {
      void refreshMe();
    }
  }, [isPublicDisplay, refreshMe]);

  const login = React.useCallback(
    async (email: string, password: string) => {
      const { token, user: loggedIn } = await authService.login(email, password);
      setAuthToken(token);
      setCachedAuthUser(loggedIn);
      setUser(loggedIn);
      verifiedRef.current = true;
      void dashboardService.prefetchSummary();
      router.replace(ROLE_HOME_PATH[loggedIn.role]);
      return loggedIn;
    },
    [router]
  );

  const logout = React.useCallback(async () => {
    await authService.logout();
    clearAuthToken();
    setUser(null);
    verifiedRef.current = false;
    router.replace("/login");
  }, [router]);

  const value = React.useMemo<AuthContextValue>(
    () => ({ user, loading, login, logout, refreshMe }),
    [user, loading, login, logout, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
