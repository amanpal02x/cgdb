"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useParams } from "next/navigation";
import { apiUrl } from "@/lib/legacy-api";
import {
  getHindiStationName,
  getHindiTrainName,
  getHindiZoneLabel,
} from "@/lib/hindi-train-name";
import type {
  DisplayBoardState,
  MappedCoach,
  TrainBoardItem,
} from "@/types/legacy-board";

type Lang = "EN" | "HI";

const COACHES_PER_ZONE = 4;
const DEFAULT_GUIDANCE_WINDOW_MIN = 30;
const PAST_EXPECTED_GRACE_MIN = 15;
const ZONE_TRAINS_PER_PAGE = 2;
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

function formatCorridorEndLabel(
  rawLabel: string | undefined,
  fallbackEn: string,
  lang: Lang
): string {
  const cleaned = (rawLabel || fallbackEn)
    .replace(/^(engine\s+towards|towards|to)\s+/i, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();
  const safe =
    !cleaned || /^(up|down|left|right|up side|down side)$/i.test(cleaned)
      ? fallbackEn
      : cleaned;
  return lang === "HI" ? getHindiStationName({ name: safe }) : safe.toUpperCase();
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
}

function SideDirectionCard({
  arrowDirection,
  label,
  isEngine,
  lang,
  sideBoxW,
  sidePadX,
  sidePadY,
  arrowW,
  arrowH,
  labelPx,
  badgePx,
}: {
  arrowDirection: "left" | "right";
  label: string;
  isEngine: boolean;
  lang: Lang;
  sideBoxW: number;
  sidePadX: number;
  sidePadY: number;
  arrowW: number;
  arrowH: number;
  labelPx: number;
  badgePx: number;
}) {
  const keepSingleLine =
    !label.trim().includes(" ") || label.trim().length <= 10;

  return (
    <div className="shrink-0 self-end flex items-center justify-center">
      <div
        style={{ width: `${sideBoxW}px` }}
        className={`rounded-2xl overflow-hidden flex flex-col transition-all ${
          isEngine
            ? "border-2 border-[#0B2A5B] bg-gradient-to-b from-amber-50/60 via-white to-white shadow-md"
            : "border-2 border-slate-300/90 bg-gradient-to-b from-white via-white to-slate-100/80 shadow-xs"
        }`}
      >
        {isEngine ? (
          <div
            style={{
              fontSize: `${badgePx}px`,
              lineHeight: 1.15,
              paddingTop: `${Math.max(4, Math.round(badgePx * 0.34))}px`,
              paddingBottom: `${Math.max(4, Math.round(badgePx * 0.34))}px`,
            }}
            className="bg-gradient-to-r from-[#091A3A] via-[#102E5C] to-[#174182] border-b-2 border-amber-400 text-amber-300 font-black tracking-widest uppercase text-center"
          >
            {lang === "HI" ? "इंजन" : "ENGINE"}
          </div>
        ) : (
          <div className="h-[3px] bg-gradient-to-r from-slate-300 via-slate-400/80 to-slate-300" />
        )}

        <div
          style={{
            paddingLeft: `${sidePadX}px`,
            paddingRight: `${sidePadX}px`,
            paddingTop: `${sidePadY}px`,
            paddingBottom: `${sidePadY}px`,
            gap: `${Math.max(5, Math.round(labelPx * 0.3))}px`,
          }}
          className="flex flex-col items-center justify-center text-center"
        >
          <span
            style={{ fontSize: `${labelPx}px`, lineHeight: 1.15 }}
            className={`font-black tracking-wide uppercase max-w-full ${
              keepSingleLine ? "whitespace-nowrap" : "break-normal"
            } ${isEngine ? "text-[#0B2A5B]" : "text-slate-800"}`}
          >
            {label}
          </span>
          <span
            style={{
              paddingLeft: `${Math.max(8, Math.round(arrowW * 0.28))}px`,
              paddingRight: `${Math.max(8, Math.round(arrowW * 0.28))}px`,
              paddingTop: `${Math.max(3, Math.round(arrowH * 0.18))}px`,
              paddingBottom: `${Math.max(3, Math.round(arrowH * 0.18))}px`,
            }}
            className={`inline-flex items-center justify-center rounded-full ${
              isEngine ? "bg-[#0B2A5B]/10" : "bg-slate-200/75"
            }`}
          >
            <DirectionArrowIcon
              direction={arrowDirection}
              className={isEngine ? "text-[#0B2A5B] shrink-0" : "text-slate-700 shrink-0"}
              style={{ width: `${arrowW}px`, height: `${arrowH}px` }}
            />
          </span>
        </div>
      </div>
    </div>
  );
}

function TrainZoneCard({
  train,
  station,
  lang,
  isSingle,
  viewport,
}: {
  train: TrainBoardItem;
  station: DisplayBoardState["station"] | undefined;
  lang: Lang;
  isSingle: boolean;
  viewport: ViewportMetrics;
}) {
  const coachZones = buildCoachZones(train);
  const leftSideLabel = formatCorridorEndLabel(station?.leftEndLabel, "HWH END", lang);
  const rightSideLabel = formatCorridorEndLabel(station?.rightEndLabel, "BSP END", lang);
  const engineSide = getEngineSide(train, station);
  const statusBadge = formatStatusLabel(train, lang);
  const platformLabel = formatPlatformBadge(train.platform, train.cancelled);

  const totalZones = coachZones.length;
  const useTwoRows = totalZones > 4;
  const gridCols = useTwoRows ? Math.ceil(totalZones / 2) : Math.max(1, totalZones);
  const gridRows = useTwoRows ? 2 : 1;

  const sectionGapPx = Math.round(Math.max(10, viewport.rootH * 0.016));
  const cardH = isSingle
    ? viewport.sectionH
    : Math.max(160, (viewport.sectionH - sectionGapPx) / 2);
  const cardW = Math.max(320, viewport.sectionW);

  const headingRowH = Math.round(
    Math.max(24, Math.min(cardH * (isSingle ? 0.068 : 0.115), viewport.rootH * 0.048))
  );
  const valueRowH = Math.round(
    Math.max(40, Math.min(cardH * (isSingle ? 0.115 : 0.175), viewport.rootH * 0.088))
  );
  const headerH = headingRowH + valueRowH;
  const headingFontPx = Math.round(
    Math.max(13, Math.min(headingRowH * 0.56, cardW * 0.0155))
  );
  const headerMainPx = Math.round(
    Math.max(18, Math.min(valueRowH * 0.52, cardW * 0.025))
  );
  const headerStatusPx = Math.round(Math.max(16, headerMainPx * 0.88));
  const cardPadX = Math.round(Math.max(14, cardW * 0.02));
  const bodyPadY = Math.round(Math.max(10, cardH * 0.032));
  const gridGapPx = Math.round(Math.max(10, Math.min(cardW * 0.013, cardH * 0.03)));

  const sideBoxW = Math.round(
    Math.max(114, Math.min(cardW * 0.138, cardH * (isSingle ? 0.34 : 0.54)))
  );
  const zonesAvailW = Math.max(240, cardW - cardPadX * 2 - sideBoxW * 2 - gridGapPx * 2.5);
  const zonesAvailH = Math.max(96, cardH - headerH - bodyPadY * 2);
  const zoneBoxW = (zonesAvailW - gridGapPx * (gridCols - 1)) / gridCols;
  const zoneBoxH = (zonesAvailH - gridGapPx * (gridRows - 1)) / gridRows;

  const zoneTitlePx = Math.round(
    Math.max(15, Math.min(zoneBoxH * 0.19, zoneBoxW * 0.165))
  );

  const maxCoachChars = Math.max(
    8,
    ...coachZones.map((z) => z.coaches.map((c) => c.label).join(" · ").length)
  );
  const coachTextPx = Math.round(
    Math.max(
      13,
      Math.min(
        zoneBoxH * 0.23,
        zoneBoxW * 0.145,
        (zoneBoxW * 0.86) / (maxCoachChars * 0.50)
      )
    )
  );

  const sidePadX = Math.round(Math.max(10, sideBoxW * 0.08));
  const innerSideW = Math.max(60, sideBoxW - sidePadX * 2 - 4);
  const maxSingleLineTarget = Math.max(
    5,
    ...[leftSideLabel, rightSideLabel].map((s) => {
      const t = s.trim();
      if (!t.includes(" ") || t.length <= 10) return t.length;
      return Math.max(...t.split(/\s+/).map((w) => w.length));
    })
  );
  const sideLabelPx = Math.round(
    Math.max(
      11,
      Math.min(
        sideBoxW * 0.165,
        cardH * (isSingle ? 0.048 : 0.075),
        innerSideW / (maxSingleLineTarget * 0.66)
      )
    )
  );
  const sidePadY = Math.round(Math.max(8, sideLabelPx * 0.42));
  const arrowW = Math.round(Math.max(22, Math.min(sideBoxW * 0.42, sideLabelPx * 1.9)));
  const arrowH = Math.round(arrowW * 0.5);
  const engineBadgePx = Math.round(Math.max(11, sideLabelPx * 0.82));

  return (
    <div className="h-full min-h-0 bg-white border border-slate-200/90 rounded-2xl shadow-sm flex flex-col overflow-hidden">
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
            className="w-[42%] truncate"
          >
            {lang === "HI" ? "गाड़ी संख्या एवं नाम" : "TRAIN NO. & NAME"}
          </div>
          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.5)}px`, paddingRight: `${Math.round(cardPadX * 0.5)}px` }}
            className="w-[17%] truncate"
          >
            {lang === "HI" ? "अपेक्षित समय" : "EXPECTED TIME"}
          </div>
          <div
            style={{ paddingLeft: `${Math.round(cardPadX * 0.4)}px`, paddingRight: `${Math.round(cardPadX * 0.4)}px` }}
            className="w-[13%] text-center truncate"
          >
            {lang === "HI" ? "प्लेटफ़ॉर्म" : "PLATFORM"}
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
          className="bg-white border-b border-slate-200 flex items-center"
        >
          <div
            style={{ paddingLeft: `${cardPadX}px`, paddingRight: `${Math.round(cardPadX * 0.6)}px` }}
            className="w-[42%] min-w-0 flex items-center gap-[clamp(0.45rem,1vw,1.75rem)]"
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
            className="w-[17%] font-mono font-extrabold text-black tabular-nums whitespace-nowrap"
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

      {/* Left Direction Card + Zones Grid (3x2 for 5-6 Zones) + Right Direction Card */}
      <div
        style={{
          paddingLeft: `${cardPadX}px`,
          paddingRight: `${cardPadX}px`,
          paddingTop: `${bodyPadY}px`,
          paddingBottom: `${bodyPadY}px`,
          gap: `${Math.round(gridGapPx * 1.2)}px`,
        }}
        className="flex-1 min-h-0 flex items-stretch"
      >
        <SideDirectionCard
          arrowDirection="left"
          label={leftSideLabel}
          isEngine={engineSide === "LEFT"}
          lang={lang}
          sideBoxW={sideBoxW}
          sidePadX={sidePadX}
          sidePadY={sidePadY}
          arrowW={arrowW}
          arrowH={arrowH}
          labelPx={sideLabelPx}
          badgePx={engineBadgePx}
        />

        <div
          className={`flex-1 min-w-0 min-h-0 grid ${
            useTwoRows ? "grid-rows-2" : "grid-rows-1"
          }`}
          style={{
            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            gap: `${gridGapPx}px`,
          }}
        >
          {coachZones.map((zone) => (
            <div
              key={zone.zoneNumber}
              className="min-h-0 min-w-0 bg-white border-2 border-[#0B2A5B]/20 rounded-2xl overflow-hidden shadow-xs flex flex-col"
            >
              <div className="flex-[0.62] min-h-0 bg-gradient-to-r from-[#091A3A] via-[#102E5C] to-[#174182] px-3 flex items-center justify-center text-center border-b-[3px] border-amber-400">
                <span
                  style={{ fontSize: `${zoneTitlePx}px`, lineHeight: 1.15 }}
                  className="font-black tracking-wider uppercase text-white truncate drop-shadow-sm"
                >
                  {lang === "HI" ? `ज़ोन-${zone.zoneNumber}` : `ZONE-${zone.zoneNumber}`}
                </span>
              </div>

              <div className="flex-[1.18] min-h-0 bg-gradient-to-b from-white via-white to-slate-50 px-3 flex items-center justify-center overflow-hidden">
                <div
                  style={{ fontSize: `${coachTextPx}px`, lineHeight: 1.15 }}
                  className="flex items-center justify-center flex-nowrap whitespace-nowrap gap-[0.3em] font-extrabold tracking-tight text-slate-900"
                >
                  {zone.coaches.map((coach, idx) => (
                    <span
                      key={`${zone.zoneNumber}-${coach.label}-${idx}`}
                      className="inline-flex items-center gap-[0.3em] shrink-0"
                    >
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-sky-600/75 font-bold">
                          ·
                        </span>
                      )}
                      <span>{coach.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        <SideDirectionCard
          arrowDirection="right"
          label={rightSideLabel}
          isEngine={engineSide === "RIGHT"}
          lang={lang}
          sideBoxW={sideBoxW}
          sidePadX={sidePadX}
          sidePadY={sidePadY}
          arrowW={arrowW}
          arrowH={arrowH}
          labelPx={sideLabelPx}
          badgePx={engineBadgePx}
        />
      </div>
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
  const [stepIndex, setStepIndex] = useState(0);
  const [maxListRows, setMaxListRows] = useState(6);
  const [viewport, setViewport] = useState<ViewportMetrics>({
    rootW: 1280,
    rootH: 720,
    sectionW: 1200,
    sectionH: 520,
    headH: 52,
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const tableSectionRef = useRef<HTMLElement>(null);
  const tableHeadRef = useRef<HTMLDivElement>(null);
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

    const attachGestureFallback = () => {
      const onFirstInteraction = () => {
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

    void enterFullscreen().then((entered) => {
      if (!entered && !document.fullscreenElement) {
        attachGestureFallback();
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "f" || e.key === "F") {
        void toggleFullscreen();
      } else if (e.key === "l" || e.key === "L") {
        setStepIndex((prev) => prev ^ 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cleanupListeners();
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
      const receivedAtMs = Date.now();
      lastUpdatedAtMs = receivedAtMs;
      setNotFoundError(null);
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
        prev.rootW === rootW &&
        prev.rootH === rootH &&
        prev.sectionW === sectionW &&
        prev.sectionH === sectionH &&
        prev.headH === headH
          ? prev
          : { rootW, rootH, sectionW, sectionH, headH }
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
    phase: "LIST" | "ZONE";
    pageIdx: number;
    lang: Lang;
    durationMs: number;
  }> = [
    ...listPages.flatMap((_, pageIdx) => [
      { phase: "LIST" as const, pageIdx, lang: "EN" as const, durationMs: listLangMs },
      { phase: "LIST" as const, pageIdx, lang: "HI" as const, durationMs: listLangMs },
    ]),
    ...zonePages.flatMap((_, pageIdx) => [
      {
        phase: "ZONE" as const,
        pageIdx,
        lang: "EN" as const,
        durationMs: ZONE_LANG_STEP_MS,
      },
      {
        phase: "ZONE" as const,
        pageIdx,
        lang: "HI" as const,
        durationMs: ZONE_LANG_STEP_MS,
      },
    ]),
  ];

  const totalSteps = Math.max(1, steps.length);
  const activeStep = steps[stepIndex % totalSteps];
  const lang: Lang = activeStep.lang;

  useEffect(() => {
    const id = setTimeout(() => {
      setStepIndex((prev) => (prev + 1) % totalSteps);
    }, activeStep.durationMs);
    return () => clearTimeout(id);
  }, [stepIndex, activeStep.durationMs, totalSteps]);

  const visibleListTrains =
    activeStep.phase === "LIST" ? (listPages[activeStep.pageIdx] ?? []) : [];
  const visibleZoneTrains =
    activeStep.phase === "ZONE" ? (zonePages[activeStep.pageIdx] ?? []) : [];
  const isSparseList = visibleListTrains.length > 0 && visibleListTrains.length <= 2;

  const pageHeaderTitlePx = Math.round(
    Math.max(20, Math.min(viewport.rootW * 0.032, viewport.rootH * 0.05))
  );
  const pageHeaderSubPx = Math.round(
    Math.max(14, Math.min(viewport.rootW * 0.019, viewport.rootH * 0.03))
  );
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
      {/* 1. OFFICIAL DASHBOARD-THEMED HEADER (AUTO-ALTERNATING EN / HI) */}
      <header className="shrink-0 rounded-2xl bg-[#0A192F] px-[clamp(0.75rem,2vw,3.5rem)] py-[clamp(0.6rem,1.6vh,2.6rem)] text-center shadow-sm border border-[#1a3357]">
        <h1
          style={{ fontSize: `${pageHeaderTitlePx}px`, lineHeight: 1.2 }}
          className="font-bold tracking-wide text-white"
        >
          {lang === "HI"
            ? "यात्री सूचना एवं कोच मार्गदर्शन"
            : "PASSENGER INFORMATION & COACH GUIDANCE"}
        </h1>
        <div
          style={{ fontSize: `${pageHeaderSubPx}px`, lineHeight: 1.3 }}
          className="mt-[clamp(0.2rem,0.5vh,0.85rem)] flex items-center justify-center gap-2 tracking-[0.1em] uppercase"
        >
          <span className="font-bold text-sky-300">{stationLabel}</span>
          <span className="text-slate-500">·</span>
          <span className="font-medium text-slate-200">
            {lang === "HI"
              ? getHindiZoneLabel(board?.station.zoneCode)
              : board?.station.zoneCode || "COACHGUIDE CENTRAL"}
          </span>
        </div>
      </header>

      {/* 2. TWO-PHASE MAIN DISPLAY (PHASE 1: FULL-HEIGHT TRAIN LIST -> PHASE 2: SEPARATE ZONE SCREENS) */}
      <section
        ref={tableSectionRef}
        className="flex-1 min-h-0 flex flex-col transition-all duration-300"
      >
        {activeStep.phase === "ZONE" && visibleZoneTrains.length > 0 ? (
          <div
            style={{ gap: `${Math.round(Math.max(10, viewport.rootH * 0.016))}px` }}
            className={`flex-1 min-h-0 grid ${
              visibleZoneTrains.length === 1 ? "grid-rows-1" : "grid-rows-2"
            }`}
          >
            {visibleZoneTrains.map((tr) => (
              <TrainZoneCard
                key={tr.trainNo}
                train={tr}
                station={board?.station}
                lang={lang}
                isSingle={visibleZoneTrains.length === 1}
                viewport={viewport}
              />
            ))}
          </div>
        ) : (
          <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
            <div
              ref={tableHeadRef}
              style={{ fontSize: `${listHeadTextPx}px`, lineHeight: 1.3 }}
              className="shrink-0 bg-slate-100 border-b-2 border-slate-300 text-black font-bold tracking-wider uppercase flex items-center"
            >
              <div className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.75rem,1.75vw,3.4rem)] w-[42%]">
                {lang === "HI" ? "गाड़ी संख्या एवं नाम" : "TRAIN NO. & NAME"}
              </div>
              <div className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.45rem,1.15vw,2.2rem)] w-[17%]">
                {lang === "HI" ? "अपेक्षित समय" : "EXPECTED TIME"}
              </div>
              <div className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.4rem,1.05vw,2rem)] text-center w-[13%]">
                {lang === "HI" ? "प्लेटफ़ॉर्म" : "PLATFORM"}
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
                      <div className="w-[42%] px-[clamp(0.75rem,1.75vw,3.4rem)] min-w-0">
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
                        className="w-[17%] font-mono font-bold text-black tabular-nums px-[clamp(0.45rem,1.15vw,2.2rem)] whitespace-nowrap"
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
    </div>
  );
}
