"use client";

import { useCallback, useEffect, useState } from "react";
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
const GUIDANCE_WINDOW_MIN = 30;
const PAST_EXPECTED_GRACE_MIN = 15;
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
  if (train.liveStatus === "DEPARTED" || train.stage === "DEPARTED") {
    return false;
  }
  if (train.liveStatus === "ARRIVED") return true;

  const liveEta = getLiveEtaMinutes(train, board, boardReceivedAtMs, nowMs);
  if (liveEta === null) return false;
  return liveEta <= GUIDANCE_WINDOW_MIN && liveEta >= -PAST_EXPECTED_GRACE_MIN;
}

function getEligibleGuidanceTrains(
  board: DisplayBoardState | null,
  boardReceivedAtMs: number,
  nowMs: number
): TrainBoardItem[] {
  if (!board) return [];
  const merged: TrainBoardItem[] = [];
  const seen = new Set<string>();
  for (const train of [...board.priorityTrains, ...board.upcomingTrains]) {
    const key = train.trainNo.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (shouldShowCoachGuidance(train, board, boardReceivedAtMs, nowMs)) {
      merged.push(train);
    }
  }
  return merged;
}

function isEngineCoach(coach: MappedCoach): boolean {
  return (
    coach.category === "ENGINE" ||
    /^(ENG|ENGINE|LOCO)$/i.test(coach.label.trim())
  );
}

/**
 * Group non-engine coaches into sequential zones of 4 coaches each
 * (with any remaining coaches placed in the tail zone), aligned left-to-right
 * with physical platform zones (UP: engine on left, DOWN: engine on right).
 */
function buildCoachZones(
  train: TrainBoardItem
): { zoneNumber: number; coaches: MappedCoach[] }[] {
  const rawCoaches =
    train.mappedCoaches && train.mappedCoaches.length > 0
      ? train.mappedCoaches
      : train.zones.flatMap((z) => z.coaches);

  const engineFirstCoaches =
    rawCoaches.length > 1 &&
    isEngineCoach(rawCoaches[rawCoaches.length - 1]) &&
    !isEngineCoach(rawCoaches[0])
      ? [...rawCoaches].reverse()
      : rawCoaches;

  const passengerCoaches = engineFirstCoaches.filter((c) => !isEngineCoach(c));
  const totalCoaches = passengerCoaches.length;
  if (totalCoaches === 0) return [];

  const totalZones = Math.ceil(totalCoaches / COACHES_PER_ZONE);
  const chunks = Array.from({ length: totalZones }, (_, i) =>
    passengerCoaches.slice(i * COACHES_PER_ZONE, (i + 1) * COACHES_PER_ZONE)
  ).filter((chunk) => chunk.length > 0);

  const orientedChunks =
    train.direction === "DOWN"
      ? [...chunks].reverse().map((chunk) => [...chunk].reverse())
      : chunks;

  return orientedChunks.map((coaches, idx) => ({
    zoneNumber: idx + 1,
    coaches,
  }));
}

function formatTowardsStation(
  rawLabel: string | undefined,
  lang: Lang
): string | null {
  const cleaned = (rawLabel ?? "")
    .replace(/^(engine\s+towards|towards|to)\s+/i, "")
    .trim();
  if (!cleaned || /^(up|down|left|right)$/i.test(cleaned)) {
    return null;
  }
  return lang === "HI"
    ? getHindiStationName({ name: cleaned })
    : cleaned.toUpperCase();
}

function getDestinationLabel(
  train: TrainBoardItem,
  station: DisplayBoardState["station"] | undefined,
  lang: Lang
): string {
  if (train.destName || train.dest) {
    return lang === "HI"
      ? getHindiStationName({
          code: train.dest,
          name: train.destName || train.dest,
        })
      : (train.destName || train.dest).toUpperCase();
  }
  const towards =
    train.direction === "UP"
      ? formatTowardsStation(station?.upTowardsLabel, lang)
      : train.direction === "DOWN"
        ? formatTowardsStation(station?.downTowardsLabel, lang)
        : null;
  if (towards) return towards;
  if (train.engineSideLabel?.trim()) {
    return train.engineSideLabel.trim().toUpperCase();
  }
  return lang === "HI" ? "आगे की दिशा" : "FORWARD";
}

function getDirectionArrowLabel(
  train: TrainBoardItem,
  station: DisplayBoardState["station"] | undefined,
  lang: Lang
): string {
  const cleanName = (raw?: string) =>
    (raw || "").replace(/\s*\([^)]*\)\s*$/, "").trim();

  if (train.destName || train.dest) {
    const cleanedDest = cleanName(train.destName || train.dest) || train.dest;
    return lang === "HI"
      ? getHindiStationName({
          code: train.dest,
          name: cleanedDest,
        })
      : cleanedDest.toUpperCase();
  }

  const towards =
    train.direction === "UP"
      ? formatTowardsStation(station?.upTowardsLabel, lang)
      : train.direction === "DOWN"
        ? formatTowardsStation(station?.downTowardsLabel, lang)
        : null;
  if (towards) return cleanName(towards) || towards;
  return cleanName(getDestinationLabel(train, station, lang));
}

function getOriginLabel(train: TrainBoardItem, lang: Lang): string | null {
  if (!train.sourceName && !train.source) return null;
  return lang === "HI"
    ? getHindiStationName({
        code: train.source,
        name: train.sourceName || train.source,
      })
    : (train.sourceName || train.source).toUpperCase();
}

function DirectionArrowIcon({
  direction,
  className,
}: {
  direction: "left" | "right";
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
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
  const greenOnTimeStatusTone =
    "bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold";
  const amberDepartedStatusTone =
    "bg-amber-100 text-amber-800 border border-amber-300 font-bold";
  const redDelayedStatusTone =
    "bg-red-100 text-red-700 border border-red-300 font-bold";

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

const MAX_VISIBLE_PRIORITY_TRAINS = 3;

function TrainGuidanceCard({
  train,
  station,
  lang,
  multiTrainCount,
}: {
  train: TrainBoardItem;
  station: DisplayBoardState["station"] | undefined;
  lang: Lang;
  multiTrainCount: number;
}) {
  const coachZones = buildCoachZones(train);
  const destinationLabel = getDestinationLabel(train, station, lang);
  const arrowLabel = getDirectionArrowLabel(train, station, lang);
  const originLabel = getOriginLabel(train, lang);
  const isDown = train.direction === "DOWN";
  const isDense = multiTrainCount >= 3;
  const isMulti = multiTrainCount >= 2;

  const arrowSign = (
    <div className="shrink-0 w-[clamp(6.25rem,10vw,10rem)] rounded-xl border border-[#0B2A5B]/25 bg-gradient-to-b from-slate-50 to-slate-100/90 px-2 py-1 flex flex-col items-center justify-center text-center gap-0.5 shadow-sm">
      <DirectionArrowIcon
        direction={isDown ? "right" : "left"}
        className="w-[clamp(1.75rem,2.8vw,2.6rem)] h-[clamp(0.95rem,1.8vh,1.4rem)] text-[#0B2A5B] shrink-0"
      />
      <span className="text-[clamp(0.68rem,1.25vh,0.9rem)] font-extrabold tracking-wide uppercase text-[#0B2A5B] leading-[1.4] py-0.5 truncate max-w-full">
        {arrowLabel}
      </span>
    </div>
  );

  const stripHeightClass = isDense
    ? "h-[clamp(3.7rem,7.8vh,4.75rem)]"
    : isMulti
      ? "h-[clamp(4.15rem,8.8vh,5.35rem)]"
      : "h-[clamp(4.6rem,10.2vh,6.1rem)]";

  const headerSizeClass = isDense
    ? "text-[clamp(1rem,2.1vh,1.45rem)]"
    : isMulti
      ? "text-[clamp(1.15rem,2.4vh,1.75rem)]"
      : "text-[clamp(1.35rem,3vh,2.25rem)]";

  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm px-[clamp(0.75rem,1.5vw,1.5rem)] py-[clamp(0.45rem,0.9vh,0.85rem)] flex flex-col gap-[clamp(0.35rem,0.75vh,0.6rem)]">
      {/* Train Summary Header: Train No (Left), Details (Center), Platform (Right) */}
      <div className="flex items-center justify-between gap-4">
        <span
          className={`shrink-0 inline-flex items-center gap-2 font-black tracking-wide leading-[1.35] py-0.5 ${headerSizeClass}`}
        >
          <span className="text-black">
            {lang === "HI" ? "गाड़ी सं." : "TRAIN NO."}
          </span>
          <span className="font-mono font-black text-[#0B2A5B] tabular-nums [-webkit-text-stroke:0.022em_currentColor]">
            {train.trainNo}
          </span>
        </span>

        <p
          className={`flex-1 min-w-0 flex items-center justify-center gap-2 text-center font-black text-black leading-[1.45] ${headerSizeClass}`}
        >
          <span className="truncate py-1">
            {lang === "HI"
              ? `${getHindiTrainName(train)} · अपेक्षित ${train.expectedArrival}`
              : `${train.trainName} · Expected ${train.expectedArrival}`}
            {originLabel && destinationLabel && (
              <span className="ml-2 text-slate-600 font-bold">
                · {originLabel} → {destinationLabel}
              </span>
            )}
          </span>
          {train.liveStatus === "ARRIVED" && (
            <span
              className={`shrink-0 inline-block rounded-lg border px-2.5 py-0.5 text-[clamp(0.75rem,1.5vh,1.05rem)] font-bold leading-tight ${
                train.delayMinutes > 0
                  ? "bg-red-100 border-red-300 text-red-700"
                  : "bg-emerald-100 border-emerald-300 text-emerald-800"
              }`}
            >
              {lang === "HI" ? "आगमन" : "Arrived"}
            </span>
          )}
          {train.delayMinutes > 0 && (
            <span className="shrink-0 inline-block rounded-lg bg-red-100 border border-red-300 px-2.5 py-0.5 text-[clamp(0.75rem,1.5vh,1.05rem)] text-red-700 font-bold leading-tight">
              {formatDelayedText(train.delayMinutes, lang)}
            </span>
          )}
        </p>

        <span
          className={`shrink-0 inline-flex items-center gap-2 text-right font-black text-black tracking-wide leading-[1.35] py-0.5 ${headerSizeClass}`}
        >
          <span>{lang === "HI" ? "प्लेटफ़ॉर्म" : "PLATFORM"}</span>
          <span className="inline-flex items-center justify-center font-mono font-bold text-white tabular-nums rounded-lg bg-[#0B2A5B] px-3 py-1 leading-[1.2]">
            {train.platform.padStart(2, "0")}
          </span>
        </span>
      </div>

      {/* Sleek Horizontal Rectangular Direction Arrow + Zones Strip */}
      {train.coachSource === "UNAVAILABLE" ||
      train.direction === "UNKNOWN" ||
      coachZones.length === 0 ? (
        <div
          className={`${stripHeightClass} rounded-xl bg-slate-50 border border-slate-200 px-4 flex items-center justify-center text-center text-slate-700 font-semibold text-[clamp(0.85rem,1.65vh,1.15rem)]`}
        >
          {train.direction === "UNKNOWN"
            ? lang === "HI"
              ? `गाड़ी ${train.trainNo} की दिशा सत्यापित नहीं है`
              : `Direction unverified for Train ${train.trainNo}`
            : lang === "HI"
              ? `गाड़ी ${train.trainNo} का कोच क्रम उपलब्ध नहीं है`
              : `Coach sequence not available for Train ${train.trainNo}`}
        </div>
      ) : (
        <div
          className={`${stripHeightClass} w-full flex items-stretch gap-[clamp(0.35rem,0.75vw,0.75rem)]`}
        >
          {/* UP Direction Arrow Sign (Left) */}
          {!isDown && arrowSign}

          {/* All Rectangular Zones in One Line */}
          <div
            className="flex-1 min-w-0 grid gap-[clamp(0.3rem,0.65vw,0.65rem)]"
            style={{
              gridTemplateColumns: `repeat(${coachZones.length}, minmax(0, 1fr))`,
            }}
          >
            {coachZones.map((zone) => (
              <div
                key={zone.zoneNumber}
                className="min-h-0 min-w-0 bg-white border border-[#0B2A5B]/25 rounded-xl overflow-hidden shadow-sm flex flex-col"
              >
                {/* Highlighted Zone Banner */}
                <div className="flex-[1.2] min-h-0 bg-gradient-to-r from-[#0A192F] via-[#102E5C] to-[#17407D] px-1.5 flex items-center justify-center text-center border-b-2 border-amber-400">
                  <span
                    className={`font-black tracking-wider uppercase text-white leading-[1.4] py-0.5 truncate drop-shadow-sm ${
                      coachZones.length >= 9
                        ? "text-[clamp(0.72rem,1.05vw,1.1rem)]"
                        : coachZones.length >= 7
                          ? "text-[clamp(0.85rem,1.35vw,1.3rem)]"
                          : coachZones.length >= 5
                            ? "text-[clamp(0.95rem,1.55vw,1.5rem)]"
                            : isDense
                              ? "text-[clamp(0.95rem,1.8vh,1.45rem)]"
                              : "text-[clamp(1.05rem,2.1vh,1.7rem)]"
                    }`}
                  >
                    {lang === "HI"
                      ? `ज़ोन-${zone.zoneNumber}`
                      : `ZONE-${zone.zoneNumber}`}
                  </span>
                </div>

                {/* Coaches in One Line */}
                <div
                  className={`flex-1 min-h-0 bg-gradient-to-b from-white to-slate-50 px-1.5 flex items-center justify-center flex-nowrap whitespace-nowrap gap-[clamp(0.1rem,0.25vw,0.32rem)] font-bold tracking-tight text-slate-800 leading-none overflow-hidden ${
                    coachZones.length >= 9
                      ? "text-[clamp(0.55rem,0.75vw,0.88rem)]"
                      : coachZones.length >= 7
                        ? "text-[clamp(0.65rem,0.9vw,1rem)]"
                        : coachZones.length >= 5
                          ? "text-[clamp(0.72rem,1.08vw,1.15rem)]"
                          : isDense
                            ? "text-[clamp(0.75rem,1.15vw,1.2rem)]"
                            : "text-[clamp(0.8rem,1.3vw,1.35rem)]"
                  }`}
                >
                  {zone.coaches.map((coach, idx) => (
                    <span
                      key={`${zone.zoneNumber}-${coach.label}-${idx}`}
                      className="inline-flex items-center gap-[clamp(0.1rem,0.25vw,0.32rem)] shrink-0"
                    >
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className="text-sky-600/60 font-bold"
                        >
                          ·
                        </span>
                      )}
                      <span>{coach.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* DOWN Direction Arrow Sign (Right) */}
          {isDown && arrowSign}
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
}: {
  stationCode?: string;
  displayKey?: string;
  initialBoard?: DisplayBoardState | null;
  initialError?: string | null;
}) {
  const routeParams = useParams<{ stationCode?: string }>();
  const displayKey = displayKeyProp.trim();
  const stationCode = stationCodeProp ?? routeParams?.stationCode;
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
  const [activeIdx, setActiveIdx] = useState(0);
  const [lang, setLang] = useState<Lang>("EN");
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
    let cleanupListeners = () => {};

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
        setLang((prev) => (prev === "EN" ? "HI" : "EN"));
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

    const applyBoard = (data: DisplayBoardState) => {
      const receivedAtMs = Date.now();
      lastUpdatedAtMs = receivedAtMs;
      setNotFoundError(null);
      setBoardSync({ board: data, receivedAtMs });
      setNowMs(receivedAtMs);
    };

    const loadBoard = async () => {
      try {
        const res = await fetch(apiUrl(`/api/board${qs}`), {
          cache: "no-store",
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
      }
    };
    if (!initialBoard) {
      void loadBoard();
    }

    const pollId = setInterval(() => {
      const staleMs = Date.now() - lastUpdatedAtMs;
      if (!sseConnected || staleMs >= BOARD_POLL_CONNECTED_MS) {
        void loadBoard();
      }
    }, BOARD_POLL_DISCONNECTED_MS);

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

  const langIntervalSec = Math.max(3, board?.languageIntervalSeconds ?? 8);
  useEffect(() => {
    const id = setInterval(() => {
      setLang((prev) => (prev === "EN" ? "HI" : "EN"));
    }, langIntervalSec * 1000);
    return () => clearInterval(id);
  }, [langIntervalSec]);

  const allPriorityTrains = getEligibleGuidanceTrains(
    board,
    boardReceivedAtMs,
    effectiveNowMs
  );
  const priorityPageCount = Math.max(
    1,
    Math.ceil(allPriorityTrains.length / MAX_VISIBLE_PRIORITY_TRAINS)
  );
  const rotationSec = board?.rotationSeconds ?? 12;

  useEffect(() => {
    if (priorityPageCount <= 1) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % priorityPageCount);
    }, rotationSec * 1000);
    return () => clearInterval(id);
  }, [priorityPageCount, rotationSec]);

  const currentPage = activeIdx % priorityPageCount;
  const visiblePriorityTrains = allPriorityTrains.slice(
    currentPage * MAX_VISIBLE_PRIORITY_TRAINS,
    (currentPage + 1) * MAX_VISIBLE_PRIORITY_TRAINS
  );
  const hasPriorityTrains = visiblePriorityTrains.length > 0;
  const isMultiPriority = visiblePriorityTrains.length >= 2;
  const visibleTrains =
    board?.upcomingTrains.slice(0, isMultiPriority ? 4 : 5) ?? [];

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
        <div className="text-[clamp(0.85rem,1.6vh,1.1rem)] font-semibold uppercase tracking-[0.22em] text-amber-400">
          {stationLabel}
        </div>
        <h1 className="text-[clamp(1.5rem,3.6vh,2.75rem)] font-semibold tracking-wide text-white">
          {lang === "HI"
            ? "अपडेट शीघ्र ही पुनः शुरू होंगे"
            : "Updates will resume shortly"}
        </h1>
      </div>
    );
  }

  return (
    <div
      onDoubleClick={toggleFullscreen}
      className="relative h-dvh w-screen overflow-hidden bg-[#F4F6F9] text-slate-900 flex flex-col px-[clamp(1.25rem,4vw,5rem)] py-[clamp(0.75rem,2vh,1.5rem)] gap-[clamp(0.6rem,1.5vh,1.25rem)] select-none"
    >
      {/* 1. OFFICIAL DASHBOARD-THEMED HEADER (AUTO-ALTERNATING EN / HI) */}
      <header className="shrink-0 rounded-2xl bg-[#0A192F] px-6 py-[clamp(0.75rem,1.8vh,1.25rem)] text-center shadow-sm border border-[#1a3357]">
        <h1 className="text-[clamp(1.35rem,3vh,2.35rem)] font-bold tracking-wide text-white leading-[1.35]">
          {lang === "HI"
            ? "यात्री सूचना एवं कोच मार्गदर्शन"
            : "PASSENGER INFORMATION & COACH GUIDANCE"}
        </h1>
        <div className="mt-1 flex items-center justify-center gap-2.5 text-[clamp(0.85rem,1.65vh,1.15rem)] tracking-[0.12em] uppercase leading-[1.4]">
          <span className="font-bold text-sky-300">{stationLabel}</span>
          <span className="text-slate-500">·</span>
          <span className="font-medium text-slate-200">
            {lang === "HI"
              ? getHindiZoneLabel(board?.station.zoneCode)
              : board?.station.zoneCode || "COACHGUIDE CENTRAL"}
          </span>
        </div>
      </header>

      {/* 2. CLEAN 4-COLUMN UPCOMING TRAINS TABLE */}
      <section
        className={
          hasPriorityTrains
            ? "shrink-0 transition-all duration-300"
            : "flex-1 min-h-0 flex flex-col transition-all duration-300"
        }
      >
        <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <table
            className={
              hasPriorityTrains
                ? "w-full border-collapse text-left"
                : "w-full h-full border-collapse text-left"
            }
          >
            <thead>
              <tr
                className={`bg-slate-100 border-b-2 border-slate-300 text-black font-bold tracking-wider uppercase leading-[1.45] ${
                  hasPriorityTrains
                    ? "text-[clamp(0.8rem,1.55vh,1.08rem)]"
                    : "text-[clamp(1rem,2.2vh,1.5rem)]"
                }`}
              >
                <th
                  className={
                    hasPriorityTrains
                      ? "py-2 px-5 font-bold w-[44%]"
                      : "py-4 px-6 font-bold w-[44%]"
                  }
                >
                  {lang === "HI" ? "गाड़ी संख्या एवं नाम" : "TRAIN NO. & NAME"}
                </th>
                <th
                  className={
                    hasPriorityTrains
                      ? "py-2 px-4 font-bold w-[18%]"
                      : "py-4 px-4 font-bold w-[18%]"
                  }
                >
                  {lang === "HI" ? "अपेक्षित समय" : "EXPECTED TIME"}
                </th>
                <th
                  className={
                    hasPriorityTrains
                      ? "py-2 px-4 font-bold text-center w-[14%]"
                      : "py-4 px-4 font-bold text-center w-[14%]"
                  }
                >
                  {lang === "HI" ? "प्लेटफ़ॉर्म" : "PLATFORM"}
                </th>
                <th
                  className={
                    hasPriorityTrains
                      ? "py-2 px-5 font-bold text-right w-[24%]"
                      : "py-4 px-6 font-bold text-right w-[24%]"
                  }
                >
                  {lang === "HI" ? "स्थिति" : "STATUS"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleTrains.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className={`text-center text-slate-600 font-medium ${
                      hasPriorityTrains
                        ? "py-4 text-base"
                        : "py-14 text-[clamp(1.1rem,2.3vh,1.55rem)]"
                    }`}
                  >
                    {!board
                      ? lang === "HI"
                        ? "गाड़ियों की जानकारी लोड हो रही है..."
                        : "Loading live train data..."
                      : board.apiHealth.status === "ERROR"
                        ? `RailKit API: ${board.apiHealth.lastError}`
                        : lang === "HI"
                          ? "कोई आगामी गाड़ी नहीं मिली"
                          : "No upcoming trains found"}
                  </td>
                </tr>
              ) : (
                visibleTrains.map((tr) => {
                  const statusBadge = formatStatusLabel(tr, lang);
                  const rowPad = isMultiPriority
                    ? "py-[clamp(0.25rem,0.55vh,0.45rem)]"
                    : hasPriorityTrains
                      ? "py-[clamp(0.35rem,0.8vh,0.6rem)]"
                      : "py-[clamp(0.75rem,2vh,1.35rem)]";
                  return (
                    <tr
                      key={tr.trainNo}
                      className="bg-white even:bg-slate-50/75"
                    >
                      <td
                        className={`${rowPad} ${
                          hasPriorityTrains ? "px-5" : "px-6"
                        }`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span
                            className={`font-mono font-extrabold text-[#0B2A5B] tabular-nums leading-[1.35] shrink-0 ${
                              isMultiPriority
                                ? "text-[clamp(1rem,2vh,1.4rem)]"
                                : hasPriorityTrains
                                  ? "text-[clamp(1.1rem,2.2vh,1.55rem)]"
                                  : "text-[clamp(1.4rem,3.3vh,2.35rem)]"
                            }`}
                          >
                            {tr.trainNo}
                          </span>
                          <span
                            className={`truncate font-semibold text-black leading-[1.4] py-0.5 ${
                              isMultiPriority
                                ? "text-[clamp(0.95rem,1.85vh,1.3rem)]"
                                : hasPriorityTrains
                                  ? "text-[clamp(1.05rem,2.05vh,1.45rem)]"
                                  : "text-[clamp(1.35rem,3.1vh,2.2rem)]"
                            }`}
                          >
                            {lang === "HI"
                              ? getHindiTrainName(tr)
                              : tr.trainName}
                          </span>
                        </div>
                      </td>
                      <td
                        className={`font-mono font-bold text-black tabular-nums leading-[1.35] ${rowPad} px-4 ${
                          isMultiPriority
                            ? "text-[clamp(0.95rem,1.85vh,1.3rem)]"
                            : hasPriorityTrains
                              ? "text-[clamp(1.05rem,2.05vh,1.45rem)]"
                              : "text-[clamp(1.35rem,3.1vh,2.2rem)]"
                        }`}
                      >
                        {tr.cancelled
                          ? tr.scheduledArrival
                          : tr.expectedArrival}
                      </td>
                      <td className={`text-center leading-[1.35] ${rowPad} px-4`}>
                        <span
                          className={`inline-block font-mono font-bold text-white tabular-nums rounded-lg bg-[#0B2A5B] leading-[1.2] ${
                            isMultiPriority
                              ? "px-2.5 py-0.5 text-[clamp(0.95rem,1.85vh,1.3rem)]"
                              : hasPriorityTrains
                                ? "px-3 py-1 text-[clamp(1.05rem,2.05vh,1.45rem)]"
                                : "px-4 py-1.5 text-[clamp(1.35rem,3.1vh,2.2rem)]"
                          }`}
                        >
                          {tr.platform.padStart(2, "0")}
                        </span>
                      </td>
                      <td
                        className={`text-right leading-[1.35] ${rowPad} ${
                          hasPriorityTrains ? "px-5" : "px-6"
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center rounded-xl px-3.5 leading-[1.3] ${
                            isMultiPriority
                              ? "py-1 text-[clamp(0.85rem,1.65vh,1.15rem)]"
                              : hasPriorityTrains
                                ? "py-1.5 text-[clamp(0.95rem,1.85vh,1.3rem)]"
                                : "px-4 py-2 text-[clamp(1.25rem,2.9vh,2rem)]"
                          } ${statusBadge.toneClass}`}
                        >
                          {statusBadge.text}
                          {statusBadge.showExtraDelay && (
                            <span className="font-bold">
                              {" "}
                              · {formatDelayedText(tr.delayMinutes, lang)}
                            </span>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. PRIORITY TRAINS — SLEEK RECTANGULAR ENGINE & 4-COACH ZONE STRIPS */}
      {hasPriorityTrains && (
        <section className="flex-1 min-h-0 flex flex-col justify-center gap-[clamp(0.45rem,1vh,0.85rem)]">
          {visiblePriorityTrains.map((train) => (
            <TrainGuidanceCard
              key={`${train.trainNo}-${train.platform}`}
              train={train}
              station={board?.station}
              lang={lang}
              multiTrainCount={visiblePriorityTrains.length}
            />
          ))}
        </section>
      )}

      {/* 4. CENTERED FOOTER */}
      {(hasPriorityTrains || board?.announcementText?.trim()) && (
        <footer className="shrink-0 text-center">
          <p className="text-[clamp(0.9rem,1.75vh,1.25rem)] font-medium text-slate-700 leading-[1.4]">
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
