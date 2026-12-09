"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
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
  if (board?.hiddenCoachTrains?.some((no) => no.trim() === train.trainNo.trim())) {
    return false;
  }
  if (train.liveStatus === "DEPARTED" || train.stage === "DEPARTED") {
    return false;
  }
  if (train.liveStatus === "ARRIVED") return true;

  const liveEta = getLiveEtaMinutes(train, board, boardReceivedAtMs, nowMs);
  if (liveEta === null) return false;
  return liveEta <= GUIDANCE_WINDOW_MIN && liveEta >= -PAST_EXPECTED_GRACE_MIN;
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

function packDisplayPages(
  trains: TrainBoardItem[],
  expandedTrainNos: Set<string>,
  bodyAvailPx: number,
  rowHeightPx: number,
  stripBlockHeightPx: number
): TrainBoardItem[][] {
  if (trains.length === 0) return [[]];
  const pages: TrainBoardItem[][] = [];
  let current: TrainBoardItem[] = [];
  let usedPx = 0;

  for (const tr of trains) {
    const isExpanded = expandedTrainNos.has(tr.trainNo.trim());
    const itemCost = isExpanded ? rowHeightPx + stripBlockHeightPx : rowHeightPx;
    if (current.length > 0 && usedPx + itemCost > bodyAvailPx) {
      pages.push(current);
      current = [tr];
      usedPx = itemCost;
    } else {
      current.push(tr);
      usedPx += itemCost;
    }
  }
  if (current.length > 0) {
    pages.push(current);
  }
  return pages.length > 0 ? pages : [[]];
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

function InlineCoachZoneStrip({
  train,
  station,
  lang,
  stripInnerHeightPx,
}: {
  train: TrainBoardItem;
  station: DisplayBoardState["station"] | undefined;
  lang: Lang;
  stripInnerHeightPx: number;
}) {
  const coachZones = buildCoachZones(train);
  const arrowLabel = getDirectionArrowLabel(train, station, lang);
  const isDown = train.direction === "DOWN";

  const arrowSign = (
    <div className="shrink-0 w-[clamp(4.6rem,min(11.5vw,15vh),28rem)] rounded-xl border border-[#0B2A5B]/25 bg-gradient-to-b from-slate-50 to-slate-100/90 px-[clamp(0.3rem,0.7vw,1.5rem)] py-[clamp(0.2rem,0.4vh,0.8rem)] flex flex-col items-center justify-center text-center gap-0.5 shadow-2xs">
      <DirectionArrowIcon
        direction={isDown ? "right" : "left"}
        className="w-[clamp(1.45rem,min(2.9vw,3.8vh),6.2rem)] h-[clamp(0.85rem,min(1.5vw,2vh),3.3rem)] text-[#0B2A5B] shrink-0"
      />
      <span className="text-[clamp(0.65rem,min(1.25vw,1.6vh),2.7rem)] font-extrabold tracking-wide uppercase text-[#0B2A5B] leading-[1.25] py-0.5 truncate max-w-full">
        {arrowLabel}
      </span>
    </div>
  );

  return (
    <div
      style={{ height: `${stripInnerHeightPx}px` }}
      className="w-full flex items-stretch gap-[clamp(0.4rem,0.8vw,1.6rem)]"
    >
      {/* UP Direction Arrow Sign (Left) */}
      {!isDown && arrowSign}

      {/* All Rectangular Zones in One Line */}
      <div
        className="flex-1 min-w-0 grid gap-[clamp(0.35rem,0.7vw,1.4rem)]"
        style={{
          gridTemplateColumns: `repeat(${coachZones.length}, minmax(0, 1fr))`,
        }}
      >
        {coachZones.map((zone) => (
          <div
            key={zone.zoneNumber}
            className="min-h-0 min-w-0 bg-white border border-[#0B2A5B]/25 rounded-xl overflow-hidden shadow-2xs flex flex-col"
          >
            {/* Highlighted Zone Banner */}
            <div className="flex-[1.15] min-h-0 bg-gradient-to-r from-[#0A192F] via-[#102E5C] to-[#17407D] px-1.5 flex items-center justify-center text-center border-b-2 border-amber-400">
              <span
                className={`font-black tracking-wider uppercase text-white leading-[1.3] py-0.5 truncate drop-shadow-sm ${
                  coachZones.length >= 9
                    ? "text-[clamp(0.75rem,min(1.25vw,2vh),3rem)]"
                    : coachZones.length >= 7
                      ? "text-[clamp(0.88rem,min(1.55vw,2.35vh),3.5rem)]"
                      : coachZones.length >= 5
                        ? "text-[clamp(0.98rem,min(1.85vw,2.7vh),4rem)]"
                        : "text-[clamp(1.08rem,min(2.3vw,2.95vh),4.6rem)]"
                }`}
              >
                {lang === "HI" ? `ज़ोन-${zone.zoneNumber}` : `ZONE-${zone.zoneNumber}`}
              </span>
            </div>

            {/* Coaches in One Line */}
            <div
              className={`flex-1 min-h-0 bg-gradient-to-b from-white to-slate-50 px-1.5 flex items-center justify-center flex-nowrap whitespace-nowrap gap-[clamp(0.12rem,0.3vw,0.7rem)] font-bold tracking-tight text-slate-800 leading-none overflow-hidden ${
                coachZones.length >= 9
                  ? "text-[clamp(0.6rem,min(0.95vw,1.6vh),2.4rem)]"
                  : coachZones.length >= 7
                    ? "text-[clamp(0.7rem,min(1.15vw,1.9vh),2.8rem)]"
                    : coachZones.length >= 5
                      ? "text-[clamp(0.78rem,min(1.35vw,2.15vh),3.2rem)]"
                      : "text-[clamp(0.88rem,min(1.65vw,2.45vh),3.8rem)]"
              }`}
            >
              {zone.coaches.map((coach, idx) => (
                <span
                  key={`${zone.zoneNumber}-${coach.label}-${idx}`}
                  className="inline-flex items-center gap-[clamp(0.12rem,0.3vw,0.7rem)] shrink-0"
                >
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-sky-600/60 font-bold">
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
  const [cycleStep, setCycleStep] = useState(0);
  const [tableMetrics, setTableMetrics] = useState<{
    bodyAvailPx: number;
    rowHeightPx: number;
    stripInnerHeightPx: number;
    stripPadBottomPx: number;
  }>({
    bodyAvailPx: 520,
    rowHeightPx: 76,
    stripInnerHeightPx: 80,
    stripPadBottomPx: 14,
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const tableSectionRef = useRef<HTMLElement>(null);
  const tableHeadRef = useRef<HTMLTableSectionElement>(null);
  const lang: Lang = cycleStep % 2 === 0 ? "EN" : "HI";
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
        setCycleStep((prev) => prev ^ 1);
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
      const rootH = rootRef.current?.clientHeight || window.innerHeight || 900;
      const rootW = rootRef.current?.clientWidth || window.innerWidth || 1280;
      const theadH = tableHeadRef.current?.getBoundingClientRect().height || 52;
      const sectionH = tableSectionRef.current?.clientHeight;

      if (sectionH && sectionH > theadH) {
        const bodyAvailPx = Math.max(90, Math.floor(sectionH - theadH - 2));
        const rowHeightPx = Math.max(58, Math.min(240, Math.round(rootH * 0.105)));
        const stripInnerHeightPx = Math.max(
          58,
          Math.min(220, Math.round(Math.min(rootW * 0.085, rootH * 0.115)))
        );
        const stripPadBottomPx = Math.max(10, Math.min(28, Math.round(rootH * 0.015)));
        setTableMetrics((prev) =>
          prev.bodyAvailPx === bodyAvailPx &&
          prev.rowHeightPx === rowHeightPx &&
          prev.stripInnerHeightPx === stripInnerHeightPx &&
          prev.stripPadBottomPx === stripPadBottomPx
            ? prev
            : { bodyAvailPx, rowHeightPx, stripInnerHeightPx, stripPadBottomPx }
        );
      }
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
  const expandedTrainNos = new Set(
    allUpcomingTrains
      .filter((tr) => canExpandTrainGuidance(tr, board, boardReceivedAtMs, effectiveNowMs))
      .map((tr) => tr.trainNo.trim())
  );
  const stripBlockHeightPx =
    tableMetrics.stripInnerHeightPx + tableMetrics.stripPadBottomPx;
  const packedPages = packDisplayPages(
    allUpcomingTrains,
    expandedTrainNos,
    tableMetrics.bodyAvailPx,
    tableMetrics.rowHeightPx,
    stripBlockHeightPx
  );
  const listPageCount = Math.max(1, packedPages.length);
  const langIntervalSec = Math.max(3, board?.languageIntervalSeconds ?? 8);
  const totalCycleSteps = listPageCount * 2;

  useEffect(() => {
    const id = setInterval(() => {
      setCycleStep((prev) => (prev + 1) % totalCycleSteps);
    }, langIntervalSec * 1000);
    return () => clearInterval(id);
  }, [langIntervalSec, totalCycleSteps]);

  const currentListPage = Math.floor(cycleStep / 2) % listPageCount;
  const visibleTrains = packedPages[currentListPage] ?? [];
  const hasVisibleGuidance = visibleTrains.some((tr) =>
    expandedTrainNos.has(tr.trainNo.trim())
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
      <header className="shrink-0 rounded-2xl bg-[#0A192F] px-[clamp(0.75rem,2vw,3.5rem)] py-[clamp(0.7rem,1.8vh,2.8rem)] text-center shadow-sm border border-[#1a3357]">
        <h1 className="text-[clamp(1.25rem,min(3.5vw,4.8vh),7rem)] font-bold tracking-wide text-white leading-[1.25]">
          {lang === "HI"
            ? "यात्री सूचना एवं कोच मार्गदर्शन"
            : "PASSENGER INFORMATION & COACH GUIDANCE"}
        </h1>
        <div className="mt-[clamp(0.25rem,0.55vh,0.9rem)] flex items-center justify-center gap-2 text-[clamp(0.88rem,min(2.15vw,2.9vh),4.25rem)] tracking-[0.1em] uppercase leading-[1.35]">
          <span className="font-bold text-sky-300">{stationLabel}</span>
          <span className="text-slate-500">·</span>
          <span className="font-medium text-slate-200">
            {lang === "HI"
              ? getHindiZoneLabel(board?.station.zoneCode)
              : board?.station.zoneCode || "COACHGUIDE CENTRAL"}
          </span>
        </div>
      </header>

      {/* 2. UNIFIED 4-COLUMN UPCOMING TRAINS TABLE WITH INLINE EXPANDABLE COACH ZONES */}
      <section
        ref={tableSectionRef}
        className="flex-1 min-h-0 flex flex-col transition-all duration-300"
      >
        <div className="max-h-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <table className="w-full table-fixed border-collapse text-left">
            <thead ref={tableHeadRef}>
              <tr className="bg-slate-100 border-b-2 border-slate-300 text-black font-bold tracking-wider uppercase leading-[1.3] text-[clamp(0.92rem,min(2vw,2.9vh),4.4rem)]">
                <th className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.75rem,1.75vw,3.4rem)] font-bold w-[42%]">
                  {lang === "HI" ? "गाड़ी संख्या एवं नाम" : "TRAIN NO. & NAME"}
                </th>
                <th className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.45rem,1.15vw,2.2rem)] font-bold w-[17%]">
                  {lang === "HI" ? "अपेक्षित समय" : "EXPECTED TIME"}
                </th>
                <th className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.4rem,1.05vw,2rem)] font-bold text-center w-[13%]">
                  {lang === "HI" ? "प्लेटफ़ॉर्म" : "PLATFORM"}
                </th>
                <th className="py-[clamp(0.65rem,1.4vh,2.2rem)] px-[clamp(0.75rem,1.75vw,3.4rem)] font-bold text-right w-[28%]">
                  {lang === "HI" ? "स्थिति" : "STATUS"}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleTrains.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="text-center text-slate-600 font-medium py-[clamp(2.5rem,6vh,8rem)] text-[clamp(1.2rem,min(2.6vw,3.5vh),5rem)]"
                  >
                    {!board
                      ? lang === "HI"
                        ? "गाड़ियों की जानकारी लोड हो रही है..."
                        : "Loading live train data..."
                      : lang === "HI"
                        ? "कोई आगामी गाड़ी नहीं मिली"
                        : "No upcoming trains found"}
                  </td>
                </tr>
              ) : (
                visibleTrains.map((tr, trainIdx) => {
                  const statusBadge = formatStatusLabel(tr, lang);
                  const platformLabel = formatPlatformBadge(tr.platform, tr.cancelled);
                  const isExpanded = expandedTrainNos.has(tr.trainNo.trim());
                  const rowBgClass = trainIdx % 2 === 1 ? "bg-slate-50/75" : "bg-white";
                  const dividerClass = trainIdx > 0 ? "border-t border-slate-200" : "";
                  const rowPad = "py-[clamp(0.45rem,1.1vh,1.75rem)]";
                  const cellTextClass = "text-[clamp(1.2rem,min(2.85vw,4.35vh),6.75rem)]";
                  const pfTextClass =
                    "px-[clamp(0.8rem,min(1.5vw,2.2vh),3.2rem)] py-[clamp(0.24rem,0.55vh,1.15rem)] text-[clamp(1.12rem,min(2.55vw,3.95vh),6.1rem)]";
                  const statusClass = "text-[clamp(0.95rem,min(1.85vw,3.35vh),5.1rem)]";

                  return (
                    <Fragment key={tr.trainNo}>
                      <tr
                        style={{ height: `${tableMetrics.rowHeightPx}px` }}
                        className={`${rowBgClass} ${dividerClass}`}
                      >
                        <td className={`${rowPad} px-[clamp(0.6rem,1.5vw,3rem)]`}>
                          <div className="flex items-center gap-[clamp(0.45rem,1.1vw,2rem)] min-w-0">
                            <span
                              className={`font-mono font-extrabold text-[#0B2A5B] tabular-nums leading-[1.25] shrink-0 ${cellTextClass}`}
                            >
                              {tr.trainNo}
                            </span>
                            <span
                              className={`truncate font-semibold text-black leading-[1.3] py-0.5 ${cellTextClass}`}
                            >
                              {lang === "HI" ? getHindiTrainName(tr) : tr.trainName}
                            </span>
                          </div>
                        </td>
                        <td
                          className={`font-mono font-bold text-black tabular-nums leading-[1.25] ${rowPad} px-[clamp(0.4rem,1vw,2rem)] whitespace-nowrap ${cellTextClass}`}
                        >
                          {tr.cancelled ? tr.scheduledArrival : tr.expectedArrival}
                        </td>
                        <td
                          className={`text-center leading-[1.25] ${rowPad} px-[clamp(0.35rem,0.9vw,1.8rem)]`}
                        >
                          {platformLabel === "-" ? (
                            <span
                              className={`inline-block font-mono font-bold text-slate-400 leading-[1.2] ${cellTextClass}`}
                            >
                              -
                            </span>
                          ) : (
                            <span
                              className={`inline-block font-mono font-bold text-white tabular-nums rounded-lg bg-[#0B2A5B] leading-[1.2] ${pfTextClass}`}
                            >
                              {platformLabel}
                            </span>
                          )}
                        </td>
                        <td
                          className={`text-right leading-[1.25] ${rowPad} px-[clamp(0.6rem,1.5vw,3rem)]`}
                        >
                          <span
                            className={`inline-flex items-center justify-end whitespace-nowrap max-w-full leading-[1.25] ${statusClass} ${statusBadge.toneClass}`}
                          >
                            <span>{statusBadge.text}</span>
                            {statusBadge.showExtraDelay && (
                              <span className="font-bold">
                                {`\u00A0· ${formatDelayedText(tr.delayMinutes, lang)}`}
                              </span>
                            )}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className={rowBgClass}>
                          <td
                            colSpan={4}
                            style={{ paddingBottom: `${tableMetrics.stripPadBottomPx}px` }}
                            className="px-[clamp(0.6rem,1.5vw,3rem)] pt-0"
                          >
                            <InlineCoachZoneStrip
                              train={tr}
                              station={board?.station}
                              lang={lang}
                              stripInnerHeightPx={tableMetrics.stripInnerHeightPx}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. CENTERED FOOTER */}
      {(hasVisibleGuidance || board?.announcementText?.trim()) && (
        <footer className="shrink-0 text-center">
          <p className="text-[clamp(1rem,min(2vw,2.6vh),3.5rem)] font-medium text-slate-700 leading-[1.35]">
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
