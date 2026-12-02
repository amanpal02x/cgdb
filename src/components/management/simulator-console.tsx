"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Clock,
  ExternalLink,
  FlaskConical,
  Play,
  RotateCcw,
  TrainFront,
} from "lucide-react";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { getTrainArrivalStatusBadge } from "@/lib/dashboard-adapter";
import { stationsService } from "@/services/api.service";
import type { DisplayBoardState, StationConfig } from "@/types/legacy-board";

function getIstPlusMinutes(addMin: number): string {
  const d = new Date(Date.now() + 5.5 * 60 * 60 * 1000 + addMin * 60 * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

const EXPRESS_16_COACHES =
  "ENG, GS1, S1, S2, S3, S4, S5, S6, B1, B2, B3, A1, A2, H1, GS2, EOG";
const MEMU_8_COACHES = "DMC1, GEN1, GEN2, MC1, GEN3, GEN4, GEN5, DMC2";

export function SimulatorConsole() {
  const [stations, setStations] = React.useState<StationConfig[]>([]);
  const [selectedCode, setSelectedCode] = React.useState("");
  const [station, setStation] = React.useState<StationConfig | null>(null);
  const [board, setBoard] = React.useState<DisplayBoardState | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [trainNo, setTrainNo] = React.useState("12390");
  const [trainName, setTrainName] = React.useState("TEST EXPRESS");
  const [destCode, setDestCode] = React.useState("");
  const [platform, setPlatform] = React.useState("1");
  const [direction, setDirection] = React.useState<"UP" | "DOWN" | "AUTO">("AUTO");
  const [expectedArrival, setExpectedArrival] = React.useState(() => getIstPlusMinutes(5));
  const [delayMinutes, setDelayMinutes] = React.useState(0);
  const [statusOverride, setStatusOverride] = React.useState<
    "UPCOMING" | "ARRIVED" | "DEPARTED"
  >("UPCOMING");
  const [coachesInput, setCoachesInput] = React.useState(EXPRESS_16_COACHES);
  const [testClockInput, setTestClockInput] = React.useState("");

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const syncFormFromStation = React.useCallback((stn: StationConfig) => {
    setStation(stn);
    setTestClockInput(stn.devTestClockHHMM || "");
    if (stn.devTestTrain) {
      setTrainNo(stn.devTestTrain.trainNo);
      setTrainName(stn.devTestTrain.trainName);
      setDestCode(stn.devTestTrain.dest || "");
      setPlatform(stn.devTestTrain.platform || stn.platforms[0]?.platformNo || "1");
      setDirection(stn.devTestTrain.direction || "AUTO");
      setExpectedArrival(stn.devTestTrain.expectedArrival || getIstPlusMinutes(5));
      setDelayMinutes(stn.devTestTrain.delayMinutes ?? 0);
      setStatusOverride(stn.devTestTrain.statusOverride || "UPCOMING");
      setCoachesInput((stn.devTestTrain.coaches || []).join(", "));
    } else {
      setDestCode("");
      setDirection("AUTO");
      setPlatform(stn.platforms[0]?.platformNo || "1");
      setExpectedArrival((prev) => prev || getIstPlusMinutes(5));
    }
  }, []);

  const loadStationDetail = React.useCallback(
    async (code: string) => {
      if (!code) return;
      try {
        const res = await stationsService.getByCode(code);
        syncFormFromStation(res.station);
        setBoard(res.board);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : `Failed to load ${code}`);
      }
    },
    [syncFormFromStation]
  );

  React.useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      try {
        const res = await stationsService.list();
        if (!active) return;
        const list = res.stations || [];
        setStations(list);
        const initialStation =
          list.find((s) => s.stationCode === res.activeStationCode) || list[0] || null;
        const initialCode = initialStation?.stationCode || "";
        setSelectedCode(initialCode);
        if (initialStation) {
          syncFormFromStation(initialStation);
          setLoading(false);
          void loadStationDetail(initialStation.stationCode);
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load stations");
          setLoading(false);
        }
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadStationDetail, syncFormFromStation]);

  const handleStationChange = async (code: string) => {
    setSelectedCode(code);
    await loadStationDetail(code);
  };

  const applyDummyTrain = async (
    overrideStatus?: "UPCOMING" | "ARRIVED" | "DEPARTED"
  ) => {
    if (!station) return;
    const cleanNo = trainNo.trim();
    if (!cleanNo) {
      setError("Train number is required");
      return;
    }

    const nextStatus = overrideStatus ?? statusOverride;
    setStatusOverride(nextStatus);
    const eta = expectedArrival.trim() || getIstPlusMinutes(nextStatus === "UPCOMING" ? 5 : 0);
    setExpectedArrival(eta);

    const parsedCoaches = coachesInput
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    setSaving(true);
    setError(null);
    try {
      await stationsService.updateConfig({
        stationCode: station.stationCode,
        devTestTrain: {
          trainNo: cleanNo,
          trainName: trainName.trim() || `TEST TRAIN ${cleanNo}`,
          ...(destCode.trim() ? { dest: destCode.trim().toUpperCase() } : {}),
          platform: platform || station.platforms[0]?.platformNo || "1",
          direction,
          expectedArrival: eta,
          delayMinutes: Math.max(0, Math.round(Number(delayMinutes) || 0)),
          coaches: parsedCoaches.length > 0 ? parsedCoaches : undefined,
          statusOverride: nextStatus,
        },
      });
      await loadStationDetail(station.stationCode);
      flash(`Dummy train ${cleanNo} injected (${nextStatus}) on ${station.stationCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply test train");
    } finally {
      setSaving(false);
    }
  };

  const handleApplyClock = async () => {
    if (!station) return;
    setSaving(true);
    setError(null);
    try {
      await stationsService.updateConfig({
        stationCode: station.stationCode,
        devTestClockHHMM: testClockInput.trim() || null,
      });
      await loadStationDetail(station.stationCode);
      flash(
        testClockInput.trim()
          ? `Test clock set to ${testClockInput.trim()} IST`
          : "Live IST clock restored"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update test clock");
    } finally {
      setSaving(false);
    }
  };

  const handleClearAll = async () => {
    if (!station) return;
    setSaving(true);
    setError(null);
    try {
      await stationsService.updateConfig({
        stationCode: station.stationCode,
        devTestTrain: null,
        devTestClockHHMM: null,
      });
      setTestClockInput("");
      await loadStationDetail(station.stationCode);
      flash(`Simulation cleared on ${station.stationCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear simulation");
    } finally {
      setSaving(false);
    }
  };

  const handlePickExistingTrain = (no: string) => {
    const found = station?.stoppingTrains.find((t) => t.trainNo === no);
    if (!found) return;
    setTrainNo(found.trainNo);
    setTrainName(found.trainName);
    setDestCode(found.destination || "");
    if (found.defaultPlatform) setPlatform(found.defaultPlatform);
    setDirection("AUTO");
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
        Loading simulator...
      </div>
    );
  }

  if (!station || stations.length === 0) {
    return (
      <SectionCard title="Display Simulator" icon={FlaskConical}>
        <EmptyState
          icon={TrainFront}
          title="No stations configured"
          description="Add a station in Station Management first before testing dummy trains."
          action={
            <Link
              href="/stations"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13294B]"
            >
              Go to Station Management
            </Link>
          }
        />
      </SectionCard>
    );
  }

  const hasActiveSim = Boolean(station.devTestTrain || station.devTestClockHHMM);
  const displayPath = station.displayPath || `/display/${station.stationCode.toLowerCase()}`;
  const previewTrains = board?.upcomingTrains || [];

  return (
    <div className="space-y-4">
      {/* Station Target & Actions Strip */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <FlaskConical className="size-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-slate-900">Display Simulator</h1>
                {hasActiveSim && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    Test Active
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Inject a dummy train onto any station&apos;s live LED display for testing.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Target station"
              value={selectedCode}
              onChange={(e) => void handleStationChange(e.target.value)}
              className="h-8.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-[#0A192F]"
            >
              {stations.map((s) => (
                <option key={s.stationCode} value={s.stationCode}>
                  {s.stationName} ({s.stationCode})
                </option>
              ))}
            </select>

            {hasActiveSim && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleClearAll()}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="size-3.5" />
                <span>Clear Simulation</span>
              </button>
            )}

            <Link
              href={displayPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#13294B] px-3.5 text-xs font-semibold text-white transition"
            >
              <ExternalLink className="size-3.5" />
              <span>Open Display</span>
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          <Check className="size-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Dummy Train & Test Clock Controls */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <SectionCard
            title="Inject Dummy Train"
            icon={TrainFront}
            headerAction={
              station.stoppingTrains.length > 0 ? (
                <select
                  aria-label="Prefill from timetable"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handlePickExistingTrain(e.target.value);
                    e.target.value = "";
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-[#0A192F]"
                >
                  <option value="">Prefill from timetable...</option>
                  {station.stoppingTrains.map((t) => (
                    <option key={t.trainNo} value={t.trainNo}>
                      {t.trainNo} · {t.trainName}
                    </option>
                  ))}
                </select>
              ) : undefined
            }
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void applyDummyTrain();
              }}
              className="p-4 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Train No.
                  </label>
                  <input
                    type="text"
                    required
                    value={trainNo}
                    onChange={(e) => setTrainNo(e.target.value.trim())}
                    placeholder="12390"
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#0A192F]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Train Name
                  </label>
                  <input
                    type="text"
                    required
                    value={trainName}
                    onChange={(e) => setTrainName(e.target.value)}
                    placeholder="TEST EXPRESS"
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 outline-none focus:border-[#0A192F]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Destination
                  </label>
                  <input
                    type="text"
                    value={destCode}
                    onChange={(e) => setDestCode(e.target.value.toUpperCase())}
                    placeholder="Code (e.g. BSP)"
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs font-mono uppercase text-slate-900 outline-none focus:border-[#0A192F]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Platform
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono font-semibold text-slate-900 outline-none focus:border-[#0A192F]"
                  >
                    {station.platforms.map((pf) => (
                      <option key={pf.platformNo} value={pf.platformNo}>
                        PF {pf.platformNo}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Direction
                  </label>
                  <div className="grid h-9 grid-cols-3 rounded-lg border border-slate-300 bg-slate-100 p-0.5">
                    {(["AUTO", "UP", "DOWN"] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDirection(d)}
                        className={`rounded-md text-[10px] font-bold cursor-pointer transition ${
                          direction === d
                            ? d === "UP"
                              ? "bg-emerald-600 text-white"
                              : d === "DOWN"
                                ? "bg-sky-600 text-white"
                                : "bg-[#0A192F] text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {d === "AUTO" ? "Auto" : d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Expected Arrival (IST)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="time"
                      value={expectedArrival}
                      onChange={(e) => setExpectedArrival(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs font-mono text-slate-900 outline-none focus:border-[#0A192F]"
                    />
                    <button
                      type="button"
                      onClick={() => setExpectedArrival(getIstPlusMinutes(5))}
                      className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      +5m
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Delay (Minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={delayMinutes}
                    onChange={(e) => setDelayMinutes(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900 outline-none focus:border-[#0A192F]"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Status Mode
                  </label>
                  <div className="grid h-9 grid-cols-3 rounded-lg border border-slate-300 bg-slate-100 p-0.5">
                    {(["UPCOMING", "ARRIVED", "DEPARTED"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusOverride(st)}
                        className={`rounded-md text-[11px] font-semibold cursor-pointer transition ${
                          statusOverride === st
                            ? "bg-[#0A192F] text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {st === "UPCOMING" ? "Upcoming" : st === "ARRIVED" ? "Arrived" : "Departed"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Coach Composition (Comma-separated)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCoachesInput(EXPRESS_16_COACHES)}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      16-Coach Express
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoachesInput(MEMU_8_COACHES)}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      8-Coach MEMU
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoachesInput("")}
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-50 cursor-pointer"
                    >
                      Auto History
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={coachesInput}
                  onChange={(e) => setCoachesInput(e.target.value)}
                  placeholder="ENG, GS1, S1, S2, B1, A1... (leave blank to use RailKit history)"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900 outline-none focus:border-[#0A192F]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void applyDummyTrain("UPCOMING")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  <Play className="size-3.5 text-amber-600" />
                  <span>Simulate Upcoming</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void applyDummyTrain("ARRIVED")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                >
                  <Check className="size-3.5" />
                  <span>Simulate Arrived</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#13294B] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  <FlaskConical className="size-3.5 text-[#FACC15]" />
                  <span>{saving ? "Applying..." : "Apply Test Train"}</span>
                </button>
              </div>
            </form>
          </SectionCard>
        </div>

        {/* Simulated IST Clock Override */}
        <div className="lg:col-span-4">
          <SectionCard title="Test Clock Override" icon={Clock}>
            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-500">
                Override the station display&apos;s IST clock to preview upcoming train windows.
              </p>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Simulated Time (IST)
                </label>
                <input
                  type="time"
                  value={testClockInput}
                  onChange={(e) => setTestClockInput(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900 outline-none focus:border-[#0A192F]"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleApplyClock()}
                  className="flex-1 rounded-lg bg-[#0A192F] hover:bg-[#13294B] px-3 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  Apply Clock
                </button>
                {station.devTestClockHHMM && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setTestClockInput("");
                      void stationsService
                        .updateConfig({
                          stationCode: station.stationCode,
                          devTestClockHHMM: null,
                        })
                        .then(() => loadStationDetail(station.stationCode))
                        .then(() => flash("Live IST clock restored"));
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Live
                  </button>
                )}
              </div>
              {station.devTestTrain && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-1">
                  <div className="font-semibold text-amber-900">Active Dummy Train</div>
                  <div className="font-mono text-amber-800">
                    {station.devTestTrain.trainNo} · {station.devTestTrain.trainName}
                  </div>
                  <div className="text-[11px] text-amber-700">
                    PF {station.devTestTrain.platform} · {station.devTestTrain.direction} ·{" "}
                    {station.devTestTrain.expectedArrival} (
                    {station.devTestTrain.statusOverride || "UPCOMING"})
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Current Display Board Output Preview */}
      <SectionCard title="Live Board Output" icon={TrainFront}>
        {previewTrains.length === 0 ? (
          <EmptyState
            icon={TrainFront}
            title="No trains on board right now"
            description="Inject a dummy train above to preview how it appears on the LED display."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Train</th>
                  <th className="px-4 py-2.5 text-center">Expected</th>
                  <th className="px-4 py-2.5 text-center">PF</th>
                  <th className="px-4 py-2.5 text-center">Direction</th>
                  <th className="px-4 py-2.5 text-center">Coaches</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewTrains.map((tr) => {
                  const statusBadge = getTrainArrivalStatusBadge(tr);
                  const isTest = tr.statusNote === "Dev Test Override";
                  return (
                    <tr
                      key={`${tr.trainNo}-${tr.platform}`}
                      className={isTest ? "bg-amber-50/50" : "hover:bg-slate-50/70"}
                    >
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-[#0A192F]">{tr.trainNo}</span>{" "}
                        <span className="font-medium text-slate-800">{tr.trainName}</span>
                        {isTest && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Test
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-800">
                        {tr.expectedArrival}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          PF {tr.platform.padStart(2, "0")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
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
                      <td className="px-4 py-3 text-center font-mono text-[11px] text-slate-600">
                        {tr.mappedCoaches.length > 0 ? `${tr.mappedCoaches.length} mapped` : "—"}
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
        )}
      </SectionCard>
    </div>
  );
}
