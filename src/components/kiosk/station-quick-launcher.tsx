"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Search,
  TrainFront,
} from "lucide-react";
import { apiUrl } from "@/lib/api-client";
import { copyText } from "@/lib/clipboard";

export interface QuickStationSummary {
  stationCode: string;
  stationName: string;
  division?: string;
  zoneCode?: string;
  displayPath: string;
}

interface QuickSuggestion {
  code: string;
  name: string;
  division?: string;
  divisionName?: string;
  railway?: string;
  configured?: boolean;
  cached?: boolean;
  displayPath?: string;
}

function appendKioskParam(displayPath: string): string {
  return displayPath.includes("?")
    ? `${displayPath}&kiosk=1`
    : `${displayPath}?kiosk=1`;
}

export function StationQuickLauncher({
  initialStations = [],
  initialApiStatus,
  initialApiError,
}: {
  initialStations?: QuickStationSummary[];
  initialApiStatus?: string | null;
  initialApiError?: string | null;
}) {
  const [query, setQuery] = React.useState("");
  const [cachedPool, setCachedPool] = React.useState<QuickSuggestion[]>(() =>
    initialStations.map((s) => ({
      code: s.stationCode,
      name: s.stationName,
      division: s.division,
      railway: s.zoneCode,
      configured: true,
      cached: true,
      displayPath: s.displayPath,
    }))
  );
  const [suggestions, setSuggestions] = React.useState<QuickSuggestion[]>([]);
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [activeIdx, setActiveIdx] = React.useState(-1);
  const [searching, setSearching] = React.useState(false);
  const [launching, setLaunching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [savedStations, setSavedStations] =
    React.useState<QuickStationSummary[]>(initialStations);
  const [apiStatus, setApiStatus] = React.useState<string | null>(
    initialApiStatus ?? null
  );
  const [apiError, setApiError] = React.useState<string | null>(
    initialApiError ?? null
  );
  const [launchedResult, setLaunchedResult] = React.useState<{
    stationCode: string;
    stationName: string;
    displayPath: string;
    popupBlocked: boolean;
  } | null>(null);
  const [copiedPath, setCopiedPath] = React.useState(false);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const searchTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    inputRef.current?.focus();

    let active = true;
    void fetch(apiUrl("/api/station/quick-search?q="), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            suggestions?: QuickSuggestion[];
            apiHealth?: { status?: string; lastError?: string | null };
          } | null
        ) => {
          if (!active || !data) return;
          if (Array.isArray(data.suggestions)) {
            setCachedPool(data.suggestions);
            setSuggestions((prev) => (prev.length === 0 ? data.suggestions! : prev));
            setActiveIdx((prev) =>
              prev === -1 && data.suggestions!.length > 0 ? 0 : prev
            );
          }
          if (data.apiHealth?.status) {
            setApiStatus(data.apiHealth.status);
          }
          setApiError(
            data.apiHealth?.status === "ERROR"
              ? data.apiHealth.lastError ?? "RailKit API error"
              : null
          );
        }
      )
      .catch(() => undefined);

    const onOutsideMouseDown = (ev: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(ev.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutsideMouseDown);

    return () => {
      active = false;
      document.removeEventListener("mousedown", onOutsideMouseDown);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      searchAbortRef.current?.abort();
    };
  }, []);

  const handleQueryChange = (nextValue: string) => {
    setQuery(nextValue);
    setDropdownOpen(true);
    setError(null);

    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;

    const trimmed = nextValue.trim();
    if (!trimmed) {
      setSuggestions(cachedPool);
      setActiveIdx(cachedPool.length > 0 ? 0 : -1);
      setSearching(false);
      return;
    }

    const qLower = trimmed.toLowerCase();
    const qUpper = trimmed.toUpperCase();
    const instantLocal = cachedPool.filter(
      (item) =>
        item.code.includes(qUpper) || item.name.toLowerCase().includes(qLower)
    );
    if (instantLocal.length > 0) {
      setSuggestions(instantLocal);
      setActiveIdx(0);
    }

    setSearching(true);
    const controller = new AbortController();
    searchAbortRef.current = controller;

    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/station/quick-search?q=${encodeURIComponent(trimmed)}`),
          { cache: "no-store", signal: controller.signal }
        );
        const data = (await res.json().catch(() => ({}))) as {
          suggestions?: QuickSuggestion[];
          apiHealth?: { status?: string; lastError?: string | null };
        };
        if (controller.signal.aborted) return;
        const list = Array.isArray(data.suggestions) ? data.suggestions : [];
        setSuggestions(list);
        setActiveIdx(list.length > 0 ? 0 : -1);
        if (data.apiHealth?.status) {
          setApiStatus(data.apiHealth.status);
        }
        setApiError(
          data.apiHealth?.status === "ERROR"
            ? data.apiHealth.lastError ?? "RailKit API error"
            : null
        );
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions(instantLocal);
          setActiveIdx(instantLocal.length > 0 ? 0 : -1);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 200);
  };

  const openPlaceholderTab = () => {
    const popup = window.open("about:blank", "_blank");
    if (popup && !popup.closed) {
      try {
        popup.document.title = "Opening CoachGuide Display...";
        popup.document.body.innerHTML =
          '<div style="font-family:system-ui,sans-serif;height:100vh;margin:0;display:flex;align-items:center;justify-content:center;background:#081625;color:#e2e8f0;font-size:18px;font-weight:600;">Configuring station &amp; opening Coach Guidance Display...</div>';
      } catch {
        // Ignore cross-origin document write errors
      }
    }
    return popup;
  };

  const launchStation = async (choice?: QuickSuggestion | null) => {
    const trimmed = query.trim();
    if (!choice && !trimmed) {
      setError("Enter a station name or station code (e.g. Bilaspur or BSP).");
      return;
    }

    setError(null);
    setLaunching(true);
    const popup = openPlaceholderTab();

    try {
      const payload = choice
        ? { stationCode: choice.code, stationName: choice.name }
        : { query: trimmed };

      const res = await fetch(apiUrl("/api/station/quick-launch"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        displayPath?: string;
        station?: QuickStationSummary;
        apiHealth?: { status?: string; lastError?: string | null };
      };

      if (data.apiHealth?.status) {
        setApiStatus(data.apiHealth.status);
        setApiError(
          data.apiHealth.status === "ERROR"
            ? data.apiHealth.lastError ?? "RailKit API error"
            : null
        );
      }

      if (!res.ok || !data.displayPath || !data.station) {
        if (popup && !popup.closed) {
          popup.close();
        }
        throw new Error(data.error || "Failed to configure station display");
      }

      const launchedStation: QuickStationSummary = {
        stationCode: data.station.stationCode,
        stationName: data.station.stationName,
        division: data.station.division,
        zoneCode: data.station.zoneCode,
        displayPath: data.displayPath,
      };

      setSavedStations((prev) => {
        const filtered = prev.filter(
          (s) => s.stationCode !== launchedStation.stationCode
        );
        return [launchedStation, ...filtered];
      });
      setCachedPool((prev) => {
        const asSuggestion: QuickSuggestion = {
          code: launchedStation.stationCode,
          name: launchedStation.stationName,
          division: launchedStation.division,
          railway: launchedStation.zoneCode,
          configured: true,
          cached: true,
          displayPath: launchedStation.displayPath,
        };
        return [
          asSuggestion,
          ...prev.filter((s) => s.code !== launchedStation.stationCode),
        ];
      });
      setQuery(`${launchedStation.stationName} (${launchedStation.stationCode})`);
      setSuggestions([]);
      setDropdownOpen(false);
      setActiveIdx(-1);

      const kioskTarget = appendKioskParam(data.displayPath);
      let popupBlocked = false;
      if (popup && !popup.closed) {
        popup.location.replace(kioskTarget);
      } else {
        const fallbackWin = window.open(kioskTarget, "_blank");
        if (!fallbackWin) {
          popupBlocked = true;
        }
      }

      setLaunchedResult({
        stationCode: launchedStation.stationCode,
        stationName: launchedStation.stationName,
        displayPath: data.displayPath,
        popupBlocked,
      });
    } catch (err) {
      if (popup && !popup.closed) {
        popup.close();
      }
      setError(err instanceof Error ? err.message : "Failed to launch display");
    } finally {
      setLaunching(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      if (suggestions.length > 0) {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      if (suggestions.length > 0) {
        e.preventDefault();
        setActiveIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (launching) return;
      const chosen =
        activeIdx >= 0 && suggestions[activeIdx]
          ? suggestions[activeIdx]
          : suggestions[0] ?? null;
      void launchStation(chosen);
    }
  };

  const handleCopyUrl = async (displayPath: string) => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${displayPath}`
        : displayPath;
    const ok = await copyText(fullUrl);
    if (ok) {
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#081625] text-slate-100 flex flex-col">
      {/* Compact Header */}
      <header className="border-b border-white/10 bg-[#0A192F]/90 px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
            <TrainFront className="h-5 w-5 text-sky-300" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-wide text-white truncate">
              COACHGUIDE STATION LAUNCHER
            </h1>
            <p className="text-xs text-slate-400 truncate">
              Enter station name or code to open live coach guidance display
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {apiStatus && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border ${
                apiStatus === "CONNECTED"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/30"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiStatus === "CONNECTED" ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {apiStatus === "CONNECTED" ? "Live API Connected" : apiStatus}
            </span>
          )}
          <Link
            href="/login"
            className="text-xs font-medium text-slate-300 hover:text-white border border-white/15 hover:border-white/30 rounded-lg px-3 py-1.5 transition"
          >
            Admin Login
          </Link>
        </div>
      </header>

      {/* Main Centered Search Box */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-xl space-y-6">
          <div className="rounded-2xl bg-[#0F233D] border border-white/10 shadow-2xl p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <label
                htmlFor="station-quick-search"
                className="block text-sm font-semibold text-sky-300 uppercase tracking-wider"
              >
                Select Station
              </label>
              <p className="text-xs text-slate-400">
                Type a station name or code, select a suggestion or press{" "}
                <span className="font-semibold text-slate-200">Enter</span> to open the display in a new tab.
              </p>
            </div>

            <div ref={containerRef} className="relative">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    id="station-quick-search"
                    type="text"
                    value={query}
                    onFocus={() => {
                      setDropdownOpen(true);
                      if (!query.trim() && cachedPool.length > 0) {
                        setSuggestions(cachedPool);
                        setActiveIdx(0);
                      }
                    }}
                    onChange={(e) => handleQueryChange(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="e.g. Bilaspur or BSP"
                    autoComplete="off"
                    disabled={launching}
                    className="w-full rounded-xl bg-[#081625] border border-white/20 focus:border-sky-400 focus:outline-none pl-10 pr-10 py-3 text-base text-white placeholder:text-slate-500"
                  />
                  {searching && (
                    <Loader2 className="h-4 w-4 text-sky-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
                  )}
                </div>

                <button
                  type="button"
                  disabled={launching || !query.trim()}
                  onClick={() => {
                    const chosen =
                      activeIdx >= 0 && suggestions[activeIdx]
                        ? suggestions[activeIdx]
                        : suggestions[0] ?? null;
                    void launchStation(chosen);
                  }}
                  className="shrink-0 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold px-5 py-3 text-sm inline-flex items-center gap-2 transition cursor-pointer"
                >
                  {launching ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Opening...</span>
                    </>
                  ) : (
                    <>
                      <span>Open</span>
                      <ExternalLink className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>

              {/* Suggestions Dropdown / Empty Feedback */}
              {dropdownOpen &&
                (suggestions.length > 0 ? (
                  <div className="mt-2 rounded-xl bg-[#0A192F] border border-sky-400/25 shadow-xl overflow-hidden divide-y divide-white/10 max-h-72 overflow-y-auto">
                    {suggestions.map((item, idx) => {
                      const isHighlighted = idx === activeIdx;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => void launchStation(item)}
                          className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition cursor-pointer ${
                            isHighlighted ? "bg-sky-500/20" : "hover:bg-white/5"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30 shrink-0">
                                {item.code}
                              </span>
                              <span className="font-semibold text-sm text-white truncate">
                                {item.name}
                              </span>
                            </div>
                            {(item.divisionName || item.division || item.railway) && (
                              <p className="text-xs text-slate-400 mt-0.5 truncate">
                                {[item.divisionName || item.division, item.railway]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {item.configured ? (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                Saved
                              </span>
                            ) : item.cached ? (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30">
                                Cached
                              </span>
                            ) : null}
                            <ExternalLink className="h-4 w-4 text-slate-400" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  query.trim().length >= 2 &&
                  !searching && (
                    <div className="mt-2 rounded-xl bg-[#0A192F] border border-white/10 px-4 py-3 text-xs text-slate-400">
                      No matching station suggestions for &ldquo;{query.trim()}&rdquo;. You can enter a station code (e.g. BSP) and press Enter.
                    </div>
                  )
                ))}
            </div>

            {apiStatus === "ERROR" && apiError && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  RailKit API Warning: <strong>{apiError}</strong>. Station search still suggests built-in/cached stations, but live train schedules require an active RAILKIT_API_KEY in <code>station-deploy/.env</code>.
                </span>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-500/15 border border-red-400/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-300 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {launchedResult && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-emerald-200">
                    Ready: {launchedResult.stationName} ({launchedResult.stationCode})
                  </div>
                  <a
                    href={appendKioskParam(launchedResult.displayPath)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs px-3 py-1.5 transition"
                  >
                    <span>Open Display</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
                {launchedResult.popupBlocked && (
                  <p className="text-xs text-amber-300">
                    Browser blocked automatic popup tab — click &ldquo;Open Display&rdquo; above or copy the URL for platform TVs.
                  </p>
                )}
                <div className="flex items-center gap-2 bg-[#081625] border border-white/10 rounded-lg px-3 py-2">
                  <code className="text-xs text-sky-300 truncate flex-1">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}${launchedResult.displayPath}`
                      : launchedResult.displayPath}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(launchedResult.displayPath)}
                    className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                  >
                    {copiedPath ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy URL</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Saved Station Quick Links */}
          {savedStations.length > 0 && (
            <div className="rounded-2xl bg-[#0F233D]/70 border border-white/10 p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Configured Station Displays on This System
              </h2>
              <div className="grid gap-2">
                {savedStations.map((stn) => (
                  <a
                    key={stn.stationCode}
                    href={appendKioskParam(stn.displayPath)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-[#081625]/80 hover:bg-[#081625] border border-white/10 hover:border-sky-400/40 px-4 py-3 flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MapPin className="h-4 w-4 text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {stn.stationName} ({stn.stationCode})
                        </div>
                        {(stn.division || stn.zoneCode) && (
                          <div className="text-xs text-slate-400 truncate">
                            {[stn.division, stn.zoneCode].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 shrink-0">
                      <span>Launch Tab</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
