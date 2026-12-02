import type { DisplayBoardState } from "@/types/legacy-board";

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
