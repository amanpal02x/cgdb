"use client";

import * as React from "react";
import {
  DEFAULT_ZONE_TIMING_MINUTES,
  formatZoneTimingLabel,
  ZONE_TIMING_OPTIONS,
} from "@/lib/dashboard-adapter";

interface ZoneTimingSelectProps {
  stationCode: string;
  value?: number;
  disabled?: boolean;
  onChange: (minutes: number) => void;
}

/** Shared per-station Zone Card display lead-time selector across all admin roles. */
export function ZoneTimingSelect({
  stationCode,
  value,
  disabled = false,
  onChange,
}: ZoneTimingSelectProps) {
  const safeVal = value ?? DEFAULT_ZONE_TIMING_MINUTES;
  const hasPreset = ZONE_TIMING_OPTIONS.some((opt) => opt.value === safeVal);

  return (
    <select
      aria-label={`Zone display timing for ${stationCode}`}
      title="Minutes before train arrival when the Zone Card appears on display"
      disabled={disabled}
      value={safeVal}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15 cursor-pointer disabled:opacity-50"
    >
      {!hasPreset && (
        <option value={safeVal}>{formatZoneTimingLabel(safeVal)}</option>
      )}
      {ZONE_TIMING_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
