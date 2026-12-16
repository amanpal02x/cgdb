"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Power,
  RefreshCw,
  Ruler,
  Search,
  TrainFront,
  Trash2,
} from "lucide-react";
import { KpiStatCard } from "@/components/dashboard/kpi-stat-card";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { ZoneTimingSelect } from "@/components/ui/zone-timing-select";
import { useAuth } from "@/hooks/use-auth";
import { copyText } from "@/lib/clipboard";
import { getTrainArrivalStatusBadge, ROLE_HOME_PATH } from "@/lib/dashboard-adapter";
import { stationsService } from "@/services/api.service";
import type { DisplayBoardState, PlatformConfig, StationConfig } from "@/types/legacy-board";

const ZONE_PREVIEW_COLORS = [
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
  "#EF4444",
  "#84CC16",
  "#F97316",
  "#14B8A6",
  "#6366F1",
  "#EAB308",
];

function buildWindowsKioskBat(stationCode: string, fullDisplayUrl: string): string {
  const safeCode = stationCode.replace(/[^A-Z0-9_-]/gi, "").toUpperCase() || "STATION";
  const urlObj = (() => {
    try {
      return new URL(fullDisplayUrl);
    } catch {
      return null;
    }
  })();
  const healthUrl = urlObj ? `${urlObj.origin}/board-version` : fullDisplayUrl;
  const escapedDisplayUrl = fullDisplayUrl.replace(/'/g, "''");
  const escapedHealthUrl = healthUrl.replace(/'/g, "''");

  const psScript = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "powercfg /change standby-timeout-ac 0 | Out-Null",
    "powercfg /change monitor-timeout-ac 0 | Out-Null",
    `$healthUrl = '${escapedHealthUrl}'`,
    `$displayUrl = '${escapedDisplayUrl}'`,
    "while ($true) {",
    "  try {",
    "    $res = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 5",
    "    if ($res.StatusCode -ge 200 -and $res.StatusCode -lt 500) { break }",
    "  } catch {}",
    "  Start-Sleep -Seconds 3",
    "}",
    "$edgePaths = @(",
    '  "${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe",',
    '  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe"',
    ")",
    "$chromePaths = @(",
    '  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",',
    '  "${env:ProgramFiles(x86)}\\Google\\Chrome\\Application\\chrome.exe",',
    '  "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe"',
    ")",
    "$edge = $edgePaths | Where-Object { Test-Path $_ } | Select-Object -First 1",
    "if ($edge) {",
    '  Start-Process -FilePath $edge -ArgumentList "--kiosk `"$displayUrl`" --edge-kiosk-type=fullscreen --no-first-run --disable-session-crashed-bubble"',
    "} else {",
    "  $chrome = $chromePaths | Where-Object { Test-Path $_ } | Select-Object -First 1",
    "  if ($chrome) {",
    '    Start-Process -FilePath $chrome -ArgumentList "--kiosk `"$displayUrl`" --no-first-run --disable-session-crashed-bubble"',
    "  } else {",
    "    Start-Process $displayUrl",
    "  }",
    "}",
    "",
  ].join("\r\n");

  const psB64 = typeof window !== "undefined" ? window.btoa(psScript) : "";

  return [
    "@echo off",
    "setlocal",
    `set "STN=${safeCode}"`,
    'set "KIOSK_DIR=%LOCALAPPDATA%\\CoachGuideKiosk"',
    'set "STARTUP_DIR=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"',
    'set "PS_SCRIPT=%KIOSK_DIR%\\launch-%STN%.ps1"',
    'set "VBS_SCRIPT=%STARTUP_DIR%\\CoachGuide-%STN%.vbs"',
    'if not exist "%KIOSK_DIR%" mkdir "%KIOSK_DIR%"',
    "",
    "echo Setting up CoachGuide auto-start kiosk for %STN%...",
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllText('%PS_SCRIPT%', [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${psB64}')))"`,
    "",
    '> "%VBS_SCRIPT%" echo Set WshShell = CreateObject("WScript.Shell")',
    '>> "%VBS_SCRIPT%" echo WshShell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""%PS_SCRIPT%""", 0, False',
    "",
    "echo Installed startup launcher at: %VBS_SCRIPT%",
    'wscript "%VBS_SCRIPT%"',
    "echo Display launched! Close this window.",
    "timeout /t 4 >nul",
    "",
  ].join("\r\n");
}

export function StationDetailView() {
  const params = useParams<{ stationCode?: string }>();
  const { user } = useAuth();
  const stationCode = (params?.stationCode || "").trim().toUpperCase();

  const [station, setStation] = React.useState<StationConfig | null>(null);
  const [board, setBoard] = React.useState<DisplayBoardState | null>(null);
  const [inferredDirections, setInferredDirections] = React.useState<Record<string, "UP" | "DOWN">>({});
  const [loading, setLoading] = React.useState(true);
  const [togglingPower, setTogglingPower] = React.useState(false);
  const [savingZoneTiming, setSavingZoneTiming] = React.useState(false);
  const [reloadingScreens, setReloadingScreens] = React.useState(false);
  const [reloadSent, setReloadSent] = React.useState(false);
  const [savingTrainNo, setSavingTrainNo] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [trainFilter, setTrainFilter] = React.useState("");

  // Editable Platforms & Boarding Zones modal state
  const [showPlatformsModal, setShowPlatformsModal] = React.useState(false);
  const [draftPlatforms, setDraftPlatforms] = React.useState<PlatformConfig[]>([]);
  const [newPfNo, setNewPfNo] = React.useState("");
  const [newPfLengthM, setNewPfLengthM] = React.useState(550);
  const [newPfZones, setNewPfZones] = React.useState(6);
  const [savingPlatforms, setSavingPlatforms] = React.useState(false);
  const [platformModalError, setPlatformModalError] = React.useState<string | null>(null);

  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const hiddenCoachTrainSet = React.useMemo(
    () => new Set((station?.hiddenCoachTrains || []).map((t) => String(t).trim()).filter(Boolean)),
    [station?.hiddenCoachTrains]
  );

  const backHref =
    user?.role === "SUPER_ADMIN"
      ? "/stations"
      : user?.role === "DIVISIONAL_ADMIN"
        ? "/divisional/stations"
        : ROLE_HOME_PATH[user?.role || "STATION_ADMIN"];

  const backLabel =
    user?.role === "STATION_ADMIN" ? "Back to Dashboard" : "Back to Stations";

  const loadDetail = React.useCallback(async () => {
    if (!stationCode) return;
    setLoading(true);
    try {
      const data = await stationsService.getByCode(stationCode);
      setStation(data.station);
      setBoard(data.board);
      setInferredDirections(data.inferredDirections || {});
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to load ${stationCode}`);
    } finally {
      setLoading(false);
    }
  }, [stationCode]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleZoneTimingChange = async (minutes: number) => {
    if (!station) return;
    setSavingZoneTiming(true);
    setError(null);
    try {
      const res = await stationsService.updateConfig({
        stationCode: station.stationCode,
        coachGuidanceWindowMinutes: minutes,
      });
      setStation((prev) =>
        prev
          ? {
              ...prev,
              coachGuidanceWindowMinutes:
                res.config.coachGuidanceWindowMinutes ?? minutes,
            }
          : prev
      );
      await loadDetail();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update zone display timing"
      );
    } finally {
      setSavingZoneTiming(false);
    }
  };

  const handleTogglePower = async () => {
    if (!station) return;
    const nextEnabled = station.displayEnabled === false;
    setTogglingPower(true);
    setError(null);
    try {
      const res = await stationsService.setDisplayPower(station.stationCode, nextEnabled);
      setStation((prev) => (prev ? { ...prev, displayEnabled: res.displayEnabled } : prev));
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change display state");
    } finally {
      setTogglingPower(false);
    }
  };

  const openPlatformsModal = () => {
    if (!station) return;
    setDraftPlatforms(station.platforms.map((pf) => ({ ...pf, zones: [...pf.zones] })));
    setNewPfNo("");
    setNewPfLengthM(550);
    setNewPfZones(6);
    setPlatformModalError(null);
    setShowPlatformsModal(true);
  };

  const handleAddDraftPlatform = () => {
    const cleanNo = newPfNo.trim();
    if (!cleanNo) return;
    if (draftPlatforms.some((p) => p.platformNo.toLowerCase() === cleanNo.toLowerCase())) {
      setPlatformModalError(`Platform ${cleanNo} already exists.`);
      return;
    }
    setPlatformModalError(null);
    setDraftPlatforms((prev) => [
      ...prev,
      {
        platformNo: cleanNo,
        preset: "CUSTOM",
        lengthM: Math.max(50, Math.min(1500, Number(newPfLengthM) || 550)),
        zoneCount: Math.max(1, Math.min(12, Number(newPfZones) || 6)),
        upOffsetM: 20,
        downOffsetM: 20,
        zones: [],
      },
    ]);
    setNewPfNo("");
  };

  const handleDeleteDraftPlatform = (pfNo: string) => {
    if (draftPlatforms.length <= 1) return;
    setDraftPlatforms((prev) => prev.filter((p) => p.platformNo !== pfNo));
  };

  const handleSavePlatforms = async () => {
    if (!station) return;
    setSavingPlatforms(true);
    setPlatformModalError(null);
    try {
      const sanitized = draftPlatforms.map((pf) => ({
        ...pf,
        preset: "CUSTOM" as const,
        lengthM: Math.max(50, Math.min(1500, Math.round(Number(pf.lengthM) || 550))),
        zoneCount: Math.max(1, Math.min(12, Math.round(Number(pf.zoneCount) || 6))),
        zones: [],
      }));
      await stationsService.updateConfig({
        stationCode: station.stationCode,
        platforms: sanitized,
      });
      const fresh = await stationsService.getByCode(station.stationCode);
      setStation(fresh.station);
      setBoard(fresh.board);
      setInferredDirections(fresh.inferredDirections || {});
      setShowPlatformsModal(false);
    } catch (err) {
      setPlatformModalError(err instanceof Error ? err.message : "Failed to save platforms");
    } finally {
      setSavingPlatforms(false);
    }
  };

  const persistTrainConfigUpdate = async (
    trainNo: string,
    optimisticStation: StationConfig,
    patch: Partial<StationConfig>,
    errorMessage: string
  ) => {
    if (!station) return;
    const prevStation = station;
    setStation(optimisticStation);
    setSavingTrainNo(trainNo);
    setError(null);
    try {
      await stationsService.updateConfig({
        stationCode: station.stationCode,
        ...patch,
      });
      const fresh = await stationsService.getByCode(station.stationCode);
      setStation(fresh.station);
      setBoard(fresh.board);
      setInferredDirections(fresh.inferredDirections || {});
    } catch (err) {
      setStation(prevStation);
      setError(err instanceof Error ? err.message : errorMessage);
    } finally {
      setSavingTrainNo(null);
    }
  };

  const handleTrainDirectionChange = async (trainNo: string, dir: "UP" | "DOWN") => {
    if (!station) return;
    const nextDirections: Record<string, "UP" | "DOWN"> = {
      ...(station.trainDirections || {}),
      [trainNo]: dir,
    };
    await persistTrainConfigUpdate(
      trainNo,
      { ...station, trainDirections: nextDirections },
      { trainDirections: nextDirections },
      `Failed to update direction for ${trainNo}`
    );
  };

  const handleTrainPlatformChange = async (trainNo: string, pfVal: string) => {
    if (!station) return;
    const nextTrains = (station.stoppingTrains || []).map((st) =>
      st.trainNo === trainNo ? { ...st, defaultPlatform: pfVal } : st
    );
    await persistTrainConfigUpdate(
      trainNo,
      { ...station, stoppingTrains: nextTrains },
      { stoppingTrains: nextTrains },
      `Failed to update platform for ${trainNo}`
    );
  };

  const handleTrainCoachVisibilityChange = async (trainNo: string, showOnBoard: boolean) => {
    if (!station || !isSuperAdmin) return;
    const nextHidden = Array.from(
      showOnBoard
        ? Array.from(hiddenCoachTrainSet).filter((t) => t !== trainNo)
        : new Set([...hiddenCoachTrainSet, trainNo])
    );
    await persistTrainConfigUpdate(
      trainNo,
      { ...station, hiddenCoachTrains: nextHidden },
      { hiddenCoachTrains: nextHidden },
      `Failed to update coach display setting for ${trainNo}`
    );
  };

  const displayPath = station?.displayPath || `/display/${stationCode.toLowerCase()}`;
  const fullDisplayUrl =
    typeof window === "undefined"
      ? displayPath
      : `${window.location.origin}${displayPath}`;

  const handleCopy = async () => {
    await copyText(fullDisplayUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReloadScreens = async () => {
    if (!station || !isSuperAdmin) return;
    setReloadingScreens(true);
    setError(null);
    try {
      await stationsService.reloadScreens(station.stationCode);
      setReloadSent(true);
      setTimeout(() => setReloadSent(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reload command");
    } finally {
      setReloadingScreens(false);
    }
  };

  const handleDownloadAutoStart = () => {
    if (!station || !isSuperAdmin) return;
    const batContent = buildWindowsKioskBat(station.stationCode, fullDisplayUrl);
    const blob = new Blob([batContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coachguide-kiosk-${station.stationCode.toLowerCase()}.bat`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
        Loading station {stationCode}...
      </div>
    );
  }

  if (error && !station) {
    return (
      <div className="space-y-4">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="size-3.5" />
          <span>{backLabel}</span>
        </Link>
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  if (!station) return null;

  const isDisplayOn = station.displayEnabled !== false;
  const stoppingTrains = station.stoppingTrains || [];
  const liveArrivals2h = (board?.upcomingTrains || []).filter(
    (tr) => tr.etaMinutes !== null && tr.etaMinutes >= -15 && tr.etaMinutes <= 120
  );
  const filteredTrains = stoppingTrains.filter((tr) => {
    if (!trainFilter.trim()) return true;
    const q = trainFilter.trim().toLowerCase();
    return (
      tr.trainNo.toLowerCase().includes(q) ||
      tr.trainName.toLowerCase().includes(q) ||
      (tr.sourceName || tr.source).toLowerCase().includes(q) ||
      (tr.destinationName || tr.destination).toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Top Action & Station Identity Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={backHref}
              title={backLabel}
              aria-label={backLabel}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="size-4" />
            </Link>

            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg truncate">
                {station.stationName}
              </h1>
              <span className="rounded-md bg-[#0A192F] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FACC15]">
                {station.stationCode}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
            {isSuperAdmin && (
              <button
                type="button"
                disabled={reloadingScreens}
                onClick={() => void handleReloadScreens()}
                title="Force-reload all open display screens for this station"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
              >
                {reloadSent ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span>Reload Sent</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className={`size-3.5 ${reloadingScreens ? "animate-spin" : ""}`} />
                    <span>Reload Screens</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={togglingPower}
              onClick={() => void handleTogglePower()}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                isDisplayOn
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
              }`}
            >
              <Power className="size-3.5" />
              <span>{isDisplayOn ? "Screen ON" : "Screen OFF"}</span>
            </button>

            <a
              href={displayPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#13294B] px-3.5 text-xs font-semibold text-white shadow-2xs transition"
            >
              <ExternalLink className="size-3.5" />
              <span>Open Display</span>
            </a>
          </div>
        </div>

        {/* Display URL strip */}
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">Display URL</span>
            <code className="font-mono text-[11px] text-slate-800 truncate">{fullDisplayUrl}</code>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5">
              <span className="text-[11px] font-semibold text-slate-600">
                Zone Timing
              </span>
              <ZoneTimingSelect
                stationCode={station.stationCode}
                value={station.coachGuidanceWindowMinutes}
                disabled={savingZoneTiming}
                onChange={(mins) => void handleZoneTimingChange(mins)}
              />
            </div>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={handleDownloadAutoStart}
                title="Download Windows auto-start kiosk script for boot/blackout recovery"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0 transition"
              >
                <Download className="size-3" />
                <span>Auto-Start (.bat)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0 transition"
            >
              {copied ? (
                <>
                  <Check className="size-3 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  <span>Copy URL</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Station Summary Cards (Platforms opens editable modal; Boarding Zones removed) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiStatCard
          title="Platforms"
          value={station.platforms.length}
          icon={Ruler}
          tone="blue"
          onClick={openPlatformsModal}
          actionHint="Edit Platforms & Zones"
        />
        <KpiStatCard
          title="Stopping Trains"
          value={stoppingTrains.length}
          icon={TrainFront}
          tone="emerald"
        />
        <KpiStatCard
          title="Live Arrivals (Next 2h)"
          value={liveArrivals2h.length}
          icon={Clock}
          tone="amber"
        />
      </div>

      {/* Live Upcoming Trains within 2 hours (hidden when no arrivals) */}
      {isDisplayOn && liveArrivals2h.length > 0 && (
        <SectionCard
          title="Live Arrivals Now"
          icon={Clock}
          iconClassName="text-amber-600"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Train</th>
                  <th className="px-4 py-2.5 text-center">Scheduled</th>
                  <th className="px-4 py-2.5 text-center">Expected</th>
                  <th className="px-4 py-2.5 text-center">Platform</th>
                  <th className="px-4 py-2.5 text-center">Direction</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveArrivals2h.map((tr) => {
                  const statusBadge = getTrainArrivalStatusBadge(tr);
                  return (
                    <tr key={tr.trainNo} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-[#0A192F]">{tr.trainNo}</span>{" "}
                        <span className="font-medium text-slate-800">{tr.trainName}</span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {tr.scheduledArrival}
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {tr.expectedArrival}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {tr.cancelled || !tr.platform || tr.platform === "-"
                            ? "-"
                            : `PF ${/^\d$/.test(tr.platform) ? tr.platform.padStart(2, "0") : tr.platform}`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            tr.direction === "UP"
                              ? "bg-emerald-100 text-emerald-800"
                              : tr.direction === "DOWN"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {tr.direction}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* Master Stopping Trains List */}
      <SectionCard
        title="Stopping Trains Timetable"
        icon={TrainFront}
        headerAction={
          <div className="relative w-full sm:w-56">
            <Search className="size-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trainFilter}
              onChange={(e) => setTrainFilter(e.target.value)}
              placeholder="Filter train no. or name..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 py-1 text-xs text-slate-900 outline-none focus:border-[#0A192F] focus:bg-white"
            />
          </div>
        }
      >
        {filteredTrains.length === 0 ? (
          <EmptyState
            icon={TrainFront}
            title="No stopping trains found"
            description="Adjust your search filter or sync timetable from Station Management."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="pl-3 pr-2 py-2 whitespace-nowrap">Train No.</th>
                  <th className="px-2 py-2 whitespace-nowrap">Train Name</th>
                  <th className="px-2 py-2 text-center whitespace-nowrap">Route</th>
                  <th className="px-2 py-2 text-center whitespace-nowrap">Arr / Dep</th>
                  <th className="px-2 py-2 text-center whitespace-nowrap">Days</th>
                  <th className="px-2 py-2 text-center whitespace-nowrap">Direction</th>
                  <th className="px-2 py-2 text-center whitespace-nowrap">Platform</th>
                  {isSuperAdmin && (
                    <th
                      title="Show or hide this train's coach guidance on the display board"
                      className="pl-2 pr-3 py-2 text-center whitespace-nowrap"
                    >
                      Coach Board
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTrains.map((tr) => {
                  const explicitDir = station.trainDirections?.[tr.trainNo];
                  const autoDir = inferredDirections[tr.trainNo];
                  const dir = explicitDir || autoDir;
                  const isAutoDir = !explicitDir && Boolean(autoDir);
                  const isCoachHidden = hiddenCoachTrainSet.has(tr.trainNo);
                  const isRowSaving = savingTrainNo === tr.trainNo;
                  const extraRailKitPf =
                    tr.defaultPlatform &&
                    !station.platforms.some((pf) => pf.platformNo === tr.defaultPlatform)
                      ? tr.defaultPlatform
                      : null;
                  return (
                    <tr key={tr.trainNo} className="hover:bg-slate-50/70">
                      <td className="pl-3 pr-2 py-2 font-mono font-bold text-[#0A192F] whitespace-nowrap">
                        {tr.trainNo}
                      </td>
                      <td
                        title={tr.trainName}
                        className="px-2 py-2 font-medium text-slate-900 max-w-[165px] xl:max-w-[230px] truncate"
                      >
                        {tr.trainName}
                      </td>
                      <td className="px-2 py-2 text-center text-slate-600 whitespace-nowrap">
                        {tr.source || "—"} → {tr.destination || "—"}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {tr.arrival || "--:--"} / {tr.departure || "--:--"}
                      </td>
                      <td className="px-2 py-2 text-center text-slate-600 whitespace-nowrap">
                        {tr.runningDays || "Daily"}
                      </td>
                      <td className="px-2 py-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center">
                          <div
                            title={
                              isAutoDir
                                ? `Auto-detected from train movement${tr.destination ? ` (moving toward ${tr.destination})` : ""}; click UP or DOWN to lock override`
                                : dir
                                  ? `Moving toward ${tr.destination || (dir === "UP" ? station.upTowardsLabel : station.downTowardsLabel)} (${dir})`
                                  : "Direction unverified from RailKit — select UP or DOWN manually"
                            }
                            className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5"
                          >
                            {(["UP", "DOWN"] as const).map((optionDir) => {
                              const selected = dir === optionDir;
                              return (
                                <button
                                  key={optionDir}
                                  type="button"
                                  disabled={isRowSaving}
                                  onClick={() => void handleTrainDirectionChange(tr.trainNo, optionDir)}
                                  className={`rounded px-2 py-0.5 text-[10.5px] font-bold transition cursor-pointer disabled:opacity-50 ${
                                    selected
                                      ? isAutoDir
                                        ? optionDir === "UP"
                                          ? "bg-emerald-100 text-emerald-800 shadow-2xs"
                                          : "bg-sky-100 text-sky-800 shadow-2xs"
                                        : optionDir === "UP"
                                          ? "bg-emerald-600 text-white shadow-2xs"
                                          : "bg-sky-600 text-white shadow-2xs"
                                      : "text-slate-500 hover:text-slate-900"
                                  }`}
                                >
                                  {optionDir}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center whitespace-nowrap">
                        <select
                          aria-label={`Default platform for ${tr.trainNo}`}
                          disabled={isRowSaving}
                          value={tr.defaultPlatform || ""}
                          onChange={(e) => void handleTrainPlatformChange(tr.trainNo, e.target.value)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15 cursor-pointer disabled:opacity-50"
                        >
                          <option value="">Auto (Live)</option>
                          {station.platforms.map((pf) => (
                            <option key={pf.platformNo} value={pf.platformNo}>
                              PF {pf.platformNo}
                            </option>
                          ))}
                          {extraRailKitPf && (
                            <option value={extraRailKitPf}>PF {extraRailKitPf} (RailKit)</option>
                          )}
                        </select>
                      </td>
                      {isSuperAdmin && (
                        <td className="pl-2 pr-3 py-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isRowSaving}
                            title={
                              isCoachHidden
                                ? `Coach guidance hidden on display board for ${tr.trainNo}; click to show`
                                : `Coach guidance visible on display board for ${tr.trainNo}; click to hide`
                            }
                            onClick={() => void handleTrainCoachVisibilityChange(tr.trainNo, isCoachHidden)}
                            className={`inline-flex min-w-11 items-center justify-center rounded-full border px-2 py-0.5 text-[10.5px] font-bold transition cursor-pointer disabled:opacity-50 ${
                              isCoachHidden
                                ? "border-slate-300 bg-slate-100 text-slate-500 hover:bg-slate-200"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {isCoachHidden ? "OFF" : "ON"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Editable Platforms & Boarding Zones Modal (matching Setup) */}
      <FormModal
        open={showPlatformsModal}
        onClose={() => setShowPlatformsModal(false)}
        title={`Platforms & Boarding Zones · ${station.stationCode}`}
        subtitle="Configure platform lengths, boarding zones, or add and remove platforms."
        maxWidthClass="max-w-4xl"
      >
        <div className="p-5 space-y-4">
          {platformModalError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{platformModalError}</span>
            </div>
          )}

          {/* Add Platform Row */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-12 items-end">
              <div className="col-span-2 sm:col-span-4 flex items-center gap-2 self-center">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Ruler className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">
                    Add New Platform
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Auto-splits into Zone-1..N
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Platform #
                </label>
                <input
                  type="text"
                  value={newPfNo}
                  onChange={(e) => setNewPfNo(e.target.value)}
                  placeholder="e.g. 3"
                  className="h-8.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 outline-none focus:border-[#0A192F]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Length (m)
                </label>
                <input
                  type="number"
                  min={50}
                  max={1500}
                  step={10}
                  value={newPfLengthM}
                  onChange={(e) => setNewPfLengthM(Number(e.target.value))}
                  className="h-8.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 outline-none focus:border-[#0A192F]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Zones
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newPfZones}
                  onChange={(e) => setNewPfZones(Number(e.target.value))}
                  className="h-8.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 outline-none focus:border-[#0A192F]"
                />
              </div>

              <div className="col-span-2 sm:col-span-2">
                <button
                  type="button"
                  disabled={!newPfNo.trim()}
                  onClick={handleAddDraftPlatform}
                  className="h-8.5 w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-40 px-3 text-xs font-semibold text-white cursor-pointer transition"
                >
                  <Plus className="size-3.5" />
                  <span>Add PF</span>
                </button>
              </div>
            </div>
          </div>

          {/* Editable Platform Cards Grid */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 max-h-[54vh] overflow-y-auto pr-0.5">
            {draftPlatforms.map((pf, idx) => {
              const cnt = Math.max(1, Math.min(12, Math.round(pf.zoneCount || 1)));
              const len = Math.max(50, Math.min(1500, Math.round(pf.lengthM || 550)));
              const perZone = Math.round(len / cnt);
              return (
                <div
                  key={pf.platformNo}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#0A192F] px-2.5 py-0.5 font-mono text-xs font-bold text-[#FACC15]">
                        PF {pf.platformNo}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                        ~{perZone}m / zone
                      </span>
                    </div>
                    {draftPlatforms.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDraftPlatform(pf.platformNo)}
                        title={`Remove PF ${pf.platformNo}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer transition"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Distance (m)
                      </label>
                      <input
                        type="number"
                        min={50}
                        max={1500}
                        step={10}
                        value={pf.lengthM}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setDraftPlatforms((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, preset: "CUSTOM", lengthM: val } : item
                            )
                          );
                        }}
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono font-medium text-slate-900 outline-none focus:border-[#0A192F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Number of Zones
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={pf.zoneCount}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setDraftPlatforms((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, preset: "CUSTOM", zoneCount: val } : item
                            )
                          );
                        }}
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono font-medium text-slate-900 outline-none focus:border-[#0A192F]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {Array.from({ length: cnt }, (_, zIdx) => {
                      const step = len / cnt;
                      const startM = Math.round(zIdx * step);
                      const endM = zIdx === cnt - 1 ? len : Math.round((zIdx + 1) * step);
                      const color =
                        pf.zones[zIdx]?.color || ZONE_PREVIEW_COLORS[zIdx % ZONE_PREVIEW_COLORS.length];
                      return (
                        <div
                          key={zIdx}
                          className="rounded-lg border px-2 py-1.5 text-center"
                          style={{
                            borderColor: `${color}55`,
                            backgroundColor: `${color}12`,
                          }}
                        >
                          <div className="text-[11px] font-bold text-slate-800 leading-tight">
                            Z{zIdx + 1}
                          </div>
                          <div className="text-[10px] font-mono text-slate-600 tabular-nums whitespace-nowrap mt-0.5">
                            {startM}–{endM}m
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setShowPlatformsModal(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingPlatforms}
              onClick={() => void handleSavePlatforms()}
              className="rounded-lg bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {savingPlatforms ? "Saving..." : "Save Platforms"}
            </button>
          </div>
        </div>
      </FormModal>
    </div>
  );
}
