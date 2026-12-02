"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  ExternalLink,
  FlaskConical,
  MapPin,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Search,
  Sliders,
  Trash2,
  TrainFront,
} from "lucide-react";
import { apiUrl } from "@/lib/legacy-api";
import type { DisplayBoardState, StationConfig } from "@/types/legacy-board";

type TabKey = "TRAINS" | "PLATFORMS";

function getIstPlusMinutes(addMin: number): string {
  const d = new Date(Date.now() + 5.5 * 60 * 60 * 1000 + addMin * 60 * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

export function StationSetup() {
  const [tab, setTab] = useState<TabKey>("TRAINS");
  const [stations, setStations] = useState<StationConfig[]>([]);
  const [config, setConfig] = useState<StationConfig | null>(null);
  const [board, setBoard] = useState<DisplayBoardState | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendUnavailable, setBackendUnavailable] = useState(false);

  const [showAddStation, setShowAddStation] = useState(false);
  const [stationQuery, setStationQuery] = useState("");
  const [selectedStation, setSelectedStation] = useState<{
    code: string;
    name: string;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<
    { code: string; name: string }[]
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [newStnPfCount, setNewStnPfCount] = useState(2);
  const [newStnLengthM, setNewStnLengthM] = useState(550);
  const [newStnZoneCount, setNewStnZoneCount] = useState(6);
  const [addingStation, setAddingStation] = useState(false);
  const [stationError, setStationError] = useState<string | null>(null);

  const [syncingTrains, setSyncingTrains] = useState(false);
  const [trainSearch, setTrainSearch] = useState("");

  const [newPfNo, setNewPfNo] = useState("");
  const [newPfLengthM, setNewPfLengthM] = useState(550);
  const [newPfZones, setNewPfZones] = useState(6);

  const [showDevTest, setShowDevTest] = useState(false);
  const [testClockInput, setTestClockInput] = useState("");
  const [testTrainNo, setTestTrainNo] = useState("12390");
  const [testTrainName, setTestTrainName] = useState("TEST EXPRESS");
  const [testTrainPf, setTestTrainPf] = useState("1");
  const [testTrainDir, setTestTrainDir] = useState<"UP" | "DOWN">("UP");
  const [testTrainEta, setTestTrainEta] = useState("");
  const [testTrainDelay, setTestTrainDelay] = useState(0);
  const [testTrainCoaches, setTestTrainCoaches] = useState(
    "ENG, GS1, S1, S2, S3, S4, S5, S6, B1, B2, B3, A1, A2, H1, GS2, EOG"
  );

  const flash = (msg: string) => {
    setSaveMsg(msg);
    setTimeout(() => setSaveMsg(null), 2400);
  };

  const applyLoadedPayload = useCallback(
    (
      stnOk: boolean,
      stnData: { stations?: StationConfig[]; activeStationCode?: string } | null,
      brdOk: boolean,
      brdData: DisplayBoardState | null
    ) => {
      setBackendUnavailable(false);
      if (stnOk && stnData) {
        const list = stnData.stations || [];
        setStations(list);
        const active =
          list.find((s) => s.stationCode === stnData.activeStationCode) ||
          list[0] ||
          null;
        setConfig(active);
        if (active) {
          setTestClockInput(active.devTestClockHHMM || "");
          if (active.devTestTrain) {
            setTestTrainNo(active.devTestTrain.trainNo);
            setTestTrainName(active.devTestTrain.trainName);
            setTestTrainPf(active.devTestTrain.platform);
            setTestTrainDir(active.devTestTrain.direction);
            setTestTrainEta(active.devTestTrain.expectedArrival);
            setTestTrainDelay(active.devTestTrain.delayMinutes);
            setTestTrainCoaches((active.devTestTrain.coaches || []).join(", "));
          } else {
            setTestTrainEta((prev) => prev || getIstPlusMinutes(5));
          }
        }
      }
      if (brdOk && brdData) {
        setBoard(brdData);
      }
    },
    []
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [stnRes, brdRes] = await Promise.all([
        fetch(apiUrl("/api/stations")),
        fetch(apiUrl("/api/board")),
      ]);
      const stnData = stnRes.ok ? await stnRes.json() : null;
      const brdData = brdRes.ok ? await brdRes.json() : null;
      applyLoadedPayload(stnRes.ok, stnData, brdRes.ok, brdData);
    } catch {
      setBackendUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, [applyLoadedPayload]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [stnRes, brdRes] = await Promise.all([
          fetch(apiUrl("/api/stations")),
          fetch(apiUrl("/api/board")),
        ]);
        const stnData = stnRes.ok ? await stnRes.json() : null;
        const brdData = brdRes.ok ? await brdRes.json() : null;
        if (active) {
          applyLoadedPayload(stnRes.ok, stnData, brdRes.ok, brdData);
        }
      } catch {
        if (active) setBackendUnavailable(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [applyLoadedPayload]);

  const stationCode = config?.stationCode;
  const stationName = config?.stationName;

  useEffect(() => {
    if (stationCode && stationName) {
      document.title = `CoachGuide Setup — ${stationName} (${stationCode})`;
    } else {
      document.title = "CoachGuide — Station Setup";
    }
  }, [stationCode, stationName]);

  const trimmedStationQuery = stationQuery.trim();
  const shouldSearchStations =
    showAddStation &&
    trimmedStationQuery.length >= 1 &&
    !(
      selectedStation &&
      trimmedStationQuery === `${selectedStation.name} (${selectedStation.code})`
    );

  useEffect(() => {
    if (!shouldSearchStations) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/stations/search?q=${encodeURIComponent(trimmedStationQuery)}`)
        );
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data.suggestions || []);
          setShowSuggestions(true);
        }
      } catch {
        // Ignore transient search error
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [shouldSearchStations, trimmedStationQuery]);

  const visibleSuggestions = shouldSearchStations ? suggestions : [];

  const saveConfig = async (next: StationConfig, msg = "Saved") => {
    setConfig(next);
    try {
      const res = await fetch(apiUrl("/api/config"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (res.ok) {
        await loadAll();
        flash(msg);
      } else {
        const err = await res.json().catch(() => ({}));
        flash(err.error || `Save failed (${res.status})`);
      }
    } catch {
      flash("Backend connection error");
    }
  };

  const switchStation = async (code: string) => {
    try {
      const res = await fetch(
        apiUrl(`/api/stations/${encodeURIComponent(code)}/activate`),
        { method: "POST" }
      );
      if (res.ok) {
        await loadAll();
        flash(`Active: ${code}`);
      } else {
        flash(`Failed to activate ${code} (${res.status})`);
      }
    } catch {
      flash("Backend connection error");
    }
  };

  const handleCreateStation = async () => {
    const raw = stationQuery.trim();
    if (!raw && !selectedStation) {
      setStationError("Enter a station name or code");
      return;
    }
    const safeLen = Math.max(50, Math.min(1500, Number(newStnLengthM) || 550));
    const safeZones = Math.max(1, Math.min(12, Number(newStnZoneCount) || 6));

    setAddingStation(true);
    setStationError(null);
    try {
      const platforms = Array.from(
        { length: Math.max(1, Math.min(12, newStnPfCount)) },
        (_, i) => ({
          platformNo: String(i + 1),
          preset: "CUSTOM" as const,
          lengthM: safeLen,
          zoneCount: safeZones,
          upOffsetM: 20,
          downOffsetM: 20,
          zones: [],
        })
      );

      const res = await fetch(apiUrl("/api/stations"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stationCode: selectedStation?.code,
          stationName: selectedStation?.name,
          query: raw,
          platforms,
          setActive: true,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStationError(data.error || "Could not add station");
        return;
      }

      const addedCode =
        data.station?.stationCode || selectedStation?.code || raw.toUpperCase();
      setShowAddStation(false);
      setStationQuery("");
      setSelectedStation(null);
      setSuggestions([]);
      await loadAll();
      setTab("TRAINS");
      flash(
        data.fetchedTrainsCount > 0
          ? `Added ${addedCode} · ${data.fetchedTrainsCount} trains`
          : `Added ${addedCode}`
      );
    } catch {
      setStationError("Backend connection error");
    } finally {
      setAddingStation(false);
    }
  };

  const handleSyncTrains = async () => {
    if (!config) return;
    setSyncingTrains(true);
    try {
      const res = await fetch(
        apiUrl(
          `/api/stations/${encodeURIComponent(config.stationCode)}/sync-trains`
        ),
        { method: "POST" }
      );
      const data = await res.json().catch(() => ({}));
      await loadAll();
      flash(
        res.ok && data.ok
          ? `Loaded ${data.fetchedTrainsCount} trains`
          : data.error || data.apiHealth?.lastError || "Sync failed"
      );
    } catch {
      flash("Backend connection error");
    } finally {
      setSyncingTrains(false);
    }
  };

  const handleDeleteStation = async (code: string) => {
    try {
      const res = await fetch(
        apiUrl(`/api/stations/${encodeURIComponent(code)}`),
        { method: "DELETE" }
      );
      if (res.ok) {
        await loadAll();
        flash(`Removed ${code}`);
      } else {
        flash(`Remove failed (${res.status})`);
      }
    } catch {
      flash("Backend connection error");
    }
  };

  const handleAddPlatform = async () => {
    if (!newPfNo.trim()) return;
    try {
      const res = await fetch(apiUrl("/api/config/platform"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platformNo: newPfNo.trim(),
          lengthM: Math.max(50, Math.min(1500, Number(newPfLengthM) || 550)),
          zoneCount: Math.max(1, Math.min(12, Number(newPfZones) || 6)),
        }),
      });
      if (res.ok) {
        setNewPfNo("");
        await loadAll();
        flash("Platform added");
      } else {
        flash(`Add platform failed (${res.status})`);
      }
    } catch {
      flash("Backend connection error");
    }
  };

  const handleDeletePlatform = async (pfNo: string) => {
    try {
      const res = await fetch(
        apiUrl(`/api/config/platform/${encodeURIComponent(pfNo)}`),
        { method: "DELETE" }
      );
      if (res.ok) {
        await loadAll();
        flash(`Removed PF ${pfNo}`);
      } else {
        flash(`Remove PF failed (${res.status})`);
      }
    } catch {
      flash("Backend connection error");
    }
  };

  if (loading) {
    return (
      <div className="h-screen bg-[#081625] text-slate-200 flex items-center justify-center text-sm">
        Loading setup...
      </div>
    );
  }

  if (backendUnavailable || !config) {
    return (
      <div className="h-screen bg-[#081625] text-slate-200 flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-[#152D52] text-[#FACC15] flex items-center justify-center">
          <TrainFront className="h-6 w-6" />
        </div>
        <div className="space-y-1 max-w-md">
          <h1 className="text-lg font-bold text-white">
            Station Setup Console (Backend Standby)
          </h1>
          <p className="text-xs text-slate-400">
            No station configuration data is loaded yet. Connect{" "}
            <code className="font-mono text-slate-300">
              NEXT_PUBLIC_API_BASE_URL
            </code>{" "}
            or start the backend service to manage live station configurations.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FACC15] text-slate-950 font-bold text-xs cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry Connection
          </button>
          <Link
            href="/dashboard"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0d2038] text-slate-200 font-semibold text-xs hover:bg-[#143052]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const combinedMap = new Map<
    string,
    {
      trainNo: string;
      trainName: string;
      route: string;
      time: string;
      runningDays: string;
      defaultPlatform: string;
      direction: "UP" | "DOWN" | "UNKNOWN";
    }
  >();

  for (const st of config.stoppingTrains || []) {
    combinedMap.set(st.trainNo, {
      trainNo: st.trainNo,
      trainName: st.trainName,
      route:
        st.source && st.destination ? `${st.source} → ${st.destination}` : "",
      time: st.arrival || st.departure || "--:--",
      runningDays: st.runningDays || "",
      defaultPlatform: st.defaultPlatform || "",
      direction: config.trainDirections[st.trainNo] || "UNKNOWN",
    });
  }

  for (const lt of board?.upcomingTrains || []) {
    const prev = combinedMap.get(lt.trainNo);
    combinedMap.set(lt.trainNo, {
      trainNo: lt.trainNo,
      trainName: prev?.trainName || lt.trainName,
      route:
        prev?.route || (lt.source && lt.dest ? `${lt.source} → ${lt.dest}` : ""),
      time: prev?.time || lt.scheduledArrival || lt.expectedArrival,
      runningDays: prev?.runningDays || "",
      defaultPlatform: prev?.defaultPlatform || lt.platform || "",
      direction: config.trainDirections[lt.trainNo] || lt.direction || "UNKNOWN",
    });
  }

  const allTrainsUnfiltered = Array.from(combinedMap.values());
  const verifiedCount = allTrainsUnfiltered.filter(
    (t) => t.direction !== "UNKNOWN"
  ).length;
  const allTrains = allTrainsUnfiltered.filter((t) => {
    if (!trainSearch.trim()) return true;
    const q = trainSearch.trim().toLowerCase();
    return (
      t.trainNo.toLowerCase().includes(q) ||
      t.trainName.toLowerCase().includes(q)
    );
  });

  const addPreviewStep = Math.round(
    Math.max(50, newStnLengthM || 550) /
      Math.max(1, Math.min(12, newStnZoneCount || 6))
  );

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#06111e] text-slate-100 flex">
      {/* LEFT SIDEBAR: STATIONS + ADD STATION */}
      <aside className="w-56 sm:w-60 shrink-0 bg-[#081625] border-r border-slate-800 flex flex-col">
        <div className="px-3 py-2.5 border-b border-slate-800 flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#FACC15] text-slate-950 flex items-center justify-center shrink-0">
            <TrainFront className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white leading-tight truncate">
              CoachGuide
            </div>
            <div className="text-[11px] text-slate-400 leading-tight">
              Station Setup
            </div>
          </div>
        </div>

        <div className="p-2 border-b border-slate-800 space-y-1.5">
          <button
            onClick={() => setShowAddStation((v) => !v)}
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#FACC15] hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer transition"
          >
            <Plus className="h-4 w-4" />
            Add Station
          </button>
          <Link
            href="/dashboard"
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-[11px] font-semibold transition"
          >
            <ArrowLeft className="h-3 w-3" />
            Admin Console
          </Link>
        </div>

        <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
          <MapPin className="h-3 w-3 text-[#FACC15]" /> Stations (
          {stations.length})
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1">
          {stations.map((s) => {
            const isActive = s.stationCode === config.stationCode;
            return (
              <div
                key={s.stationCode}
                className={`flex items-center rounded-lg border text-xs transition ${
                  isActive
                    ? "bg-[#173352] border-[#FACC15]/80 text-white font-bold"
                    : "bg-[#0b1b2e]/60 border-slate-800 text-slate-300 hover:border-slate-600"
                }`}
              >
                <button
                  onClick={() => void switchStation(s.stationCode)}
                  className="flex-1 min-w-0 px-2.5 py-2 text-left cursor-pointer"
                >
                  <div className="truncate">{s.stationName}</div>
                  <div className="font-mono text-[11px] text-[#FACC15]">
                    /display/{s.stationCode.toLowerCase()}
                  </div>
                </button>
                <Link
                  href={`/display/${s.stationCode.toLowerCase()}`}
                  title={`Open /display/${s.stationCode.toLowerCase()}`}
                  className="p-1.5 text-slate-400 hover:text-[#FACC15]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                {stations.length > 1 && (
                  <button
                    onClick={() => void handleDeleteStation(s.stationCode)}
                    title={`Remove ${s.stationCode}`}
                    className="p-1.5 pr-2 text-slate-500 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="shrink-0 bg-[#0a192b] border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-base font-extrabold text-white">
              {config.stationName}{" "}
              <span className="text-[#FACC15] font-mono">
                ({config.stationCode})
              </span>
            </h1>

            <div className="flex items-center bg-[#06111e] p-0.5 rounded-lg border border-slate-800">
              {[
                {
                  id: "TRAINS" as const,
                  label: "Stopping Trains",
                  icon: TrainFront,
                },
                {
                  id: "PLATFORMS" as const,
                  label: "Platforms & Zones",
                  icon: Sliders,
                },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#19354F] text-[#FACC15]"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {saveMsg && (
              <span className="text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 rounded-full">
                {saveMsg}
              </span>
            )}
            <button
              onClick={() => {
                if (!testTrainEta) setTestTrainEta(getIstPlusMinutes(5));
                setShowDevTest((v) => !v);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
                config.devTestClockHHMM || config.devTestTrain
                  ? "bg-amber-500/20 border-amber-400 text-amber-300"
                  : "bg-[#081625] border-slate-700 text-slate-300 hover:text-white"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {config.devTestClockHHMM || config.devTestTrain
                ? "Dev Test Active"
                : "Dev Test"}
            </button>
            <Link
              href={`/display/${config.stationCode.toLowerCase()}`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FACC15] hover:bg-amber-300 text-slate-950 font-bold text-xs transition"
            >
              <Monitor className="h-3.5 w-3.5" />
              Open /display/{config.stationCode.toLowerCase()}
            </Link>
          </div>
        </header>

        {/* DEV TEST BAR */}
        {showDevTest && (
          <div className="shrink-0 bg-[#132236] border-b border-amber-400/50 px-3 py-2.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <FlaskConical className="h-3.5 w-3.5" />
                Dev Test Mode (Only for local testing — clear before live use)
              </div>
              {(config.devTestClockHHMM || config.devTestTrain) && (
                <button
                  onClick={() =>
                    void saveConfig(
                      { ...config, devTestClockHHMM: null, devTestTrain: null },
                      "Reset to Live IST"
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-red-500/20 border border-red-400/50 text-red-200 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" /> Reset All to Live
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
              <div className="lg:col-span-4 bg-[#081625] border border-slate-800 rounded-lg p-2 flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[110px]">
                  <label className="text-[11px] text-[#BBD5EF] flex items-center gap-1 mb-0.5">
                    <Clock className="h-3 w-3 text-[#FACC15]" /> Test Clock
                    (IST)
                  </label>
                  <input
                    type="time"
                    value={testClockInput}
                    onChange={(e) => setTestClockInput(e.target.value)}
                    className="w-full bg-[#0d1f35] border border-slate-700 rounded px-2 py-1 text-xs font-mono text-white"
                  />
                </div>
                <button
                  onClick={() =>
                    void saveConfig(
                      { ...config, devTestClockHHMM: testClockInput || null },
                      testClockInput
                        ? `Test time: ${testClockInput}`
                        : "Live clock restored"
                    )
                  }
                  className="px-2.5 py-1 rounded bg-[#FACC15] hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Apply Time
                </button>
                {config.devTestClockHHMM && (
                  <button
                    onClick={() => {
                      setTestClockInput("");
                      void saveConfig(
                        { ...config, devTestClockHHMM: null },
                        "Live clock restored"
                      );
                    }}
                    className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-xs cursor-pointer"
                  >
                    Live
                  </button>
                )}
              </div>

              <div className="lg:col-span-8 bg-[#081625] border border-slate-800 rounded-lg p-2 space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5 items-end">
                  <div>
                    <label className="text-[10px] text-[#BBD5EF] block mb-0.5">
                      Train No.
                    </label>
                    <input
                      type="text"
                      value={testTrainNo}
                      onChange={(e) => setTestTrainNo(e.target.value.trim())}
                      className="w-full bg-[#0d1f35] border border-slate-700 rounded px-2 py-1 text-xs font-mono text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] text-[#BBD5EF] block mb-0.5">
                      Train Name
                    </label>
                    <input
                      type="text"
                      value={testTrainName}
                      onChange={(e) => setTestTrainName(e.target.value)}
                      className="w-full bg-[#0d1f35] border border-slate-700 rounded px-2 py-1 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#BBD5EF] block mb-0.5">
                      PF / Dir
                    </label>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={testTrainPf}
                        onChange={(e) => setTestTrainPf(e.target.value)}
                        className="w-10 bg-[#0d1f35] border border-slate-700 rounded px-1.5 py-1 text-xs font-mono text-white text-center"
                      />
                      <select
                        value={testTrainDir}
                        onChange={(e) =>
                          setTestTrainDir(e.target.value as "UP" | "DOWN")
                        }
                        className="flex-1 bg-[#0d1f35] border border-slate-700 rounded px-1 py-1 text-xs text-white"
                      >
                        <option value="UP">UP</option>
                        <option value="DOWN">DOWN</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-[#BBD5EF] block mb-0.5">
                      Arrival (HH:MM)
                    </label>
                    <input
                      type="time"
                      value={testTrainEta}
                      onChange={(e) => setTestTrainEta(e.target.value)}
                      className="w-full bg-[#0d1f35] border border-slate-700 rounded px-1.5 py-1 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#BBD5EF] block mb-0.5">
                      Delay (m)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={testTrainDelay}
                      onChange={(e) =>
                        setTestTrainDelay(Number(e.target.value))
                      }
                      className="w-full bg-[#0d1f35] border border-slate-700 rounded px-2 py-1 text-xs font-mono text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={testTrainCoaches}
                    onChange={(e) => setTestTrainCoaches(e.target.value)}
                    placeholder="Coaches (blank = use RailKit): ENG, GS1, S1, S2..."
                    className="flex-1 min-w-[200px] bg-[#0d1f35] border border-slate-700 rounded px-2 py-1 text-[11px] font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTestTrainCoaches(
                        "ENG, GS1, S1, S2, S3, S4, S5, S6, B1, B2, B3, A1, A2, H1, GS2, EOG"
                      )
                    }
                    className="px-2 py-1 rounded bg-[#19354F] hover:bg-[#224567] text-[11px] text-[#BBD5EF] cursor-pointer"
                  >
                    16-Coach Exp
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTestTrainCoaches(
                        "GEN1, GEN2, GEN3, GEN4, GEN5, GEN6, GEN7, GEN8"
                      )
                    }
                    className="px-2 py-1 rounded bg-[#19354F] hover:bg-[#224567] text-[11px] text-[#BBD5EF] cursor-pointer"
                  >
                    8-Coach MEMU
                  </button>
                  {(["UPCOMING", "ARRIVED", "DEPARTED"] as const).map(
                    (statusMode) => {
                      const meta =
                        statusMode === "ARRIVED"
                          ? {
                              label: "Train Arrived",
                              cls: "bg-emerald-500 hover:bg-emerald-400 text-slate-950",
                              msg: `${testTrainNo} Arrived at PF ${testTrainPf || "1"}`,
                            }
                          : statusMode === "DEPARTED"
                            ? {
                                label: "Train Departed",
                                cls: "bg-amber-600 hover:bg-amber-500 text-white",
                                msg: `${testTrainNo} Departed`,
                              }
                            : {
                                label: "Enter Train Now",
                                cls: "bg-[#FACC15] hover:bg-amber-300 text-slate-950",
                                msg: `Approaching ${testTrainNo}`,
                              };
                      return (
                        <button
                          key={statusMode}
                          type="button"
                          onClick={() => {
                            const defaultOffset =
                              statusMode === "UPCOMING" ? 5 : 0;
                            const eta =
                              testTrainEta || getIstPlusMinutes(defaultOffset);
                            setTestTrainEta(eta);
                            const coaches = testTrainCoaches
                              .split(",")
                              .map((s) => s.trim().toUpperCase())
                              .filter(Boolean);
                            void saveConfig(
                              {
                                ...config,
                                devTestTrain: {
                                  trainNo: testTrainNo || "12390",
                                  trainName: testTrainName || "TEST EXPRESS",
                                  platform: testTrainPf || "1",
                                  direction: testTrainDir,
                                  expectedArrival: eta,
                                  delayMinutes: Number(testTrainDelay) || 0,
                                  coaches:
                                    coaches.length > 0 ? coaches : undefined,
                                  statusOverride: statusMode,
                                },
                              },
                              meta.msg
                            );
                          }}
                          className={`px-2.5 py-1 rounded font-bold text-xs cursor-pointer ${meta.cls}`}
                        >
                          {meta.label}
                        </button>
                      );
                    }
                  )}
                  {config.devTestTrain && (
                    <button
                      type="button"
                      onClick={() =>
                        void saveConfig(
                          { ...config, devTestTrain: null },
                          "Cleared test train"
                        )
                      }
                      className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-xs cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* INLINE ADD STATION DRAWER */}
        {showAddStation && (
          <div className="shrink-0 bg-[#0d2038] border-b border-[#FACC15]/50 px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">
                Add New Station{" "}
                <span className="font-normal text-slate-400 ml-1">
                  · Auto-split: Zone-1 to Zone-
                  {Math.max(1, Math.min(12, newStnZoneCount || 6))} (~
                  {addPreviewStep}m each)
                </span>
              </span>
              <button
                onClick={() => setShowAddStation(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-5 relative">
                <label className="text-[11px] text-[#BBD5EF] block mb-0.5">
                  Station Name or Code
                </label>
                <input
                  type="text"
                  value={stationQuery}
                  onChange={(e) => {
                    setStationQuery(e.target.value);
                    setSelectedStation(null);
                    setShowSuggestions(true);
                  }}
                  onFocus={() => {
                    if (visibleSuggestions.length > 0) setShowSuggestions(true);
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      visibleSuggestions.length > 0 &&
                      showSuggestions &&
                      !selectedStation
                    ) {
                      e.preventDefault();
                      const first = visibleSuggestions[0];
                      setSelectedStation(first);
                      setStationQuery(`${first.name} (${first.code})`);
                      setShowSuggestions(false);
                    }
                  }}
                  placeholder="e.g. Akaltara or AKT"
                  className="w-full bg-[#06111e] border border-slate-700 focus:border-[#FACC15] focus:outline-none rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
                {showSuggestions && visibleSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[#081625] border border-slate-600 rounded-lg shadow-2xl max-h-52 overflow-y-auto divide-y divide-slate-800">
                    {visibleSuggestions.map((s) => (
                      <button
                        key={s.code}
                        type="button"
                        onClick={() => {
                          setSelectedStation(s);
                          setStationQuery(`${s.name} (${s.code})`);
                          setShowSuggestions(false);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#19354F] flex items-center justify-between text-xs cursor-pointer"
                      >
                        <span className="text-white font-medium">{s.name}</span>
                        <span className="font-mono font-bold text-[#FACC15]">
                          {s.code}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] text-[#BBD5EF] block mb-0.5">
                  Platforms
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newStnPfCount}
                  onChange={(e) => setNewStnPfCount(Number(e.target.value))}
                  className="w-full bg-[#06111e] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] text-[#BBD5EF] block mb-0.5">
                  Distance (m)
                </label>
                <input
                  type="number"
                  min={50}
                  max={1500}
                  step={10}
                  value={newStnLengthM}
                  onChange={(e) => setNewStnLengthM(Number(e.target.value))}
                  className="w-full bg-[#06111e] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>

              <div className="sm:col-span-1">
                <label className="text-[11px] text-[#BBD5EF] block mb-0.5">
                  Zones
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newStnZoneCount}
                  onChange={(e) => setNewStnZoneCount(Number(e.target.value))}
                  className="w-full bg-[#06111e] border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-white"
                />
              </div>

              <button
                onClick={() => void handleCreateStation()}
                disabled={
                  addingStation || (!stationQuery.trim() && !selectedStation)
                }
                className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-[#FACC15] hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {addingStation ? "Fetching..." : "Add & Fetch"}
              </button>
            </div>

            {stationError && (
              <p className="text-xs text-red-300 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" /> {stationError}
              </p>
            )}
          </div>
        )}

        {/* TAB 1: STOPPING TRAINS */}
        {tab === "TRAINS" && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="shrink-0 bg-[#081625] border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-white">
                  Stopping Trains
                </span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#152d47] text-[#BBD5EF]">
                  {allTrainsUnfiltered.length} Total · {verifiedCount} Verified
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={trainSearch}
                    onChange={(e) => setTrainSearch(e.target.value)}
                    placeholder="Filter train..."
                    className="pl-7 pr-2.5 py-1 bg-[#06111e] border border-slate-700 focus:border-[#FACC15] focus:outline-none rounded-lg text-xs text-white"
                  />
                </div>
                <button
                  onClick={() => void handleSyncTrains()}
                  disabled={syncingTrains}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#19354F] hover:bg-[#224567] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 text-[#FACC15] ${syncingTrains ? "animate-spin" : ""}`}
                  />
                  {syncingTrains ? "Syncing..." : "Sync"}
                </button>
              </div>
            </div>

            {allTrains.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-sm text-[#BBD5EF] gap-1">
                <p>No stopping trains cached for {config.stationCode} yet.</p>
                <p className="text-xs text-slate-400">
                  Click Sync above to fetch timetable.
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-full text-xs sm:text-sm text-left border-collapse">
                  <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-[#081625] border-b border-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-3">Train</th>
                      <th className="py-2 px-2">Route</th>
                      <th className="py-2 px-2">Time</th>
                      <th className="py-2 px-2">Runs On</th>
                      <th className="py-2 px-2">Direction</th>
                      <th className="py-2 px-3">Platform</th>
                      <th className="py-2 px-3 text-right">Dev Test</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {allTrains.map((tr) => (
                      <tr
                        key={tr.trainNo}
                        className="hover:bg-[#0d2038] transition-colors"
                      >
                        <td className="py-1.5 px-3">
                          <span className="font-mono font-bold text-[#FACC15] mr-2">
                            {tr.trainNo}
                          </span>
                          <span className="text-white font-medium">
                            {tr.trainName}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-xs text-slate-400">
                          {tr.route || "—"}
                        </td>
                        <td className="py-1.5 px-2 font-mono text-xs text-slate-200">
                          {tr.time}
                        </td>
                        <td className="py-1.5 px-2">
                          {tr.runningDays ? (
                            <span
                              className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                                tr.runningDays === "Daily"
                                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                  : "bg-amber-400/15 text-amber-300 border-amber-400/30"
                              }`}
                            >
                              {tr.runningDays}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="inline-flex rounded-md bg-[#06111e] p-0.5 border border-slate-700/70">
                            {(["UP", "DOWN"] as const).map((dir) => {
                              const selected = tr.direction === dir;
                              return (
                                <button
                                  key={dir}
                                  onClick={() =>
                                    void saveConfig({
                                      ...config,
                                      trainDirections: {
                                        ...config.trainDirections,
                                        [tr.trainNo]: dir,
                                      },
                                    })
                                  }
                                  className={`px-2.5 py-0.5 rounded text-[11px] font-bold cursor-pointer transition ${
                                    selected
                                      ? dir === "UP"
                                        ? "bg-emerald-500/25 text-emerald-300"
                                        : "bg-sky-500/25 text-sky-300"
                                      : "text-slate-400 hover:text-white"
                                  }`}
                                >
                                  {dir}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-1.5 px-3">
                          <select
                            value={tr.defaultPlatform}
                            onChange={(e) => {
                              const pfVal = e.target.value;
                              const exists = config.stoppingTrains.some(
                                (st) => st.trainNo === tr.trainNo
                              );
                              const updatedList = exists
                                ? config.stoppingTrains.map((st) =>
                                    st.trainNo === tr.trainNo
                                      ? { ...st, defaultPlatform: pfVal }
                                      : st
                                  )
                                : [
                                    ...config.stoppingTrains,
                                    {
                                      trainNo: tr.trainNo,
                                      trainName: tr.trainName,
                                      source: "",
                                      sourceName: "",
                                      destination: "",
                                      destinationName: "",
                                      defaultPlatform: pfVal,
                                    },
                                  ];
                              void saveConfig({
                                ...config,
                                stoppingTrains: updatedList,
                              });
                            }}
                            className="bg-[#06111e] border border-slate-700 rounded px-2 py-0.5 text-xs text-white"
                          >
                            <option value="">Auto (Live)</option>
                            {config.platforms.map((pf) => (
                              <option key={pf.platformNo} value={pf.platformNo}>
                                PF {pf.platformNo}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <button
                            onClick={() => {
                              const baseMin = config.devTestClockHHMM
                                ? (() => {
                                    const [h, m] = config.devTestClockHHMM
                                      .split(":")
                                      .map(Number);
                                    const total = (h * 60 + m + 5) % 1440;
                                    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
                                  })()
                                : getIstPlusMinutes(5);
                              const dir =
                                tr.direction === "DOWN" ? "DOWN" : "UP";
                              const pf = tr.defaultPlatform || "1";
                              setTestTrainNo(tr.trainNo);
                              setTestTrainName(tr.trainName);
                              setTestTrainPf(pf);
                              setTestTrainDir(dir);
                              setTestTrainEta(baseMin);
                              setTestTrainDelay(0);
                              setTestTrainCoaches("");
                              setShowDevTest(true);
                              void saveConfig(
                                {
                                  ...config,
                                  devTestTrain: {
                                    trainNo: tr.trainNo,
                                    trainName: tr.trainName,
                                    platform: pf,
                                    direction: dir,
                                    expectedArrival: baseMin,
                                    delayMinutes: 0,
                                  },
                                },
                                `Testing ${tr.trainNo} arriving in 5m`
                              );
                            }}
                            className="px-2 py-0.5 rounded bg-amber-400/15 hover:bg-amber-400/30 border border-amber-400/40 text-amber-300 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            Test 5m
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PLATFORMS, DISTANCE & ZONES */}
        {tab === "PLATFORMS" && (
          <div className="flex-1 min-h-0 flex flex-col overflow-auto">
            <div className="shrink-0 bg-[#081625] border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Ruler className="h-3.5 w-3.5 text-[#FACC15]" />
                Platform Distance &amp; Zone-1..N Split
              </span>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPfNo}
                  onChange={(e) => setNewPfNo(e.target.value)}
                  placeholder="PF #"
                  className="w-14 bg-[#06111e] border border-slate-700 rounded-md px-2 py-1 text-xs font-mono text-white"
                />
                <input
                  type="number"
                  min={50}
                  max={1500}
                  step={10}
                  value={newPfLengthM}
                  onChange={(e) => setNewPfLengthM(Number(e.target.value))}
                  title="Distance (m)"
                  className="w-20 bg-[#06111e] border border-slate-700 rounded-md px-2 py-1 text-xs font-mono text-white"
                />
                <span className="text-[11px] text-slate-400">m /</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newPfZones}
                  onChange={(e) => setNewPfZones(Number(e.target.value))}
                  title="Zones"
                  className="w-14 bg-[#06111e] border border-slate-700 rounded-md px-2 py-1 text-xs font-mono text-white"
                />
                <span className="text-[11px] text-slate-400">zones</span>
                <button
                  onClick={() => void handleAddPlatform()}
                  disabled={!newPfNo.trim()}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FACC15] hover:bg-amber-300 disabled:opacity-40 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add PF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 p-2.5">
              {config.platforms.map((pf, idx) => {
                const cnt = Math.max(
                  1,
                  Math.min(12, Math.round(pf.zoneCount || 1))
                );
                const len = Math.max(
                  50,
                  Math.min(1500, Math.round(pf.lengthM || 550))
                );
                const perZone = Math.round(len / cnt);
                return (
                  <div
                    key={pf.platformNo}
                    className="bg-[#0a192b] border border-slate-800 rounded-xl p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#19354F] text-[#FACC15] font-mono font-bold text-xs">
                          PF {pf.platformNo}
                        </span>
                        <span className="text-xs text-slate-400">
                          ~{perZone}m per zone
                        </span>
                      </div>
                      {config.platforms.length > 1 && (
                        <button
                          onClick={() =>
                            void handleDeletePlatform(pf.platformNo)
                          }
                          className="text-slate-500 hover:text-red-400 cursor-pointer"
                          title="Remove platform"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-[#BBD5EF] block mb-0.5">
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
                            const updated = [...config.platforms];
                            updated[idx] = {
                              ...pf,
                              preset: "CUSTOM",
                              lengthM: val,
                            };
                            setConfig({ ...config, platforms: updated });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter")
                              (e.target as HTMLInputElement).blur();
                          }}
                          onBlur={(e) => {
                            const val = Math.max(
                              50,
                              Math.min(1500, Number(e.target.value) || 550)
                            );
                            const updated = [...config.platforms];
                            updated[idx] = {
                              ...pf,
                              preset: "CUSTOM",
                              lengthM: val,
                            };
                            void saveConfig(
                              { ...config, platforms: updated },
                              `PF ${pf.platformNo} updated`
                            );
                          }}
                          className="w-full bg-[#06111e] border border-slate-700 focus:border-[#FACC15] focus:outline-none rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] text-[#BBD5EF] block mb-0.5">
                          Number of Zones
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={pf.zoneCount}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            const updated = [...config.platforms];
                            updated[idx] = {
                              ...pf,
                              preset: "CUSTOM",
                              zoneCount: val,
                            };
                            setConfig({ ...config, platforms: updated });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter")
                              (e.target as HTMLInputElement).blur();
                          }}
                          onBlur={(e) => {
                            const val = Math.max(
                              1,
                              Math.min(12, Number(e.target.value) || 6)
                            );
                            const updated = [...config.platforms];
                            updated[idx] = {
                              ...pf,
                              preset: "CUSTOM",
                              zoneCount: val,
                            };
                            void saveConfig(
                              { ...config, platforms: updated },
                              `PF ${pf.platformNo} updated`
                            );
                          }}
                          className="w-full bg-[#06111e] border border-slate-700 focus:border-[#FACC15] focus:outline-none rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                    </div>

                    <div
                      className="grid gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${cnt}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: cnt }, (_, zIdx) => {
                        const step = len / cnt;
                        const startM = Math.round(zIdx * step);
                        const endM =
                          zIdx === cnt - 1
                            ? len
                            : Math.round((zIdx + 1) * step);
                        const color = pf.zones[zIdx]?.color || "#3B82F6";
                        return (
                          <div
                            key={zIdx}
                            className="rounded-md py-1 px-1 text-center border"
                            style={{
                              borderColor: `${color}66`,
                              backgroundColor: `${color}1c`,
                            }}
                          >
                            <div className="text-[10px] font-bold text-white">
                              Zone-{zIdx + 1}
                            </div>
                            <div className="text-[9px] font-mono text-slate-300">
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
          </div>
        )}
      </div>
    </div>
  );
}
