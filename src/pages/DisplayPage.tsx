import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiUrl } from '../api.ts';
import type { DisplayBoardState } from '../types.ts';

type Lang = 'EN' | 'HI';

function formatDelayDuration(delayMin: number, lang: Lang): string {
  const h = Math.floor(delayMin / 60);
  const m = delayMin % 60;
  if (lang === 'HI') {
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
  return lang === 'HI' ? `${dur} देरी` : `Delayed ${dur}`;
}

function formatStatusLabel(
  tr: { delayMinutes: number; cancelled: boolean; liveStatus?: 'UPCOMING' | 'ARRIVED' | 'DEPARTED' },
  lang: Lang
): { text: string; toneClass: string; showExtraDelay: boolean } {
  if (tr.cancelled) {
    return {
      text: lang === 'HI' ? 'रद्द' : 'Cancelled',
      toneClass: 'text-red-400 font-semibold',
      showExtraDelay: false,
    };
  }
  if (tr.liveStatus === 'ARRIVED') {
    return {
      text: lang === 'HI' ? 'आगमन' : 'Arrived',
      toneClass: 'text-emerald-300 font-semibold',
      showExtraDelay: tr.delayMinutes > 0,
    };
  }
  if (tr.liveStatus === 'DEPARTED') {
    return {
      text: lang === 'HI' ? 'प्रस्थान' : 'Departed',
      toneClass: 'text-amber-300 font-semibold',
      showExtraDelay: tr.delayMinutes > 0,
    };
  }
  if (tr.delayMinutes <= 0) {
    return {
      text: lang === 'HI' ? 'समय पर' : 'On time',
      toneClass: 'text-emerald-300/95 font-medium',
      showExtraDelay: false,
    };
  }
  return {
    text: formatDelayedText(tr.delayMinutes, lang),
    toneClass: 'text-red-400 font-semibold',
    showExtraDelay: false,
  };
}

export default function DisplayPage() {
  const { stationCode } = useParams<{ stationCode?: string }>();
  const [board, setBoard] = useState<DisplayBoardState | null>(null);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [lang, setLang] = useState<Lang>('EN');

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        void toggleFullscreen();
      } else if (e.key === 'l' || e.key === 'L') {
        setLang((prev) => (prev === 'EN' ? 'HI' : 'EN'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [toggleFullscreen]);

  useEffect(() => {
    let active = true;
    setNotFoundError(null);
    const qs = stationCode ? `?station=${encodeURIComponent(stationCode.toUpperCase())}` : '';

    const loadInitial = async () => {
      try {
        const res = await fetch(apiUrl(`/api/board${qs}`));
        if (res.status === 404) {
          const err = await res.json().catch(() => ({}));
          if (active) {
            setBoard(null);
            setNotFoundError(err.error || `Station ${stationCode?.toUpperCase()} is not configured`);
          }
          return;
        }
        if (res.ok && active) {
          setBoard((await res.json()) as DisplayBoardState);
        }
      } catch {
        // SSE will connect
      }
    };
    void loadInitial();

    const es = new EventSource(apiUrl(`/api/board/stream${qs}`));
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as DisplayBoardState;
        if (active) {
          setNotFoundError(null);
          setBoard(parsed);
        }
      } catch {
        // Ignore malformed payload
      }
    };

    return () => {
      active = false;
      es.close();
    };
  }, [stationCode]);

  useEffect(() => {
    if (board?.station) {
      document.title = `CoachGuide — ${board.station.name} (${board.station.code})`;
    } else if (stationCode) {
      document.title = `CoachGuide — ${stationCode.toUpperCase()}`;
    } else {
      document.title = 'CoachGuide — Passenger Information';
    }
  }, [board?.station?.code, board?.station?.name, stationCode]);

  // Auto-alternate between English and Hindi every N seconds (default 8s)
  const langIntervalSec = Math.max(3, board?.languageIntervalSeconds ?? 8);
  useEffect(() => {
    const id = setInterval(() => {
      setLang((prev) => (prev === 'EN' ? 'HI' : 'EN'));
    }, langIntervalSec * 1000);
    return () => clearInterval(id);
  }, [langIntervalSec]);

  const priorityCount = board?.priorityTrains.length ?? 0;
  const rotationSec = board?.rotationSeconds ?? 12;

  useEffect(() => {
    setActiveIdx(0);
    if (priorityCount <= 1) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % priorityCount);
    }, rotationSec * 1000);
    return () => clearInterval(id);
  }, [priorityCount, rotationSec]);

  const activeTrain =
    board && board.priorityTrains.length > 0
      ? board.priorityTrains[activeIdx % board.priorityTrains.length]
      : null;

  const visibleTrains = board?.upcomingTrains.slice(0, 5) ?? [];
  const zoneRows = activeTrain ? Math.max(1, Math.ceil(activeTrain.zones.length / 2)) : 3;

  const stationLabel =
    lang === 'HI'
      ? `${board?.station.nameHindi || 'गतोरा'} (${board?.station.code || 'GTW'})`
      : `${board?.station.name.toUpperCase() || 'GATORA'} (${board?.station.code || 'GTW'})`;

  if (notFoundError) {
    return (
      <div className="h-dvh w-screen bg-[#081625] text-white flex flex-col items-center justify-center p-6 text-center gap-4">
        <h1 className="text-2xl font-bold text-[#FACC15]">{notFoundError}</h1>
        <p className="text-sm text-[#BBD5EF]">
          Add this station in Setup first to enable its dedicated full-screen display URL.
        </p>
        <Link
          to="/setup"
          className="px-4 py-2 rounded-lg bg-[#FACC15] text-slate-950 font-bold text-sm"
        >
          Open Station Setup
        </Link>
      </div>
    );
  }

  return (
    <div
      onDoubleClick={toggleFullscreen}
      className="relative h-dvh w-screen overflow-hidden bg-gradient-to-b from-[#091a2e] via-[#071424] to-[#040c16] text-white flex flex-col px-[clamp(1.25rem,4.5vw,5.5rem)] py-[clamp(0.75rem,2.2vh,1.75rem)] gap-[clamp(0.5rem,1.4vh,1.25rem)] select-none"
    >
      {/* 1. CENTERED HEADER (AUTO-ALTERNATING EN / HI) */}
      <header className="shrink-0 text-center">
        <h1 className="text-[clamp(1.3rem,2.9vh,2.3rem)] font-bold tracking-wide text-white leading-tight">
          {lang === 'HI'
            ? 'यात्री सूचना एवं कोच मार्गदर्शन'
            : 'PASSENGER INFORMATION & COACH GUIDANCE'}
        </h1>
        <div className="mt-1.5 flex items-center justify-center gap-2 text-[clamp(0.75rem,1.5vh,1.02rem)] tracking-[0.14em] uppercase">
          <span className="font-semibold text-[#FACC15]">{stationLabel}</span>
          <span className="text-slate-500">·</span>
          <span className="text-[#BBD5EF]">
            {lang === 'HI' ? 'दक्षिण पूर्व मध्य रेलवे' : board?.station.zoneCode || 'SECR'}
          </span>
        </div>
        <div className="h-px bg-gradient-to-r from-transparent via-[#365b80] to-transparent mt-[clamp(0.5rem,1.4vh,1rem)]" />
      </header>

      {/* 2. CLEAN 4-COLUMN UPCOMING TRAINS TABLE (FILLS SPACE BELOW HEADER WHEN NO ACTIVE ZONE CARD) */}
      <section
        className={
          activeTrain
            ? 'shrink-0 transition-all duration-300'
            : 'flex-1 min-h-0 flex flex-col transition-all duration-300'
        }
      >
        <div
          className={
            activeTrain
              ? ''
              : 'flex-1 min-h-0 bg-[#0b1d33]/85 border border-[#1e3a58] rounded-2xl overflow-hidden shadow-2xl flex flex-col'
          }
        >
          <table className={activeTrain ? 'w-full border-collapse text-left' : 'w-full h-full border-collapse text-left'}>
            <thead>
              <tr
                className={`text-[#9bc0e6] tracking-wider uppercase ${
                  activeTrain
                    ? 'border-b border-[#294664] text-[clamp(0.68rem,1.3vh,0.88rem)]'
                    : 'bg-[#081628]/90 border-b border-[#1e3a58] text-[clamp(0.78rem,1.6vh,1.05rem)]'
                }`}
              >
                <th className={activeTrain ? 'py-1.5 font-medium w-[40%]' : 'py-3.5 px-6 font-semibold w-[42%]'}>
                  {lang === 'HI' ? 'गाड़ी' : 'TRAIN'}
                </th>
                <th className={activeTrain ? 'py-1.5 font-medium w-[20%]' : 'py-3.5 px-4 font-semibold w-[20%]'}>
                  {lang === 'HI' ? 'अपेक्षित समय' : 'EXPECTED'}
                </th>
                <th className={activeTrain ? 'py-1.5 font-medium text-center w-[16%]' : 'py-3.5 px-4 font-semibold text-center w-[14%]'}>
                  {lang === 'HI' ? 'प्लेटफ़ॉर्म' : 'PF'}
                </th>
                <th className={activeTrain ? 'py-1.5 font-medium text-right w-[24%]' : 'py-3.5 px-6 font-semibold text-right w-[24%]'}>
                  {lang === 'HI' ? 'स्थिति' : 'STATUS'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a334e]/80">
              {visibleTrains.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className={`text-center text-[#BBD5EF] ${
                      activeTrain ? 'py-4 text-sm' : 'py-12 text-[clamp(1rem,2.2vh,1.45rem)]'
                    }`}
                  >
                    {board?.apiHealth.status === 'ERROR'
                      ? `RailKit API: ${board.apiHealth.lastError}`
                      : lang === 'HI'
                        ? 'कोई आगामी गाड़ी नहीं मिली'
                        : 'No upcoming trains found'}
                  </td>
                </tr>
              ) : (
                visibleTrains.map((tr) => {
                  const statusBadge = formatStatusLabel(tr, lang);
                  return (
                    <tr
                      key={tr.trainNo}
                      className={activeTrain ? '' : 'even:bg-[#0e233d]/35'}
                    >
                      <td
                        className={
                          activeTrain
                            ? 'py-[clamp(0.25rem,0.75vh,0.5rem)] pr-3'
                            : 'py-[clamp(0.75rem,2vh,1.35rem)] px-6'
                        }
                      >
                        <div className="flex items-baseline gap-3 min-w-0">
                          <span
                            className={`font-mono font-bold text-[#FACC15] tabular-nums leading-none shrink-0 ${
                              activeTrain
                                ? 'text-[clamp(1rem,2.1vh,1.5rem)]'
                                : 'text-[clamp(1.35rem,3.3vh,2.35rem)]'
                            }`}
                          >
                            {tr.trainNo}
                          </span>
                          <span
                            className={`truncate font-medium text-slate-200/90 leading-none ${
                              activeTrain
                                ? 'text-[clamp(0.78rem,1.5vh,1.05rem)]'
                                : 'text-[clamp(0.9rem,1.9vh,1.35rem)]'
                            }`}
                          >
                            {lang === 'HI' ? tr.trainNameHindi || tr.trainName : tr.trainName}
                          </span>
                        </div>
                      </td>
                      <td
                        className={`font-mono text-white tabular-nums leading-none ${
                          activeTrain
                            ? 'py-[clamp(0.25rem,0.75vh,0.5rem)] text-[clamp(0.95rem,1.9vh,1.35rem)]'
                            : 'py-[clamp(0.75rem,2vh,1.35rem)] px-4 text-[clamp(1.25rem,2.9vh,2.05rem)]'
                        }`}
                      >
                        {tr.cancelled ? tr.scheduledArrival : tr.expectedArrival}
                      </td>
                      <td
                        className={`text-center leading-none ${
                          activeTrain
                            ? 'py-[clamp(0.25rem,0.75vh,0.5rem)]'
                            : 'py-[clamp(0.75rem,2vh,1.35rem)] px-4'
                        }`}
                      >
                        <span
                          className={`inline-block font-mono font-bold text-white tabular-nums rounded-lg bg-[#152f4b] border border-[#2a4f75] ${
                            activeTrain
                              ? 'px-2.5 py-0.5 text-[clamp(0.95rem,1.9vh,1.4rem)]'
                              : 'px-3.5 py-1 text-[clamp(1.2rem,2.8vh,2rem)]'
                          }`}
                        >
                          {tr.platform.padStart(2, '0')}
                        </span>
                      </td>
                      <td
                        className={`text-right leading-none ${
                          activeTrain
                            ? 'py-[clamp(0.25rem,0.75vh,0.5rem)] text-[clamp(0.85rem,1.7vh,1.15rem)]'
                            : 'py-[clamp(0.75rem,2vh,1.35rem)] px-6 text-[clamp(1.05rem,2.4vh,1.65rem)]'
                        } ${statusBadge.toneClass}`}
                      >
                        {statusBadge.text}
                        {statusBadge.showExtraDelay && (
                          <span className="text-red-400 font-semibold">
                            {' '}· {formatDelayedText(tr.delayMinutes, lang)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {activeTrain && (
          <div className="h-px bg-gradient-to-r from-transparent via-[#365b80] to-transparent mt-1.5" />
        )}
      </section>

      {/* 3. ACTIVE TRAIN + AUTO-FITTING 2-COLUMN ZONE GRID (HIDDEN UNTIL ACTIVATED) */}
      {activeTrain && (
        <section className="flex-1 min-h-0 flex flex-col gap-[clamp(0.5rem,1.4vh,1rem)]">
          <div className="shrink-0">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[clamp(1.65rem,3.8vh,3rem)] font-extrabold text-[#FACC15] tracking-wide tabular-nums leading-none">
                {activeTrain.trainNo}
              </span>
              <span className="font-mono text-[clamp(1.65rem,3.8vh,3rem)] font-extrabold text-white tracking-wide tabular-nums leading-none">
                {lang === 'HI'
                  ? `प्लेटफ़ॉर्म ${activeTrain.platform.padStart(2, '0')}`
                  : `PF ${activeTrain.platform.padStart(2, '0')}`}
              </span>
            </div>
            <p className="text-center text-[clamp(0.9rem,1.9vh,1.3rem)] text-white/95 mt-1 leading-tight">
              {lang === 'HI'
                ? `${activeTrain.trainNameHindi || activeTrain.trainName} · अपेक्षित ${activeTrain.expectedArrival}`
                : `${activeTrain.trainName} · Expected ${activeTrain.expectedArrival}`}
              {activeTrain.liveStatus === 'ARRIVED' && (
                <span className="text-emerald-300 font-semibold">
                  {' '}· {lang === 'HI' ? 'आगमन' : 'Arrived'}
                </span>
              )}
              {activeTrain.delayMinutes > 0 && (
                <span className="text-red-400 font-semibold">
                  {' '}· {formatDelayedText(activeTrain.delayMinutes, lang)}
                </span>
              )}
            </p>
          </div>

          {activeTrain.coachSource === 'UNAVAILABLE' || activeTrain.direction === 'UNKNOWN' ? (
            <div className="flex-1 min-h-0 bg-[#132b44] border border-[#274b70] rounded-xl px-6 flex items-center justify-center text-center text-[#BBD5EF] text-lg">
              {activeTrain.direction === 'UNKNOWN'
                ? lang === 'HI'
                  ? `गाड़ी ${activeTrain.trainNo} की दिशा सत्यापित नहीं है`
                  : `Direction unverified for Train ${activeTrain.trainNo}`
                : lang === 'HI'
                  ? `गाड़ी ${activeTrain.trainNo} का कोच क्रम उपलब्ध नहीं है`
                  : `Coach sequence not available for Train ${activeTrain.trainNo}`}
            </div>
          ) : (
            <div
              className="flex-1 min-h-0 grid grid-cols-2 gap-[clamp(0.5rem,1.3vh,1rem)]"
              style={{ gridTemplateRows: `repeat(${zoneRows}, minmax(0, 1fr))` }}
            >
              {activeTrain.zones.map((zone) => {
                const coachText =
                  zone.coaches.length > 0
                    ? zone.coaches.map((c) => c.label).join(' · ')
                    : '—';
                return (
                  <div
                    key={zone.zoneLabel}
                    className="min-h-0 bg-gradient-to-b from-[#16324f] to-[#11273f] border border-[#274b70] rounded-xl px-3 py-2 flex flex-col items-center justify-center text-center gap-1 overflow-hidden shadow-lg"
                  >
                    <span className="text-[clamp(0.82rem,1.7vh,1.15rem)] font-semibold tracking-wider text-[#FACC15] leading-none">
                      {lang === 'HI' ? `ज़ोन-${zone.zoneLabel}` : `Zone-${zone.zoneLabel}`}
                    </span>
                    <span className="text-[clamp(1.05rem,2.4vh,1.85rem)] font-bold tracking-wide text-white leading-tight break-words max-w-full">
                      {coachText}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4. CENTERED FOOTER (SHOWS WHEN ZONE BOARD IS ACTIVE OR CUSTOM ANNOUNCEMENT IS SET) */}
      {(activeTrain || board?.announcementText?.trim()) && (
        <footer className="shrink-0 text-center">
          <p className="text-[clamp(0.9rem,1.85vh,1.25rem)] text-[#cfe2f7] leading-tight">
            {board?.announcementText?.trim()
              ? board.announcementText
              : lang === 'HI'
                ? 'कृपया अपने निर्धारित बोर्डिंग ज़ोन में जाएँ।'
                : 'Please proceed to your designated boarding zone.'}
          </p>
        </footer>
      )}
    </div>
  );
}
