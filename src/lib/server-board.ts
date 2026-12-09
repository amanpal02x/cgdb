import fs from "node:fs";
import path from "node:path";
import type { DisplayBoardState } from "@/types/legacy-board";

const globalForBuild = globalThis as typeof globalThis & {
  __cgClientBuildId?: string;
};

export function getClientBuildId(): string {
  if (globalForBuild.__cgClientBuildId) {
    return globalForBuild.__cgClientBuildId;
  }
  try {
    const buildIdPath = path.join(process.cwd(), ".next", "BUILD_ID");
    if (fs.existsSync(buildIdPath)) {
      const id = fs.readFileSync(buildIdPath, "utf8").trim();
      if (id) {
        globalForBuild.__cgClientBuildId = id;
        return id;
      }
    }
  } catch {
    // Ignore filesystem errors and fall back to runtime token (e.g. next dev)
  }
  const fallback = `runtime-${Date.now().toString(36)}`;
  globalForBuild.__cgClientBuildId = fallback;
  return fallback;
}

function getServerApiBase(): string {
  const raw =
    process.env.INTERNAL_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://127.0.0.1:4000";
  return raw
    .trim()
    .replace(/\/+$/, "")
    .replace("://localhost", "://127.0.0.1");
}

export async function fetchInitialBoardForSsr(
  stationCode?: string,
  displayKey?: string
): Promise<{
  initialBoard: DisplayBoardState | null;
  initialError: string | null;
}> {
  const params = new URLSearchParams();
  if (stationCode) params.set("station", stationCode.trim().toUpperCase());
  if (displayKey) params.set("k", displayKey.trim());
  const qs = params.toString() ? `?${params.toString()}` : "";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);

  try {
    const res = await fetch(`${getServerApiBase()}/api/board${qs}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (res.status === 404) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        initialBoard: null,
        initialError:
          err.error ||
          `Station ${stationCode?.trim().toUpperCase() || ""} is not configured`,
      };
    }
    if (!res.ok) {
      return { initialBoard: null, initialError: null };
    }
    const data = (await res.json()) as DisplayBoardState;
    return { initialBoard: data, initialError: null };
  } catch {
    return { initialBoard: null, initialError: null };
  } finally {
    clearTimeout(timer);
  }
}
