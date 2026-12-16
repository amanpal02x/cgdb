"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { FormModal } from "@/components/ui/form-modal";
import { ZoneTimingSelect } from "@/components/ui/zone-timing-select";
import { useAuth } from "@/hooks/use-auth";
import { copyText } from "@/lib/clipboard";
import { DEFAULT_ZONE_TIMING_MINUTES } from "@/lib/dashboard-adapter";
import { divisionsService, stationsService } from "@/services/api.service";
import type { DivisionRecord } from "@/types/coachguide";
import type { StationConfig } from "@/types/legacy-board";

function buildDefaultPlatformLabels(count: number): string[] {
  const safe = Math.max(1, Math.min(24, count || 1));
  return Array.from({ length: safe }, (_, i) => String(i + 1));
}

export function StationsManager() {
  const { user } = useAuth();
  const [stations, setStations] = React.useState<StationConfig[]>([]);
  const [divisions, setDivisions] = React.useState<DivisionRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [pageError, setPageError] = React.useState<string | null>(null);
  const [copiedCode, setCopiedCode] = React.useState<string | null>(null);
  const [togglingGuidanceCode, setTogglingGuidanceCode] = React.useState<string | null>(null);
  const [savingTimingCode, setSavingTimingCode] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const successTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showAddModal, setShowAddModal] = React.useState(false);
  const [editingStation, setEditingStation] = React.useState<StationConfig | null>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<
    {
      code: string;
      name: string;
      division?: string;
      divisionName?: string;
      matchesDivision?: boolean;
    }[]
  >([]);
  const [selected, setSelected] = React.useState<{ code: string; name: string } | null>(null);
  const [stationNameInput, setStationNameInput] = React.useState("");
  const [divisionId, setDivisionId] = React.useState("");
  const [platformCount, setPlatformCount] = React.useState(2);
  const [platformNamesInput, setPlatformNamesInput] = React.useState("1, 2");
  const [rawPlatformHint, setRawPlatformHint] = React.useState<string | null>(null);
  const [fetchingMeta, setFetchingMeta] = React.useState(false);
  const [lengthM, setLengthM] = React.useState(550);
  const [zoneCount, setZoneCount] = React.useState(6);
  const [leftEndLabel, setLeftEndLabel] = React.useState("HWH END");
  const [rightEndLabel, setRightEndLabel] = React.useState("BSP END");
  const [zone1At, setZone1At] = React.useState<"DOWN" | "UP">("DOWN");
  const [creating, setCreating] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [stnRes, divRes] = await Promise.all([
        stationsService.list(),
        divisionsService.list().catch(() => ({ divisions: [] as DivisionRecord[] })),
      ]);
      setStations(stnRes.stations);
      setDivisions(divRes.divisions);
      if (user?.role === "DIVISIONAL_ADMIN" && user.divisionId) {
        setDivisionId(user.divisionId);
      } else if (divRes.divisions.length > 0) {
        setDivisionId((prev) => prev || divRes.divisions[0].id);
      }
      setPageError(null);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to load stations");
    } finally {
      setLoading(false);
    }
  }, [user?.divisionId, user?.role]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const activeDivisionId =
    user?.role === "DIVISIONAL_ADMIN" ? user.divisionId || "" : divisionId;

  React.useEffect(() => {
    if (!showAddModal) return;
    const trimmed = query.trim();
    if (!trimmed || (selected && trimmed === `${selected.name} (${selected.code})`)) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await stationsService.search(trimmed, activeDivisionId || null);
        setSuggestions(res.suggestions || []);
      } catch {
        setSuggestions([]);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [activeDivisionId, query, selected, showAddModal]);

  const openModal = () => {
    setEditingStation(null);
    setQuery("");
    setSelected(null);
    setSuggestions([]);
    setStationNameInput("");
    setPlatformCount(2);
    setPlatformNamesInput("1, 2");
    setRawPlatformHint(null);
    setFetchingMeta(false);
    setLengthM(550);
    setZoneCount(6);
    setLeftEndLabel("HWH END");
    setRightEndLabel("BSP END");
    setZone1At("DOWN");
    setModalError(null);
    if (user?.role === "DIVISIONAL_ADMIN" && user.divisionId) {
      setDivisionId(user.divisionId);
    } else if (!divisionId && divisions.length > 0) {
      setDivisionId(divisions[0].id);
    }
    setShowAddModal(true);
  };

  const openEditModal = (stn: StationConfig) => {
    setEditingStation(stn);
    setQuery(`${stn.stationName} (${stn.stationCode})`);
    setSelected({ code: stn.stationCode, name: stn.stationName });
    setSuggestions([]);
    setStationNameInput(stn.stationName);
    setPlatformCount(stn.platforms.length || 1);
    setPlatformNamesInput(stn.platforms.map((p) => p.platformNo).join(", "));
    setLengthM(stn.platforms[0]?.lengthM || 550);
    setZoneCount(stn.platforms[0]?.zoneCount || 6);
    setLeftEndLabel(stn.leftEndLabel || "HWH END");
    setRightEndLabel(stn.rightEndLabel || "BSP END");
    setZone1At(stn.zone1At === "UP" ? "UP" : "DOWN");
    setRawPlatformHint(null);
    setFetchingMeta(false);
    setModalError(null);
    const matchedDiv =
      stn.divisionId ||
      divisions.find((d) => d.name.trim().toLowerCase() === stn.division.trim().toLowerCase())?.id ||
      "";
    setDivisionId(matchedDiv);
    setShowAddModal(true);
  };

  const handleSelectSuggestion = async (s: { code: string; name: string }) => {
    setSelected(s);
    setQuery(`${s.name} (${s.code})`);
    setStationNameInput(s.name);
    setSuggestions([]);
    setRawPlatformHint(null);
    setFetchingMeta(true);

    try {
      const meta = await stationsService.lookup(s.code);
      if (meta.data?.name) {
        setStationNameInput(String(meta.data.name));
      }
      if (meta.platformCount && meta.platformCount > 0) {
        const labels =
          meta.platformNumbers.length > 0
            ? meta.platformNumbers
            : buildDefaultPlatformLabels(meta.platformCount);
        setPlatformCount(meta.platformCount);
        setPlatformNamesInput(labels.join(", "));
      }
      setRawPlatformHint(meta.rawPlatforms);
    } catch {
      // Keep user-editable defaults if lookup fails
    } finally {
      setFetchingMeta(false);
    }
  };

  const handleToggleCoachGuidance = async (stn: StationConfig) => {
    const nextEnabled = !(stn.coachGuidanceEnabled !== false);
    setTogglingGuidanceCode(stn.stationCode);
    setPageError(null);
    try {
      const res = await stationsService.setCoachGuidance(stn.stationCode, nextEnabled);
      setStations((prev) =>
        prev.map((item) =>
          item.stationCode === stn.stationCode
            ? { ...item, ...res.station, coachGuidanceEnabled: res.coachGuidanceEnabled }
            : item
        )
      );
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : `Failed to update coach info card setting for ${stn.stationCode}`
      );
    } finally {
      setTogglingGuidanceCode((cur) => (cur === stn.stationCode ? null : cur));
    }
  };

  const handleZoneTimingChange = async (stn: StationConfig, nextMinutes: number) => {
    const safeMinutes = Math.max(5, Math.min(240, Math.round(nextMinutes || DEFAULT_ZONE_TIMING_MINUTES)));
    setSavingTimingCode(stn.stationCode);
    setPageError(null);
    try {
      const res = await stationsService.updateConfig({
        stationCode: stn.stationCode,
        coachGuidanceWindowMinutes: safeMinutes,
      });
      setStations((prev) =>
        prev.map((item) =>
          item.stationCode === stn.stationCode
            ? {
                ...item,
                ...res.config,
                coachGuidanceWindowMinutes:
                  res.config.coachGuidanceWindowMinutes ?? safeMinutes,
              }
            : item
        )
      );
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : `Failed to update zone display timing for ${stn.stationCode}`
      );
    } finally {
      setSavingTimingCode((cur) => (cur === stn.stationCode ? null : cur));
    }
  };

  const handlePlatformCountChange = (nextVal: number) => {
    const safe = Math.max(1, Math.min(24, nextVal || 1));
    setPlatformCount(safe);
    const currentLabels = platformNamesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const updated = Array.from({ length: safe }, (_, i) => currentLabels[i] || String(i + 1));
    setPlatformNamesInput(updated.join(", "));
  };

  const buildFullUrl = (path: string) => {
    if (typeof window === "undefined") return path;
    return `${window.location.origin}${path}`;
  };

  const copyDisplayUrl = async (code: string, displayPath?: string) => {
    const path = displayPath || `/display/${code.toLowerCase()}`;
    const full = buildFullUrl(path);
    await copyText(full);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStation) {
      const rawQuery = query.trim();
      if (!rawQuery && !selected) {
        setModalError("Enter or select a station name or code");
        return;
      }
    }

    setCreating(true);
    setModalError(null);
    try {
      const parsedLabels = platformNamesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const count = Math.max(1, Math.min(24, platformCount || parsedLabels.length || 2));
      const finalLabels = Array.from(
        { length: count },
        (_, i) => parsedLabels[i] || String(i + 1)
      );

      const safeLen = Math.max(50, Math.min(1500, lengthM || 550));
      const safeZones = Math.max(1, Math.min(12, zoneCount || 6));

      if (editingStation) {
        const platforms = finalLabels.map((pfLabel, idx) => {
          const prev =
            editingStation.platforms.find((p) => p.platformNo === pfLabel) ||
            editingStation.platforms[idx];
          return {
            platformNo: pfLabel,
            preset: "CUSTOM" as const,
            lengthM: safeLen,
            zoneCount: safeZones,
            upOffsetM: prev?.upOffsetM ?? 20,
            downOffsetM: prev?.downOffsetM ?? 20,
            zones: [],
          };
        });
        await stationsService.updateConfig({
          stationCode: editingStation.stationCode,
          stationName: stationNameInput.trim() || editingStation.stationName,
          stationNameHindi: stationNameInput.trim() || editingStation.stationNameHindi,
          leftEndLabel: leftEndLabel.trim() || "HWH END",
          rightEndLabel: rightEndLabel.trim() || "BSP END",
          zone1At,
          ...(user?.role === "SUPER_ADMIN" ? { divisionId: divisionId || null } : {}),
          platforms,
        });
        setShowAddModal(false);
        setEditingStation(null);
        await load();
        return;
      }

      const rawQuery = query.trim();
      const platforms = finalLabels.map((pfLabel) => ({
        platformNo: pfLabel,
        preset: "CUSTOM" as const,
        lengthM: safeLen,
        zoneCount: safeZones,
        upOffsetM: 20,
        downOffsetM: 20,
        zones: [],
      }));

      const res = await stationsService.create({
        stationCode: selected?.code,
        stationName: stationNameInput.trim() || selected?.name,
        query: rawQuery,
        divisionId: activeDivisionId || null,
        leftEndLabel: leftEndLabel.trim() || "HWH END",
        rightEndLabel: rightEndLabel.trim() || "BSP END",
        zone1At,
        platforms,
        setActive: true,
      });
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      setSuccessMessage(
        `Station ${res.station.stationName} (${res.station.stationCode}) added successfully.`
      );
      successTimerRef.current = setTimeout(() => setSuccessMessage(null), 4000);
      setShowAddModal(false);
      await load();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : editingStation
            ? "Could not update station"
            : "Could not add station"
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (code: string) => {
    if (!window.confirm(`Remove station ${code}?`)) return;
    try {
      await stationsService.remove(code);
      await load();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to delete station");
    }
  };

  return (
    <div className="space-y-5">
      {pageError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="size-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          <Check className="size-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <SectionCard
        title="Configured Stations"
        icon={Building2}
        headerAction={
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#13294B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs cursor-pointer transition"
          >
            <Plus className="size-3.5" />
            <span>Add Station</span>
          </button>
        }
      >
        {loading ? (
          <p className="py-6 text-center text-xs text-slate-500">Loading stations...</p>
        ) : stations.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No stations found"
            description="Click 'Add Station' above to search Railway stations via RailKit."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Station</th>
                  <th className="px-4 py-2.5 font-semibold">Division</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Platforms</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Trains</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Display</th>
                  <th
                    title="How many minutes before arrival the station shows Train Zone Guidance"
                    className="px-4 py-2.5 text-center font-semibold whitespace-nowrap"
                  >
                    Zone Timing
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stations.map((stn) => {
                  const path = stn.displayPath || `/display/${stn.stationCode.toLowerCase()}`;
                  const detailHref =
                    user?.role === "SUPER_ADMIN"
                      ? `/stations/${stn.stationCode.toLowerCase()}`
                      : user?.role === "DIVISIONAL_ADMIN"
                        ? `/divisional/stations/${stn.stationCode.toLowerCase()}`
                        : `/station/stations/${stn.stationCode.toLowerCase()}`;
                  const isDisplayOn = stn.displayEnabled !== false;
                  const isGuidanceOn = stn.coachGuidanceEnabled !== false;
                  const isTogglingGuidance = togglingGuidanceCode === stn.stationCode;
                  const isSavingTiming = savingTimingCode === stn.stationCode;
                  return (
                    <tr key={stn.stationCode} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link
                          href={detailHref}
                          className="inline-flex items-center gap-2 font-semibold text-slate-900 hover:text-blue-700 transition-colors"
                        >
                          <span>{stn.stationName}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0A192F] group-hover:bg-blue-50 group-hover:text-blue-700">
                            {stn.stationCode}
                          </span>
                          <ChevronRight className="size-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{stn.division}</td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className="inline-flex min-w-[2.25rem] items-center justify-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                          {stn.platforms.length}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className="inline-flex min-w-[2.25rem] items-center justify-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                          {stn.stoppingTrains.length}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isDisplayOn
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full ${
                                isDisplayOn ? "bg-emerald-600" : "bg-red-500"
                              }`}
                            />
                            {isDisplayOn ? "ON" : "OFF"}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyDisplayUrl(stn.stationCode, path)}
                            title="Copy display URL"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                          >
                            {copiedCode === stn.stationCode ? (
                              <>
                                <Check className="size-3 text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <Link
                            href={path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-[#0A192F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#13294B] transition"
                          >
                            <ExternalLink className="size-3" />
                            <span>Open</span>
                          </Link>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <ZoneTimingSelect
                          stationCode={stn.stationCode}
                          value={stn.coachGuidanceWindowMinutes}
                          disabled={isSavingTiming}
                          onChange={(mins) => void handleZoneTimingChange(stn, mins)}
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(stn)}
                            title="Edit station"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                          >
                            <Pencil className="size-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isGuidanceOn}
                            disabled={isTogglingGuidance}
                            onClick={() => void handleToggleCoachGuidance(stn)}
                            title={
                              isGuidanceOn
                                ? `Hide Coach Guidance card on ${stn.stationCode} display`
                                : `Show Coach Guidance card on ${stn.stationCode} display`
                            }
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition disabled:opacity-50 ${
                              isGuidanceOn
                                ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/70"
                                : "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
                                isGuidanceOn ? "bg-emerald-600" : "bg-slate-400"
                              }`}
                            >
                              <span
                                className={`inline-block size-2.5 transform rounded-full bg-white shadow transition-transform ${
                                  isGuidanceOn ? "translate-x-3" : "translate-x-0.5"
                                }`}
                              />
                            </span>
                            <span>{isGuidanceOn ? "Card ON" : "Card OFF"}</span>
                          </button>
                          {stations.length > 1 && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(stn.stationCode)}
                              title={`Delete ${stn.stationCode}`}
                              aria-label={`Delete ${stn.stationCode}`}
                              className="inline-flex items-center justify-center rounded-md p-1.5 text-red-600 hover:bg-red-50 cursor-pointer transition"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <FormModal
        open={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          setEditingStation(null);
        }}
        title={
          editingStation
            ? `Edit Station (${editingStation.stationCode})`
            : "Add Station"
        }
        subtitle={
          editingStation
            ? "Update station display name, division assignment, or platform names and geometry."
            : "Select a station to auto-fetch Railway platform data; rename station or platforms if needed."
        }
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreate} autoComplete="off" className="p-5 space-y-4">
          {modalError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{modalError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Division
              </label>
              {user?.role === "SUPER_ADMIN" ? (
                divisions.length === 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    No divisions yet.{" "}
                    <Link
                      href="/divisions"
                      className="font-semibold underline"
                      onClick={() => setShowAddModal(false)}
                    >
                      Add a division
                    </Link>
                  </div>
                ) : (
                  <select
                    value={divisionId}
                    onChange={(e) => setDivisionId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F]"
                  >
                    <option value="">Unassigned</option>
                    {divisions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code}) · {d.zoneCode}
                      </option>
                    ))}
                  </select>
                )
              ) : (
                <input
                  type="text"
                  disabled
                  value={`${user?.divisionName || "Division"} (${user?.divisionCode || "—"})`}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
                />
              )}
            </div>

            <div className="relative">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {editingStation
                  ? "Station Code"
                  : "Search Station Name / Code (RailKit)"}
              </label>
              {editingStation ? (
                <input
                  type="text"
                  disabled
                  value={editingStation.stationCode}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono font-bold text-slate-700"
                />
              ) : (
                <>
                  <input
                    type="text"
                    name="station_search_new"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSelected(null);
                      setRawPlatformHint(null);
                    }}
                    placeholder="Search station name or code..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
                  />
                  {suggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                      {suggestions.map((s) => (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => void handleSelectSuggestion(s)}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-900">{s.name}</div>
                            {(s.divisionName || s.division) && (
                              <div className="text-[10px] text-slate-500">
                                {s.divisionName || s.division}
                              </div>
                            )}
                          </div>
                          <span className="font-mono font-bold text-[#0A192F]">{s.code}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Station Display Name (Editable)
              </label>
              <input
                type="text"
                value={stationNameInput}
                onChange={(e) => setStationNameInput(e.target.value)}
                placeholder="Auto-filled on select — rename if desired"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Number of Platforms{" "}
                {fetchingMeta && (
                  <span className="font-normal text-blue-600">(fetching...)</span>
                )}
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={platformCount}
                onChange={(e) => handlePlatformCountChange(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
              />
              {rawPlatformHint && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Railway data: <span className="font-mono">{rawPlatformHint}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Platform Length (m)
                </label>
                <input
                  type="number"
                  min={50}
                  max={1500}
                  value={lengthM}
                  onChange={(e) => setLengthM(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Zones / PF
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={zoneCount}
                  onChange={(e) => setZoneCount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Platform Names (Comma-separated · Editable)
              </label>
              <input
                type="text"
                value={platformNamesInput}
                onChange={(e) => setPlatformNamesInput(e.target.value)}
                placeholder="e.g. 1, 2, 3, 4"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Left End Label (←)
                </label>
                <input
                  type="text"
                  value={leftEndLabel}
                  onChange={(e) => setLeftEndLabel(e.target.value)}
                  placeholder="HWH END"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Right End Label (→)
                </label>
                <input
                  type="text"
                  value={rightEndLabel}
                  onChange={(e) => setRightEndLabel(e.target.value)}
                  placeholder="BSP END"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Zone-1 End Side
                </label>
                <select
                  value={zone1At}
                  onChange={(e) =>
                    setZone1At(e.target.value === "UP" ? "UP" : "DOWN")
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F]"
                >
                  <option value="DOWN">Left (DOWN Side)</option>
                  <option value="UP">Right (UP Side)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                setShowAddModal(false);
                setEditingStation(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {creating
                ? editingStation
                  ? "Saving..."
                  : "Creating..."
                : editingStation
                  ? "Save Changes"
                  : "Create Station"}
            </button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
