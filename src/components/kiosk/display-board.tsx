"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { apiUrl } from "@/lib/legacy-api";
import {
  getHindiStationName,
  getHindiTrainName,
} from "@/lib/hindi-train-name";
import type {
  DisplayBoardState,
  MappedCoach,
  TrainBoardItem,
} from "@/types/legacy-board";

type Lang = "EN" | "HI";

const COACHES_PER_ZONE = 4;
const FIXED_ZONE_COUNT = 6;
const DEFAULT_GUIDANCE_WINDOW_MIN = 30;
const PAST_EXPECTED_GRACE_MIN = 15;
const ZONE_TRAINS_PER_PAGE = 1;
const ZONE_PAGE_DURATION_MS = 15_000;
const ZONE_LANG_STEP_MS = ZONE_PAGE_DURATION_MS / 2;
const BOARD_TICK_MS = 15_000;
const BOARD_POLL_DISCONNECTED_MS = 30_000;
const BOARD_POLL_CONNECTED_MS = 120_000;

function parseClockMinutes(value?: string | null): number | null {
  if (!value) return null;
  const match = value.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    !Number.isInteger(seconds) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }
  return hours * 60 + minutes + seconds / 60;
}

function getCurrentIstMinutesOfDay(
  board: DisplayBoardState | null,
  boardReceivedAtMs: number,
  nowMs: number
): number {
  const elapsedMin = Math.max(0, (nowMs - boardReceivedAtMs) / 60_000);
  const baseIstMin = parseClockMinutes(board?.istTime);
  if (baseIstMin !== null) {
    return (baseIstMin + elapsedMin) % 1440;
  }
  const d = new Date(nowMs + 5.5 * 60 * 60 * 1000);
  return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
}

function getLiveEtaMinutes(
  train: TrainBoardItem,
  board: DisplayBoardState | null,
  boardReceivedAtMs: number,
  nowMs: number
): number | null {
  const elapsedMin = Math.max(0, (nowMs - boardReceivedAtMs) / 60_000);
  if (train.etaMinutes !== null && Number.isFinite(train.etaMinutes)) {
    return train.etaMinutes - elapsedMin;
  }
  const arrivalMin = parseClockMinutes(
    train.expectedArrival || train.scheduledArrival
  );
  if (arrivalMin === null) return null;
  const currentMin = getCurrentIstMinutesOfDay(board, boardReceivedAtMs, nowMs);
  let diff = arrivalMin - currentMin;
  if (diff < -720) diff += 1440;
  if (diff > 720) diff -= 1440;
  return diff;
}

function shouldShowCoachGuidance(
  train: TrainBoardItem,
  board: DisplayBoardState | null,
  boardReceivedAtMs: number,
  nowMs: number
): boolean {
  if (train.cancelled || train.stage === "CANCELLED") return false;
  if (board?.hiddenCoachTrains?.some((no) => no.trim() === train.trainNo.trim())) {
    return false;
  }
  if (train.liveStatus === "DEPARTED" || train.stage === "DEPARTED") {
    return false;
  }
  if (train.liveStatus === "ARRIVED") return true;

  const liveEta = getLiveEtaMinutes(train, board, boardReceivedAtMs, nowMs);
  if (liveEta === null) return false;
  const windowMin = Math.max(
    5,
    Math.min(240, board?.coachGuidanceWindowMinutes ?? DEFAULT_GUIDANCE_WINDOW_MIN)
  );
  return liveEta <= windowMin && liveEta >= -PAST_EXPECTED_GRACE_MIN;
}

function hasCoachGuidance(
  train: TrainBoardItem,
  coachZones?: { zoneNumber: number; coaches: MappedCoach[] }[]
): boolean {
  if (train.coachSource === "UNAVAILABLE" || train.direction === "UNKNOWN") {
    return false;
  }
  const zones = coachZones ?? buildCoachZones(train);
  return zones.length > 0;
}

function canExpandTrainGuidance(
  train: TrainBoardItem,
  board: DisplayBoardState | null,
  boardReceivedAtMs: number,
  nowMs: number
): boolean {
  if (board?.coachGuidanceEnabled === false) return false;
  if (!shouldShowCoachGuidance(train, board, boardReceivedAtMs, nowMs)) {
    const isHidden = Boolean(
      board?.hiddenCoachTrains?.some((no) => no.trim() === train.trainNo.trim())
    );
    const isPreviewTarget =
      Boolean(board?.isPreviewFallback) &&
      board?.priorityTrains?.[0]?.trainNo.trim() === train.trainNo.trim() &&
      !isHidden &&
      !train.cancelled &&
      train.liveStatus !== "DEPARTED";
    if (!isPreviewTarget) return false;
  }
  return hasCoachGuidance(train);
}

function chunkItems<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const safeSize = Math.max(1, size);
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    pages.push(items.slice(i, i + safeSize));
  }
  return pages;
}

function isEngineCoach(coach: MappedCoach): boolean {
  return (
    coach.category === "ENGINE" ||
    /^(ENG|ENGINE|LOCO|L)$/i.test(coach.label.trim())
  );
}

/**
 * Group physically ordered left-to-right (Howrah -> Bilaspur) non-engine coaches
 * into sequential zones of 4 coaches each, preserving platform Left -> Right order.
 */
function buildCoachZones(
  train: TrainBoardItem
): { zoneNumber: number; coaches: MappedCoach[] }[] {
  const rawCoaches =
    train.mappedCoaches && train.mappedCoaches.length > 0
      ? train.mappedCoaches
      : train.zones.flatMap((z) => z.coaches);

  const passengerCoaches = rawCoaches.filter((c) => !isEngineCoach(c));
  const totalCoaches = passengerCoaches.length;
  if (totalCoaches === 0) return [];

  const totalZones = Math.ceil(totalCoaches / COACHES_PER_ZONE);
  const chunks = Array.from({ length: totalZones }, (_, i) =>
    passengerCoaches.slice(i * COACHES_PER_ZONE, (i + 1) * COACHES_PER_ZONE)
  ).filter((chunk) => chunk.length > 0);

  return chunks.map((coaches, idx) => ({
    zoneNumber: idx + 1,
    coaches,
  }));
}

/**
 * Project passenger coaches into 6 fixed platform zones (Zone 1..6) using
 * 4 coaches per zone (no physical offset/engine spacing), filling from Zone 1
 * when engine is on LEFT or from Zone 6 backwards when engine is on RIGHT.
 */
function buildFixedSixZones(
  train: TrainBoardItem,
  engineSide: "LEFT" | "RIGHT" | null = null
): { zoneNumber: number; slots: Array<MappedCoach | null>; cols: number }[] {
  const rawCoaches =
    train.mappedCoaches && train.mappedCoaches.length > 0
      ? train.mappedCoaches
      : train.zones.flatMap((z) => z.coaches);
  const passengerCoaches = rawCoaches.filter((c) => !isEngineCoach(c));

  const perZone = Math.max(
    COACHES_PER_ZONE,
    Math.ceil(passengerCoaches.length / FIXED_ZONE_COUNT)
  );
  const cols = Math.max(2, Math.ceil(perZone / 2));
  const slotCount = cols * 2;

  const buckets: MappedCoach[][] = Array.from(
    { length: FIXED_ZONE_COUNT },
    () => []
  );

  if (engineSide === "RIGHT") {
    let end = passengerCoaches.length;
    for (let zoneIdx = FIXED_ZONE_COUNT - 1; zoneIdx >= 0 && end > 0; zoneIdx--) {
      const start = Math.max(0, end - perZone);
      buckets[zoneIdx] = passengerCoaches.slice(start, end);
      end = start;
    }
  } else {
    let start = 0;
    for (let zoneIdx = 0; zoneIdx < FIXED_ZONE_COUNT && start < passengerCoaches.length; zoneIdx++) {
      const end = Math.min(passengerCoaches.length, start + perZone);
      buckets[zoneIdx] = passengerCoaches.slice(start, end);
      start = end;
    }
  }

  return buckets.map((coaches, zoneIdx) => {
    const slots: Array<MappedCoach | null> = coaches.slice(0, slotCount);
    while (slots.length < slotCount) {
      slots.push(null);
    }
    return {
      zoneNumber: zoneIdx + 1,
      slots,
      cols,
    };
  });
}

function getEngineSide(
  train: TrainBoardItem,
  station: DisplayBoardState["station"] | undefined
): "LEFT" | "RIGHT" | null {
  if (train.direction !== "UP" && train.direction !== "DOWN") {
    return null;
  }
  const zone1At = station?.zone1At === "UP" ? "UP" : "DOWN";
  return train.direction === zone1At ? "LEFT" : "RIGHT";
}

function DirectionArrowIcon({
  direction,
  className,
  style,
}: {
  direction: "left" | "right";
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 48 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path
        d={
          direction === "right"
            ? "M4 12H42M42 12L33 3M42 12L33 21"
            : "M44 12H6M6 12L15 3M6 12L15 21"
        }
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function formatPlatformBadge(platform?: string, cancelled?: boolean): string {
  if (cancelled) return "-";
  const clean = (platform || "").trim();
  if (!clean || clean === "-") return "-";
  return /^\d$/.test(clean) ? clean.padStart(2, "0") : clean;
}

function formatDelayDuration(delayMin: number, lang: Lang): string {
  const h = Math.floor(delayMin / 60);
  const m = delayMin % 60;
  if (lang === "HI") {
    if (h > 0) {
      return m > 0 ? `${h} घंटे ${m} मिनट` : `${h} घंटे`;
    }
    return `${delayMin} मिनट`;
  }
  if (h > 0) {
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${delayMin} min`;
}

function formatDelayedText(delayMin: number, lang: Lang): string {
  const dur = formatDelayDuration(delayMin, lang);
  return lang === "HI" ? `${dur} देरी` : `Delayed ${dur}`;
}

function formatStatusLabel(
  tr: {
    delayMinutes: number;
    cancelled: boolean;
    liveStatus?: "UPCOMING" | "ARRIVED" | "DEPARTED";
  },
  lang: Lang
): { text: string; toneClass: string; showExtraDelay: boolean } {
  const greenOnTimeStatusTone = "text-emerald-700 font-bold";
  const amberDepartedStatusTone = "text-amber-700 font-bold";
  const redDelayedStatusTone = "text-red-600 font-bold";

  if (tr.cancelled) {
    return {
      text: lang === "HI" ? "रद्द" : "Cancelled",
      toneClass: redDelayedStatusTone,
      showExtraDelay: false,
    };
  }
  if (tr.liveStatus === "ARRIVED") {
    return {
      text: lang === "HI" ? "आगमन" : "Arrived",
      toneClass: tr.delayMinutes > 0 ? redDelayedStatusTone : greenOnTimeStatusTone,
      showExtraDelay: tr.delayMinutes > 0,
    };
  }
  if (tr.liveStatus === "DEPARTED") {
    return {
      text: lang === "HI" ? "प्रस्थान" : "Departed",
      toneClass: tr.delayMinutes > 0 ? redDelayedStatusTone : amberDepartedStatusTone,
      showExtraDelay: tr.delayMinutes > 0,
    };
  }
  if (tr.delayMinutes <= 0) {
    return {
      text: lang === "HI" ? "समय पर" : "On time",
      toneClass: greenOnTimeStatusTone,
      showExtraDelay: false,
    };
  }
  return {
    text: formatDelayedText(tr.delayMinutes, lang),
    toneClass: redDelayedStatusTone,
    showExtraDelay: false,
  };
}

interface ViewportMetrics {
  rootW: number;
  rootH: number;
  sectionW: number;
  sectionH: number;
  headH: number;
  measured?: boolean;
}

let cachedCoachMeasureCtx: CanvasRenderingContext2D | null | undefined;
let cachedCoachFontFamily = "";
const coachEmWidthCache = new Map<string, number>();

/**
 * Measure rendered width in em units for a single coach code using offscreen
 * canvas post-mount or deterministic fallback metrics during SSR hydration.
 */
function getCoachLabelEmWidth(label: string, useCanvas: boolean): number {
  const fallbackEm = Math.max(1.2, label.length * 0.68);
  if (!useCanvas || typeof document === "undefined") {
    return fallbackEm;
  }

  if (cachedCoachMeasureCtx === undefined) {
    const canvas = document.createElement("canvas");
    cachedCoachMeasureCtx = canvas.getContext("2d");
    const bodyFont = window.getComputedStyle(document.body).fontFamily;
    cachedCoachFontFamily =
      bodyFont ||
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
  }

  const cacheKey = `${cachedCoachFontFamily}|${label}`;
  const cached = coachEmWidthCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let em = fallbackEm;
  if (cachedCoachMeasureCtx) {
    cachedCoachMeasureCtx.font = `800 100px ${cachedCoachFontFamily}`;
    const rawEm = cachedCoachMeasureCtx.measureText(label).width / 100;
    em = Math.max(0.8, rawEm * 1.04);
  }

  if (coachEmWidthCache.size > 500) {
    coachEmWidthCache.clear();
  }
  coachEmWidthCache.set(cacheKey, em);
  return em;
}

function formatIstClockTime(ms: number | null): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return "--:--:--";
  const ist = new Date(ms + 5.5 * 60 * 60 * 1000);
  const hh = String(ist.getUTCHours()).padStart(2, "0");
  const mm = String(ist.getUTCMinutes()).padStart(2, "0");
  const ss = String(ist.getUTCSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function computeClientBoardSignature(state: DisplayBoardState): string {
  return JSON.stringify({
    dataUpdatedAt: state.dataUpdatedAt ?? null,
    mode: state.mode,
    displayEnabled: state.displayEnabled ?? true,
    coachGuidanceEnabled: state.coachGuidanceEnabled ?? true,
    coachGuidanceWindowMinutes: state.coachGuidanceWindowMinutes ?? DEFAULT_GUIDANCE_WINDOW_MIN,
    hiddenCoachTrains: state.hiddenCoachTrains ?? [],
    reloadToken: state.reloadToken ?? "",
    windowMode: state.windowMode,
    languageIntervalSeconds: state.languageIntervalSeconds,
    announcementText: state.announcementText,
    isPreviewFallback: state.isPreviewFallback,
    station: state.station,
    upcoming: state.upcomingTrains.map((t) => [
      t.trainNo,
      t.trainName,
      t.trainNameHindi,
      t.expectedArrival,
      t.scheduledArrival,
      t.delayMinutes,
      t.platform,
      t.cancelled,
      t.liveStatus,
      t.direction,
      t.coachSource,
      t.mappedCoaches.map((c) => c.label),
    ]),
    priority: state.priorityTrains.map((t) => t.trainNo),
  });
}

function TrainZoneCard({
  train,
  station,
  lang,
  viewport,
}: {
  train: TrainBoardItem;
  station: DisplayBoardState["station"] | undefined;
  lang: Lang;
  viewport: ViewportMetrics;
}) {
  const engineSide = getEngineSide(train, station);
  const fixedZones = buildFixedSixZones(train, engineSide);
  const leftZones = fixedZones.slice(0, 3);
  const rightZones = fixedZones.slice(3, 6);
  const statusBadge = formatStatusLabel(train, lang);
  const platformLabel = formatPlatformBadge(train.platform, train.cancelled);

  const cardH = Math.max(240, viewport.sectionH);
  const cardW = Math.max(320, viewport.sectionW);

  const headingRowH = Math.round(
    Math.max(28, Math.min(cardH * 0.072, viewport.rootH * 0.052))
  );
  const valueRowH = Math.round(
    Math.max(46, Math.min(cardH * 0.125, viewport.rootH * 0.095))
  );
  const engineBarH = engineSide
    ? Math.round(Math.max(32, Math.min(cardH * 0.072, viewport.rootH * 0.056)))
    : 0;

  const headingFontPx = Math.round(
    Math.max(13, Math.min(headingRowH * 0.58, cardW * 0.017))
  );
  const headerMainPx = Math.round(
    Math.max(18, Math.min(valueRowH * 0.56, cardW * 0.026))
  );
  const headerStatusPx = Math.round(Math.max(16, headerMainPx * 0.88));
  const cardPadX = Math.round(Math.max(14, cardW * 0.02));

  const gridTotalH = Math.max(180, cardH - headingRowH - valueRowH - engineBarH - 6);
  const colPadPx = Math.round(Math.max(6, Math.min(cardW * 0.008, gridTotalH * 0.022)));
  const rowGapPx = colPadPx;
  const rowH = Math.max(54, (gridTotalH - colPadPx * 2 - rowGapPx * 2) / 3);
  const halfW = cardW / 2;
  const innerHalfW = Math.max(160, halfW - colPadPx * 2 - 2);
  const zoneLabelColW = Math.round(Math.max(88, Math.min(innerHalfW * 0.27, rowH * 1.45)));
  const coachAreaW = Math.max(120, innerHalfW - zoneLabelColW);

  const zoneTitlePx = Math.round(
    Math.max(16, Math.min(rowH * 0.34, (zoneLabelColW * 0.84) / 3.8))
  );

  const subCols = Math.max(2, ...fixedZones.map((z) => z.cols));
  const coachPadPx = Math.max(5, Math.round(rowH * 0.06));
  const slotGapPx = Math.max(4, Math.round(rowH * 0.05));
  const innerCoachW = Math.max(80, coachAreaW - coachPadPx * 2 - slotGapPx * (subCols - 1));
  const innerCoachH = Math.max(36, rowH - coachPadPx * 2 - slotGapPx);
  const slotW = innerCoachW / subCols;
  const slotH = innerCoachH / 2;
  const coachLabels = fixedZones
    .flatMap((z) => z.slots)
    .filter((c): c is MappedCoach => c !== null)
    .map((c) => c.label);
  const maxLabelEm = Math.max(
    1.8,
    ...coachLabels.map((lbl) => getCoachLabelEmWidth(lbl, Boolean(viewport.measured)))
  );
  const coachSlotFontPx = Math.floor(
    Math.max(14, Math.min((slotW * 0.78) / maxLabelEm, slotH * 0.64, slotW * 0.3))
  );

  const engineColW = zoneLabelColW + colPadPx;
  const engineBadgePx = Math.round(
    Math.max(12, Math.min(engineBarH * 0.5, zoneLabelColW * 0.125))
  );
  const engineArrowW = Math.round(Math.max(20, engineBadgePx * 1.55));
  const engineArrowH = Math.round(engineArrowW * 0.5);

  const renderZoneColumn = (zones: typeof fixedZones, isRightCol: boolean) => (
    <div
      style={{ padding: `${colPadPx}px`, gap: `${rowGapPx}px` }}
      className={`min-h-0 min-w-0 grid grid-rows-3 bg-slate-100/75 ${
        isRightCol ? "" : "border-r-2 border-slate-300"
      }`}
    >
      {zones.map((zone) => (
        <div
          key={zone.zoneNumber}
          className="min-h-0 min-w-0 flex items-stretch rounded-xl border border-slate-300/90 bg-white overflow-hidden shadow-2xs"
        >
          <div
            style={{ width: `${zoneLabelColW}px` }}
            className="shrink-0 bg-gradient-to-b from-[#091A3A] via-[#0F2C59] to-[#174182] border-r-[3px] border-amber-400 px-2 flex items-center justify-center text-center"
          >
            <span
              style={{ fontSize: `${zoneTitlePx}px`, lineHeight: 1.15 }}
              className="font-black tracking-wide uppercase text-white truncate drop-shadow-xs"
            >
              {lang === "HI" ? `ज़ोन ${zone.zoneNumber}` : `Zone ${zone.zoneNumber}`}
            </span>
          </div>

          <div
            style={{
              gridTemplateColumns: `repeat(${zone.cols}, minmax(0, 1fr))`,
              padding: `${coachPadPx}px`,
              gap: `${slotGapPx}px`,
            }}
            className="flex-1 min-w-0 min-h-0 grid grid-rows-2 bg-white"
          >
            {zone.slots.map((coach, slotIdx) => (
              <div
                key={`${zone.zoneNumber}-slot-${slotIdx}`}
                className={`min-h-0 min-w-0 rounded-lg flex items-center justify-center px-1 ${
                  coach
                    ? "bg-gradient-to-b from-[#F4F7FC] to-[#E9EFFA] border border-[#0B2A5B]/18 shadow-2xs"
                    : "bg-slate-50/70 border border-slate-200/75"
                }`}
              >
                {coach ? (
                  <span
                    style={{ fontSize: `${coachSlotFontPx}px`, lineHeight: 1.1 }}
                    className="font-extrabold tracking-wide text-[#091A3A] whitespace-nowrap"
                  >
                    {coach.label}
                  </span>
                ) : (
                  <span
                    style={{
                      fontSize: `${Math.max(12, Math.round(coachSlotFontPx * 0.78))}px`,
                      lineHeight: 1.1,
                    }}
                    className="font-bold text-slate-400 select-none"
                  >
                    -
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="h-full min-h-0 bg-white border-2 border-slate-300 rounded-2xl shadow-sm flex flex-col overflow-hidden">
      {/* Structured 4-Column Headings + Train Identity Bar */}
      <div className="shrink-0 flex flex-col">
        <div
          style={{
            height: `${headingRowH}px`,
            fontSize: `${headingFontPx}px`,
            lineHeight: 1.2,
          }}
          className="bg-slate-100 border-b border-slate-300 text-black font-bold tracking-wider uppercase flex items-center"
        >
          <div
            style={{ paddingLeft: `${cardPadX}px`, paddingRight: `${Math.round(cardPadX * 0.6)}px` }}
            className="w-[44%] truncate"
          >
            {lang === "HI" ? "गाड़ी संख्या एवं नाम" : "TRAIN NO. & NAME"}
          </div>
          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.5)}px`, paddingRight: `${Math.round(cardPadX * 0.5)}px` }}
            className="w-[15%] truncate"
          >
            {lang === "HI" ? "आ/प्र" : "A/D"}
          </div>
          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.4)}px`, paddingRight: `${Math.round(cardPadX * 0.4)}px` }}
            className="w-[13%] text-center truncate"
          >
            PF
          </div>
          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.6)}px`, paddingRight: `${cardPadX}px` }}
            className="w-[28%] text-right truncate"
          >
            {lang === "HI" ? "स्थिति" : "STATUS"}
          </div>
        </div>

        <div
          style={{ height: `${valueRowH}px` }}
          className="bg-white border-b-2 border-slate-300 flex items-center"
        >
          <div
            style={{ paddingLeft: `${cardPadX}px`, paddingRight: `${Math.round(cardPadX * 0.6)}px` }}
            className="w-[44%] min-w-0 flex items-center gap-[clamp(0.45rem,1vw,1.75rem)]"
          >
            <span
              style={{ fontSize: `${headerMainPx}px`, lineHeight: 1.15 }}
              className="font-mono font-extrabold text-[#0B2A5B] tabular-nums shrink-0"
            >
              {train.trainNo}
            </span>
            <span
              style={{ fontSize: `${headerMainPx}px`, lineHeight: 1.2 }}
              className="font-bold text-black truncate"
            >
              {lang === "HI" ? getHindiTrainName(train) : train.trainName}
            </span>
          </div>

          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.5)}px`, paddingRight: `${Math.round(cardPadX * 0.5)}px` }}
            className="w-[15%] font-mono font-extrabold text-black tabular-nums whitespace-nowrap"
          >
            <span style={{ fontSize: `${headerMainPx}px`, lineHeight: 1.15 }}>
              {train.cancelled ? train.scheduledArrival : train.expectedArrival}
            </span>
          </div>

          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.4)}px`, paddingRight: `${Math.round(cardPadX * 0.4)}px` }}
            className="w-[13%] text-center"
          >
            {platformLabel === "-" ? (
              <span
                style={{ fontSize: `${headerMainPx}px`, lineHeight: 1.15 }}
                className="font-mono font-bold text-slate-400"
              >
                -
              </span>
            ) : (
              <span
                style={{
                  fontSize: `${Math.round(headerMainPx * 0.9)}px`,
                  lineHeight: 1.15,
                  paddingLeft: `${Math.round(headerMainPx * 0.45)}px`,
                  paddingRight: `${Math.round(headerMainPx * 0.45)}px`,
                  paddingTop: `${Math.round(headerMainPx * 0.12)}px`,
                  paddingBottom: `${Math.round(headerMainPx * 0.12)}px`,
                }}
                className="inline-block font-mono font-bold text-white tabular-nums rounded-lg bg-[#0B2A5B] shadow-2xs"
              >
                {platformLabel}
              </span>
            )}
          </div>

          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.6)}px`, paddingRight: `${cardPadX}px` }}
            className="w-[28%] text-right min-w-0"
          >
            <span
              style={{ fontSize: `${headerStatusPx}px`, lineHeight: 1.15 }}
              className={`inline-flex items-center justify-end whitespace-nowrap max-w-full ${statusBadge.toneClass}`}
            >
              <span>{statusBadge.text}</span>
              {statusBadge.showExtraDelay && (
                <span className="font-bold">
                  {`\u00A0· ${formatDelayedText(train.delayMinutes, lang)}`}
                </span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* 2-Column x 3-Row Fixed 6-Zone Table (Zones 1-3 Left | Zones 4-6 Right) */}
      <div className="flex-1 min-h-0 grid grid-cols-2">
        {renderZoneColumn(leftZones, false)}
        {renderZoneColumn(rightZones, true)}
      </div>

      {/* Flush Table-Aligned Engine Strip (Only keeps Engine indicator on Engine side) */}
      {engineSide && (
        <div
          style={{ height: `${engineBarH}px` }}
          className="shrink-0 border-t-2 border-slate-300 bg-slate-100/85 flex items-stretch"
        >
          {engineSide === "LEFT" ? (
            <>
              <div
                style={{
                  width: `${engineColW}px`,
                  fontSize: `${engineBadgePx}px`,
                  gap: `${Math.max(5, Math.round(engineBadgePx * 0.35))}px`,
                }}
                className="shrink-0 bg-gradient-to-r from-[#091A3A] via-[#0F2C59] to-[#174182] border-r-[3px] border-amber-400 px-2 flex items-center justify-center text-amber-300 font-black tracking-wider uppercase"
              >
                <DirectionArrowIcon
                  direction="left"
                  className="text-amber-300 shrink-0"
                  style={{ width: `${engineArrowW}px`, height: `${engineArrowH}px` }}
                />
                <span>{lang === "HI" ? "इंजन" : "ENGINE"}</span>
              </div>
              <div className="flex-1 min-w-0 px-4 flex items-center">
                <div className="h-[2px] w-full bg-gradient-to-l from-transparent via-slate-300 to-[#0B2A5B]/35 rounded-full" />
              </div>
            </>
          ) : (
            <>
              <div className="flex-1 min-w-0 px-4 flex items-center">
                <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-slate-300 to-[#0B2A5B]/35 rounded-full" />
              </div>
              <div
                style={{
                  width: `${engineColW}px`,
                  fontSize: `${engineBadgePx}px`,
                  gap: `${Math.max(5, Math.round(engineBadgePx * 0.35))}px`,
                }}
                className="shrink-0 bg-gradient-to-r from-[#174182] via-[#0F2C59] to-[#091A3A] border-l-[3px] border-amber-400 px-2 flex items-center justify-center text-amber-300 font-black tracking-wider uppercase"
              >
                <span>{lang === "HI" ? "इंजन" : "ENGINE"}</span>
                <DirectionArrowIcon
                  direction="right"
                  className="text-amber-300 shrink-0"
                  style={{ width: `${engineArrowW}px`, height: `${engineArrowH}px` }}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function DisplayBoard({
  stationCode: stationCodeProp,
  displayKey: displayKeyProp = "",
  initialBoard = null,
  initialError = null,
  initialBuildId,
}: {
  stationCode?: string;
  displayKey?: string;
  initialBoard?: DisplayBoardState | null;
  initialError?: string | null;
  initialBuildId?: string;
}) {
  const routeParams = useParams<{ stationCode?: string }>();
  const displayKey = displayKeyProp.trim();
  const stationCode = stationCodeProp ?? routeParams?.stationCode;
  const baselineBuildIdRef = useRef<string | null>(initialBuildId?.trim() || null);
  const baselineReloadTokenRef = useRef<string | null>(initialBoard?.reloadToken || null);
  const [boardSync, setBoardSync] = useState<{
    board: DisplayBoardState;
    receivedAtMs: number;
  } | null>(() =>
    initialBoard
      ? {
        board: initialBoard,
        receivedAtMs: Date.parse(initialBoard.generatedAt) || 0,
      }
      : null
  );
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [notFoundError, setNotFoundError] = useState<string | null>(initialError);
  const [showKioskHint, setShowKioskHint] = useState(false);
  const [stepState, setStepState] = useState<{ key: string; fallbackIdx: number }>({
    key: "LIST:0:EN",
    fallbackIdx: 0,
  });
  const [maxListRows, setMaxListRows] = useState(6);
  const [viewport, setViewport] = useState<ViewportMetrics>({
    rootW: 1280,
    rootH: 720,
    sectionW: 1200,
    sectionH: 520,
    headH: 52,
    measured: false,
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const tableSectionRef = useRef<HTMLElement>(null);
  const tableHeadRef = useRef<HTMLDivElement>(null);
  const latestBoardRef = useRef<DisplayBoardState | null>(initialBoard);
  const lastBoardSigRef = useRef<string | null>(
    initialBoard ? computeClientBoardSignature(initialBoard) : null
  );
  const stepsRef = useRef<
    Array<{
      key: string;
      phase: "LIST" | "ZONE";
      pageIdx: number;
      lang: Lang;
      durationMs: number;
    }>
  >([]);
  const board = boardSync?.board ?? null;
  const boardReceivedAtMs = boardSync?.receivedAtMs ?? 0;
  const effectiveNowMs = nowMs ?? boardReceivedAtMs;

  const enterFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        return true;
      }
      return Boolean(document.fullscreenElement);
    } catch {
      return false;
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if browser blocks fullscreen without user gesture
    }
  }, []);

  useEffect(() => {
    let cleanupListeners = () => { };
    let hintTimer: ReturnType<typeof setTimeout> | null = null;
    const wantsKioskHint =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("kiosk") === "1";

    const attachGestureFallback = () => {
      if (wantsKioskHint) {
        setShowKioskHint(true);
        hintTimer = setTimeout(() => setShowKioskHint(false), 6000);
      }
      const onFirstInteraction = () => {
        setShowKioskHint(false);
        void enterFullscreen();
        window.removeEventListener("pointerdown", onFirstInteraction, true);
        window.removeEventListener("keydown", onFirstInteraction, true);
      };
      window.addEventListener("pointerdown", onFirstInteraction, true);
      window.addEventListener("keydown", onFirstInteraction, true);
      cleanupListeners = () => {
        window.removeEventListener("pointerdown", onFirstInteraction, true);
        window.removeEventListener("keydown", onFirstInteraction, true);
      };
    };

    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        setShowKioskHint(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);

    void enterFullscreen().then((entered) => {
      if (!entered && !document.fullscreenElement) {
        attachGestureFallback();
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "f" || e.key === "F") {
        setShowKioskHint(false);
        void toggleFullscreen();
      } else if (e.key === "l" || e.key === "L") {
        setStepState((prev) => {
          const curSteps = stepsRef.current;
          if (curSteps.length === 0) return prev;
          const idx = curSteps.findIndex((s) => s.key === prev.key);
          const baseIdx = idx >= 0 ? idx : prev.fallbackIdx;
          const nextIdx = (baseIdx + 1) % curSteps.length;
          return { key: curSteps[nextIdx].key, fallbackIdx: nextIdx };
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      if (hintTimer) clearTimeout(hintTimer);
      cleanupListeners();
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [enterFullscreen, toggleFullscreen]);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, BOARD_TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Strictly lock browser navigation on station kiosk display (no back/forward exit)
  useEffect(() => {
    const lockHistory = () => {
      window.history.pushState(null, "", window.location.href);
    };
    lockHistory();
    window.addEventListener("popstate", lockHistory);
    return () => {
      window.removeEventListener("popstate", lockHistory);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (stationCode) params.set("station", stationCode.toUpperCase());
    if (displayKey) params.set("k", displayKey);
    const qs = params.toString() ? `?${params.toString()}` : "";

    let sseConnected = false;
    let lastUpdatedAtMs = initialBoard ? Date.now() : 0;
    let lastAttemptAtMs = initialBoard ? Date.now() : 0;

    const applyBoard = (data: DisplayBoardState) => {
      if (data.reloadToken) {
        if (!baselineReloadTokenRef.current) {
          baselineReloadTokenRef.current = data.reloadToken;
        } else if (data.reloadToken !== baselineReloadTokenRef.current) {
          window.location.reload();
          return;
        }
      }

      const prevBoard = latestBoardRef.current;
      if (
        data.mode === "LIVE" &&
        data.apiHealth?.status === "ERROR" &&
        data.upcomingTrains.length === 0 &&
        prevBoard &&
        prevBoard.upcomingTrains.length > 0
      ) {
        return;
      }

      const receivedAtMs = Date.now();
      lastUpdatedAtMs = receivedAtMs;
      setNotFoundError(null);

      const nextSig = computeClientBoardSignature(data);
      if (nextSig === lastBoardSigRef.current && prevBoard) {
        return;
      }
      lastBoardSigRef.current = nextSig;
      latestBoardRef.current = data;
      setBoardSync({ board: data, receivedAtMs });
      setNowMs(receivedAtMs);
    };

    const loadBoard = async () => {
      lastAttemptAtMs = Date.now();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8_000);
      try {
        const res = await fetch(apiUrl(`/api/board${qs}`), {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.status === 404) {
          const err = await res.json().catch(() => ({}));
          if (active) {
            setBoardSync(null);
            setNotFoundError(
              err.error ||
              `Station ${stationCode?.toUpperCase()} is not configured`
            );
          }
          return;
        }
        if (res.ok && active) {
          applyBoard((await res.json()) as DisplayBoardState);
        }
      } catch {
        // SSE or next poll will update when backend is available
      } finally {
        clearTimeout(timeoutId);
      }
    };
    if (!initialBoard) {
      void loadBoard();
    }

    const pollId = setInterval(() => {
      const now = Date.now();
      if (lastUpdatedAtMs === 0) {
        if (now - lastAttemptAtMs >= 5_000) {
          void loadBoard();
        }
        return;
      }
      const staleMs = now - lastUpdatedAtMs;
      const sinceAttemptMs = now - lastAttemptAtMs;
      if (
        (!sseConnected && sinceAttemptMs >= BOARD_POLL_DISCONNECTED_MS) ||
        staleMs >= BOARD_POLL_CONNECTED_MS
      ) {
        void loadBoard();
      }
    }, 5_000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadBoard();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const streamParams = new URLSearchParams(params);
    streamParams.set("skipInitial", "1");
    const es = new EventSource(
      apiUrl(`/api/board/stream?${streamParams.toString()}`)
    );
    es.onopen = () => {
      sseConnected = true;
    };
    es.onerror = () => {
      sseConnected = false;
    };
    es.addEventListener("reload", () => {
      window.location.reload();
    });
    es.onmessage = (ev) => {
      sseConnected = true;
      try {
        const parsed = JSON.parse(ev.data) as DisplayBoardState;
        if (active) {
          applyBoard(parsed);
        }
      } catch {
        // Ignore malformed payload
      }
    };

    return () => {
      active = false;
      clearInterval(pollId);
      document.removeEventListener("visibilitychange", onVisibility);
      es.close();
    };
  }, [stationCode, displayKey, initialBoard]);

  // Auto-reload unattended kiosk displays when a new frontend build is deployed
  useEffect(() => {
    let cancelled = false;
    let reloading = false;

    const checkClientVersion = async () => {
      if (cancelled || reloading) return;
      try {
        const res = await fetch(`/board-version?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        const nextId = typeof data?.buildId === "string" ? data.buildId.trim() : "";
        if (!nextId) return;

        if (!baselineBuildIdRef.current) {
          baselineBuildIdRef.current = nextId;
          return;
        }
        if (nextId !== baselineBuildIdRef.current) {
          reloading = true;
          window.location.reload();
        }
      } catch {
        // Ignore transient network errors during container restart
      }
    };

    const intervalId = setInterval(() => {
      void checkClientVersion();
    }, 60_000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void checkClientVersion();
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    if (!baselineBuildIdRef.current) {
      void checkClientVersion();
    }

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, []);

  // Keep screen awake while kiosk display is active (supported Chromium / Android TV browsers)
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    let disposed = false;

    const acquireWakeLock = async () => {
      if (disposed || document.visibilityState !== "visible") return;
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          wakeLock = await nav.wakeLock.request("screen");
        }
      } catch {
        // Ignore if Wake Lock is unsupported or blocked without user gesture
      }
    };

    void acquireWakeLock();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void acquireWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (wakeLock) {
        void wakeLock.release().catch(() => undefined);
      }
    };
  }, []);

  const stationCodeValue = board?.station?.code;
  const stationNameValue = board?.station?.name;

  useEffect(() => {
    if (stationCodeValue && stationNameValue) {
      document.title = `CoachGuide — ${stationNameValue} (${stationCodeValue})`;
    } else if (stationCode) {
      document.title = `CoachGuide — ${stationCode.toUpperCase()}`;
    } else {
      document.title = "CoachGuide — Passenger Information";
    }
  }, [stationCodeValue, stationNameValue, stationCode]);

  useEffect(() => {
    const computeMetrics = () => {
      const rootW = rootRef.current?.clientWidth || window.innerWidth || 1280;
      const rootH = rootRef.current?.clientHeight || window.innerHeight || 720;
      const sectionW = tableSectionRef.current?.clientWidth || Math.round(rootW * 0.94);
      const sectionH = tableSectionRef.current?.clientHeight || Math.round(rootH * 0.78);
      const headH =
        tableHeadRef.current?.getBoundingClientRect().height || Math.round(rootH * 0.075);

      if (sectionH > headH) {
        const bodyAvailPx = Math.max(90, Math.floor(sectionH - headH - 2));
        const minRowPx = Math.max(58, Math.round(rootH * 0.105));
        const nextMaxRows = Math.max(2, Math.floor(bodyAvailPx / minRowPx));
        setMaxListRows((prev) => (prev === nextMaxRows ? prev : nextMaxRows));
      }

      setViewport((prev) =>
        prev.measured &&
        prev.rootW === rootW &&
        prev.rootH === rootH &&
        prev.sectionW === sectionW &&
        prev.sectionH === sectionH &&
        prev.headH === headH
          ? prev
          : { rootW, rootH, sectionW, sectionH, headH, measured: true }
      );
    };

    computeMetrics();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => computeMetrics())
        : null;
    if (ro) {
      if (rootRef.current) ro.observe(rootRef.current);
      if (tableSectionRef.current) ro.observe(tableSectionRef.current);
      if (tableHeadRef.current) ro.observe(tableHeadRef.current);
    }
    window.addEventListener("resize", computeMetrics);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", computeMetrics);
    };
  }, []);

  const allUpcomingTrains = board?.upcomingTrains ?? [];
  const rawListPages = chunkItems(allUpcomingTrains, maxListRows);
  const listPages = rawListPages.length > 0 ? rawListPages : [[]];
  const guidanceTrains = allUpcomingTrains.filter((tr) =>
    canExpandTrainGuidance(tr, board, boardReceivedAtMs, effectiveNowMs)
  );
  const zonePages = chunkItems(guidanceTrains, ZONE_TRAINS_PER_PAGE);

  const listLangMs = Math.max(3, board?.languageIntervalSeconds ?? 8) * 1000;
  const steps: Array<{
    key: string;
    phase: "LIST" | "ZONE";
    pageIdx: number;
    lang: Lang;
    durationMs: number;
  }> = [
    ...listPages.flatMap((_, pageIdx) => [
      {
        key: `LIST:${pageIdx}:EN`,
        phase: "LIST" as const,
        pageIdx,
        lang: "EN" as const,
        durationMs: listLangMs,
      },
      {
        key: `LIST:${pageIdx}:HI`,
        phase: "LIST" as const,
        pageIdx,
        lang: "HI" as const,
        durationMs: listLangMs,
      },
    ]),
    ...zonePages.flatMap((pageTrains, pageIdx) => {
      const zoneId = pageTrains.map((t) => t.trainNo).join(",") || String(pageIdx);
      return [
        {
          key: `ZONE:${zoneId}:EN`,
          phase: "ZONE" as const,
          pageIdx,
          lang: "EN" as const,
          durationMs: ZONE_LANG_STEP_MS,
        },
        {
          key: `ZONE:${zoneId}:HI`,
          phase: "ZONE" as const,
          pageIdx,
          lang: "HI" as const,
          durationMs: ZONE_LANG_STEP_MS,
        },
      ];
    }),
  ];

  const matchedStepIdx = steps.findIndex((s) => s.key === stepState.key);
  const activeStepIdx =
    matchedStepIdx >= 0
      ? matchedStepIdx
      : Math.min(stepState.fallbackIdx, Math.max(0, steps.length - 1));
  const activeStep = steps[activeStepIdx] ?? {
    key: "LIST:0:EN",
    phase: "LIST" as const,
    pageIdx: 0,
    lang: "EN" as const,
    durationMs: listLangMs,
  };
  const lang: Lang = activeStep.lang;

  useEffect(() => {
    stepsRef.current = steps;
  });

  useEffect(() => {
    const id = setTimeout(() => {
      setStepState((prev) => {
        const curSteps = stepsRef.current;
        if (curSteps.length === 0) return prev;
        const curIdx = curSteps.findIndex((s) => s.key === activeStep.key);
        const baseIdx = curIdx >= 0 ? curIdx : prev.fallbackIdx;
        const nextIdx = (baseIdx + 1) % curSteps.length;
        const nextStep = curSteps[nextIdx];
        return nextStep ? { key: nextStep.key, fallbackIdx: nextIdx } : prev;
      });
    }, activeStep.durationMs);
    return () => clearTimeout(id);
  }, [activeStep.key, activeStep.durationMs]);

  const visibleListTrains =
    activeStep.phase === "LIST" ? (listPages[activeStep.pageIdx] ?? []) : [];
  const visibleZoneTrains =
    activeStep.phase === "ZONE" ? (zonePages[activeStep.pageIdx] ?? []) : [];
  const isSparseList = visibleListTrains.length > 0 && visibleListTrains.length <= 2;

  const pageHeaderTitlePx = Math.round(
    Math.max(22, Math.min(viewport.rootW * 0.03, viewport.rootH * 0.048))
  );
  const lastUpdateLabelPx = Math.round(Math.max(11, pageHeaderTitlePx * 0.34));
  const lastUpdateTimePx = Math.round(Math.max(15, pageHeaderTitlePx * 0.56));
  const listHeadTextPx = Math.round(
    Math.max(14, Math.min(viewport.rootW * 0.017, viewport.rootH * 0.026))
  );
  const listBodyAvailH = Math.max(120, viewport.sectionH - viewport.headH - 2);
  const naturalListRowH = Math.floor(listBodyAvailH / Math.max(1, visibleListTrains.length));
  const listRowPx = isSparseList
    ? Math.max(68, Math.min(naturalListRowH, Math.round(listBodyAvailH * 0.24)))
    : Math.max(58, naturalListRowH);
  const listCellPx = Math.round(
    Math.max(
      18,
      Math.min(
        listRowPx * 0.44,
        viewport.sectionW * (isSparseList ? 0.031 : 0.025)
      )
    )
  );
  const listPfPx = Math.round(listCellPx * 0.92);
  const listStatusPx = Math.round(listCellPx * 0.85);
  const footerTextPx = Math.round(
    Math.max(14, Math.min(viewport.rootW * 0.018, viewport.rootH * 0.028))
  );

  const stationLabel = board?.station
    ? lang === "HI"
      ? `${getHindiStationName(board.station)} (${board.station.code})`
      : `${board.station.name.toUpperCase()} (${board.station.code})`
    : stationCode
      ? stationCode.toUpperCase()
      : "—";

  const parsedDataUpdatedMs = board?.dataUpdatedAt ? Date.parse(board.dataUpdatedAt) : NaN;
  const lastUpdatedDisplayMs = Number.isFinite(parsedDataUpdatedMs)
    ? parsedDataUpdatedMs
    : boardReceivedAtMs || null;
  const isFeedStale =
    board?.mode === "LIVE" &&
    (board.apiHealth?.status === "ERROR" ||
      (lastUpdatedDisplayMs !== null &&
        effectiveNowMs > 0 &&
        effectiveNowMs - lastUpdatedDisplayMs > 6 * 60_000));
  const lastUpdatedClock = formatIstClockTime(lastUpdatedDisplayMs);

  if (notFoundError) {
    return (
      <div className="h-dvh w-screen bg-[#F4F6F9] text-slate-900 flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm max-w-md space-y-4">
          <h1 className="text-2xl font-bold text-[#0B2A5B]">
            {notFoundError}
          </h1>
          <p className="text-sm text-slate-600">
            This display screen is locked to station{" "}
            <span className="font-mono font-bold">
              {stationCode?.toUpperCase() || "UNKNOWN"}
            </span>
            . Contact your station administrator if this URL is not active yet.
          </p>
        </div>
      </div>
    );
  }

  if (board && board.displayEnabled === false) {
    return (
      <div
        onDoubleClick={toggleFullscreen}
        className="h-dvh w-screen bg-[#050b14] text-slate-200 flex flex-col items-center justify-center px-8 text-center select-none gap-3"
      >
        <div className="text-[clamp(0.9rem,min(1.7vw,2vh),2.8rem)] font-semibold uppercase tracking-[0.22em] text-amber-400">
          {stationLabel}
        </div>
        <h1 className="text-[clamp(1.5rem,min(3.6vw,4.2vh),5.5rem)] font-semibold tracking-wide text-white">
          {lang === "HI"
            ? "अपडेट शीघ्र ही पुनः शुरू होंगे"
            : "Updates will resume shortly"}
        </h1>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      onDoubleClick={toggleFullscreen}
      className="relative h-dvh w-screen overflow-hidden bg-[#F4F6F9] text-slate-900 flex flex-col px-[clamp(0.75rem,3vw,6rem)] py-[clamp(0.6rem,1.8vh,2.5rem)] gap-[clamp(0.5rem,1.5vh,2rem)] select-none"
    >
      {/* 1. STATION HEADER (CENTERED STATION NAME + CODE) + TOP-RIGHT LAST UPDATED TIME */}
      <header className="shrink-0 rounded-2xl bg-[#0A192F] px-[clamp(1rem,2.4vw,3.5rem)] py-[clamp(0.55rem,1.4vh,2.2rem)] shadow-sm border border-[#1a3357] flex items-center justify-between gap-4">
        <div
          aria-hidden="true"
          className="invisible pointer-events-none select-none shrink-0 flex flex-col items-start justify-center leading-tight"
        >
          <span
            style={{ fontSize: `${lastUpdateLabelPx}px`, lineHeight: 1.15 }}
            className="font-bold uppercase tracking-wider"
          >
            {lang === "HI" ? "अंतिम अपडेट" : "LAST UPDATED"}
          </span>
          <span
            style={{ fontSize: `${lastUpdateTimePx}px`, lineHeight: 1.15 }}
            className="font-mono font-extrabold tabular-nums"
          >
            {lastUpdatedClock}
          </span>
        </div>

        <div className="min-w-0 flex-1 text-center">
          <h1
            style={{ fontSize: `${pageHeaderTitlePx}px`, lineHeight: 1.2 }}
            className="font-extrabold tracking-wide uppercase text-sky-300 truncate"
          >
            {stationLabel}
          </h1>
        </div>

        <div className="shrink-0 text-right flex flex-col items-end justify-center leading-tight">
          <span
            style={{ fontSize: `${lastUpdateLabelPx}px`, lineHeight: 1.15 }}
            className="font-bold uppercase tracking-wider text-slate-300"
          >
            {lang === "HI" ? "अंतिम अपडेट" : "LAST UPDATED"}
          </span>
          <span
            style={{ fontSize: `${lastUpdateTimePx}px`, lineHeight: 1.15 }}
            className={`font-mono font-extrabold tabular-nums ${
              isFeedStale ? "text-amber-300" : "text-white"
            }`}
          >
            {lastUpdatedClock}
          </span>
        </div>
      </header>

      {/* 2. TWO-PHASE MAIN DISPLAY (PHASE 1: TRAIN LIST -> PHASE 2: SINGLE-TRAIN 6-ZONE DISPLAY) */}
      <section
        ref={tableSectionRef}
        className="flex-1 min-h-0 flex flex-col transition-all duration-300"
      >
        {activeStep.phase === "ZONE" && visibleZoneTrains.length > 0 ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <TrainZoneCard
              key={visibleZoneTrains[0].trainNo}
              train={visibleZoneTrains[0]}
              station={board?.station}
              lang={lang}
              viewport={viewport}
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
            <div
              ref={tableHeadRef}
              style={{ fontSize: `${listHeadTextPx}px`, lineHeight: 1.3 }}
              className="shrink-0 bg-slate-100 border-b-2 border-slate-300 text-black font-bold tracking-wider uppercase flex items-center"
            >
              <div className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.75rem,1.75vw,3.4rem)] w-[44%]">
                {lang === "HI" ? "गाड़ी संख्या एवं नाम" : "TRAIN NO. & NAME"}
              </div>
              <div className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.45rem,1.15vw,2.2rem)] w-[15%]">
                {lang === "HI" ? "आ/प्र" : "A/D"}
              </div>
              <div className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.4rem,1.05vw,2rem)] text-center w-[13%]">
                PF
              </div>
              <div className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.75rem,1.75vw,3.4rem)] text-right w-[28%]">
                {lang === "HI" ? "स्थिति" : "STATUS"}
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-start">
              {visibleListTrains.length === 0 ? (
                <div
                  style={{ fontSize: `${Math.round(Math.max(20, viewport.rootW * 0.025))}px` }}
                  className="flex-1 min-h-0 flex items-center justify-center text-center text-slate-600 font-medium px-6"
                >
                  {!board
                    ? lang === "HI"
                      ? "गाड़ियों की जानकारी लोड हो रही है..."
                      : "Loading live train data..."
                    : lang === "HI"
                      ? "कोई आगामी गाड़ी नहीं मिली"
                      : "No upcoming trains found"}
                </div>
              ) : (
                visibleListTrains.map((tr, trainIdx) => {
                  const statusBadge = formatStatusLabel(tr, lang);
                  const platformLabel = formatPlatformBadge(tr.platform, tr.cancelled);
                  const rowBgClass = trainIdx % 2 === 1 ? "bg-slate-50/75" : "bg-white";

                  return (
                    <div
                      key={tr.trainNo}
                      style={{ height: `${listRowPx}px` }}
                      className={`shrink-0 border-b border-slate-200 flex items-center ${rowBgClass}`}
                    >
                      <div className="w-[44%] px-[clamp(0.75rem,1.75vw,3.4rem)] min-w-0">
                        <div className="flex items-center gap-[clamp(0.45rem,1.1vw,2rem)] min-w-0">
                          <span
                            style={{ fontSize: `${listCellPx}px`, lineHeight: 1.2 }}
                            className="font-mono font-extrabold text-[#0B2A5B] tabular-nums shrink-0"
                          >
                            {tr.trainNo}
                          </span>
                          <span
                            style={{ fontSize: `${listCellPx}px`, lineHeight: 1.25 }}
                            className="truncate font-semibold text-black py-0.5"
                          >
                            {lang === "HI" ? getHindiTrainName(tr) : tr.trainName}
                          </span>
                        </div>
                      </div>
                      <div
                        style={{ fontSize: `${listCellPx}px`, lineHeight: 1.2 }}
                        className="w-[15%] font-mono font-bold text-black tabular-nums px-[clamp(0.45rem,1.15vw,2.2rem)] whitespace-nowrap"
                      >
                        {tr.cancelled ? tr.scheduledArrival : tr.expectedArrival}
                      </div>
                      <div className="w-[13%] text-center px-[clamp(0.4rem,1.05vw,2rem)]">
                        {platformLabel === "-" ? (
                          <span
                            style={{ fontSize: `${listCellPx}px`, lineHeight: 1.15 }}
                            className="inline-block font-mono font-bold text-slate-400"
                          >
                            -
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: `${listPfPx}px`,
                              lineHeight: 1.15,
                              paddingLeft: `${Math.round(listPfPx * 0.5)}px`,
                              paddingRight: `${Math.round(listPfPx * 0.5)}px`,
                              paddingTop: `${Math.round(listPfPx * 0.14)}px`,
                              paddingBottom: `${Math.round(listPfPx * 0.14)}px`,
                            }}
                            className="inline-block font-mono font-bold text-white tabular-nums rounded-lg bg-[#0B2A5B]"
                          >
                            {platformLabel}
                          </span>
                        )}
                      </div>
                      <div className="w-[28%] text-right px-[clamp(0.75rem,1.75vw,3.4rem)]">
                        <span
                          style={{ fontSize: `${listStatusPx}px`, lineHeight: 1.2 }}
                          className={`inline-flex items-center justify-end whitespace-nowrap max-w-full ${statusBadge.toneClass}`}
                        >
                          <span>{statusBadge.text}</span>
                          {statusBadge.showExtraDelay && (
                            <span className="font-bold">
                              {`\u00A0· ${formatDelayedText(tr.delayMinutes, lang)}`}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3. CENTERED FOOTER */}
      {(activeStep.phase === "ZONE" || Boolean(board?.announcementText?.trim())) && (
        <footer className="shrink-0 text-center">
          <p
            style={{ fontSize: `${footerTextPx}px`, lineHeight: 1.3 }}
            className="font-medium text-slate-700"
          >
            {board?.announcementText?.trim()
              ? board.announcementText
              : lang === "HI"
                ? "कृपया अपने निर्धारित बोर्डिंग ज़ोन में जाएँ।"
                : "Please proceed to your designated boarding zone."}
          </p>
        </footer>
      )}

      {showKioskHint && (
        <div
          onClick={() => {
            setShowKioskHint(false);
            void enterFullscreen();
          }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#0A192F]/95 border border-sky-400/40 text-sky-200 px-5 py-2 text-sm font-semibold shadow-lg cursor-pointer"
        >
          Click anywhere or press F for Kiosk Fullscreen
        </div>
      )}
    </div>
  );
}
