"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  ChevronRight,
  ExternalLink,
  Monitor,
  RefreshCw,
  TrainFront,
} from "lucide-react";
import { KpiStatCard } from "@/components/dashboard/kpi-stat-card";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ZoneTimingSelect } from "@/components/ui/zone-timing-select";
import { useDashboardState } from "@/components/layout/dashboard-context";
import { getTrainArrivalStatusBadge } from "@/lib/dashboard-adapter";
import { stationsService } from "@/services/api.service";

export function RoleDashboard() {
  const { user, liveSummary, isRefreshing, triggerRefresh, ensureSummaryLoaded } =
    useDashboardState();
  const [savingTimingCode, setSavingTimingCode] = React.useState<string | null>(null);
  const [timingError, setTimingError] = React.useState<string | null>(null);

  React.useEffect(() => {
    ensureSummaryLoaded();
  }, [ensureSummaryLoaded]);

  const handleZoneTimingChange = async (stationCode: string, minutes: number) => {
    setSavingTimingCode(stationCode);
    setTimingError(null);
    try {
      await stationsService.updateConfig({
        stationCode,
        coachGuidanceWindowMinutes: minutes,
      });
      triggerRefresh();
    } catch (err) {
      setTimingError(
        err instanceof Error
          ? err.message
          : `Failed to update zone display timing for ${stationCode}`
      );
    } finally {
      setSavingTimingCode((cur) => (cur === stationCode ? null : cur));
    }
  };

  const isSuper = user.role === "SUPER_ADMIN";
  const isDiv = user.role === "DIVISIONAL_ADMIN";

  const stationsHref = isSuper
    ? "/stations"
    : isDiv
      ? "/divisional/stations"
      : user.stationCode
        ? `/station/stations/${user.stationCode.toLowerCase()}`
        : "/station/dashboard";
  const stationDetailBase = isSuper
    ? "/stations"
    : isDiv
      ? "/divisional/stations"
      : "/station/stations";
  const activeScreensOn = liveSummary
    ? liveSummary.stations.filter((s) => s.displayEnabled !== false).length
    : null;

  return (
    <div className="space-y-5">

      {/* Role-Scoped Live KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiStatCard
          title="Stations"
          value={liveSummary?.counts.stations ?? null}
          icon={Building2}
          tone="emerald"
          href={stationsHref}
        />
        <KpiStatCard
          title="Live Displays ON"
          value={activeScreensOn}
          icon={Monitor}
          tone="amber"
        />
      </div>

      {/* Live Station Display Quick Launch */}
      <SectionCard
        title="Stations List"
        icon={Monitor}
        iconClassName="text-emerald-600"
        headerAction={
          <Link
            href={stationsHref}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            <span>All Stations</span>
            <ArrowRight className="size-3.5" />
          </Link>
        }
      >
        {!liveSummary || liveSummary.stations.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No stations configured yet"
            description="Add a station to generate its standalone public LED display URL."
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
                  <th
                    title="How many minutes before arrival this station shows Train Zone Guidance"
                    className="px-4 py-2.5 text-center font-semibold whitespace-nowrap"
                  >
                    Zone Timing
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">Display</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveSummary.stations.map((st) => {
                  const detailHref = `${stationDetailBase}/${st.stationCode.toLowerCase()}`;
                  const isDisplayOn = st.displayEnabled !== false;
                  return (
                    <tr key={st.stationCode} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          href={detailHref}
                          className="inline-flex items-center gap-2 font-semibold text-slate-900 hover:text-blue-700 transition-colors"
                        >
                          <span>{st.stationName}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0A192F] group-hover:bg-blue-50 group-hover:text-blue-700">
                            {st.stationCode}
                          </span>
                          <ChevronRight className="size-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{st.division}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex min-w-[2.25rem] items-center justify-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                          {st.platformCount}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex min-w-[2.25rem] items-center justify-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                          {st.stoppingTrainCount}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <ZoneTimingSelect
                          stationCode={st.stationCode}
                          value={st.coachGuidanceWindowMinutes}
                          disabled={savingTimingCode === st.stationCode}
                          onChange={(mins) => void handleZoneTimingChange(st.stationCode, mins)}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${isDisplayOn
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-700"
                              }`}
                          >
                            <span
                              className={`size-1.5 rounded-full ${isDisplayOn ? "bg-emerald-600" : "bg-red-500"
                                }`}
                            />
                            {isDisplayOn ? "ON" : "OFF"}
                          </span>
                          <Link
                            href={st.displayPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#0A192F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#13294B] transition"
                          >
                            <ExternalLink className="size-3" />
                            <span>Open Display</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {timingError && (
          <p className="mt-2 px-4 pb-3 text-xs text-red-600">{timingError}</p>
        )}
      </SectionCard>

      {/* Live Upcoming Arrivals */}
      <SectionCard
        title="Live Train Arrivals"
        icon={TrainFront}
        iconClassName="text-blue-600"
        headerAction={
          <button
            type="button"
            onClick={triggerRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`size-3 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        }
      >
        {!liveSummary || liveSummary.upcomingArrivals.length === 0 ? (
          <EmptyState
            icon={TrainFront}
            title="No upcoming arrivals right now"
            description="Live arrivals from RailKit will appear here automatically."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Station</th>
                  <th className="px-4 py-2.5 font-semibold">Train</th>
                  <th className="px-4 py-2.5 text-center font-semibold">Expected</th>
                  <th className="px-4 py-2.5 text-center font-semibold">PF</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveSummary.upcomingArrivals.map((tr) => {
                  const statusBadge = getTrainArrivalStatusBadge(tr);
                  return (
                    <tr key={`${tr.stationCode}-${tr.trainNo}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link
                          href={`${stationDetailBase}/${tr.stationCode.toLowerCase()}`}
                          className="inline-flex rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#0A192F] hover:bg-blue-50 hover:text-blue-700 transition-colors"
                        >
                          {tr.stationCode}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-900">
                        <span className="font-mono font-bold text-[#0A192F]">{tr.trainNo}</span>{" "}
                        <span className="text-slate-700">{tr.trainName}</span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {tr.expectedArrival}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className="inline-flex rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {!tr.platform || tr.platform === "-"
                            ? "-"
                            : `PF ${/^\d$/.test(tr.platform) ? tr.platform.padStart(2, "0") : tr.platform}`}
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
        )}
        {timingError && (
          <p className="mt-2 px-4 pb-3 text-xs text-red-600">{timingError}</p>
        )}
      </SectionCard>
    </div>
  );
}
