import React, { useMemo, useRef, useState } from "react";
import { Loader2, SkipForward, Sparkles } from "lucide-react";
import type { UiLang } from "../../data/studioPresets";
import {
  findHoveredSegmentAtPlayhead,
  findNextIssueTimeSec,
  formatVideoClock,
  getShiftedCueWindow,
  type TimelineDiagnostics,
  type TimelineSegmentLike,
} from "../../utils/videoLiveAudio";

interface SpeechTimelineBarProps {
  uiLang: UiLang;
  durationSec: number;
  currentTimeSec: number;
  syncOffsetSec: number;
  segments: TimelineSegmentLike[];
  diagnostics: TimelineDiagnostics;
  activeSegmentId: string | null;
  isRepairing: boolean;
  canRepair: boolean;
  onSeek: (timeSec: number) => void;
  onRepair: () => void;
}

export const SpeechTimelineBar: React.FC<SpeechTimelineBarProps> = ({
  uiLang,
  durationSec,
  currentTimeSec,
  syncOffsetSec,
  segments,
  diagnostics,
  activeSegmentId,
  isRepairing,
  canRepair,
  onSeek,
  onRepair,
}) => {
  const isAr = uiLang === "ar";
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState<number>(0);

  const safeDuration = Math.max(durationSec, 0.1);
  const reviewSet = useMemo(() => new Set(diagnostics.reviewSegmentIds), [diagnostics.reviewSegmentIds]);
  const issueCount = diagnostics.gaps.length + diagnostics.reviewSegmentIds.length;

  const hoveredSeg = useMemo(() => {
    if (hoverTime === null) return null;
    return findHoveredSegmentAtPlayhead(segments, hoverTime, syncOffsetSec, durationSec);
  }, [hoverTime, segments, syncOffsetSec, durationSec]);

  const computeTimeFromPointer = (clientX: number): { sec: number; pct: number } => {
    const el = trackRef.current;
    if (!el) return { sec: 0, pct: 0 };
    const rect = el.getBoundingClientRect();
    const rawPct = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return { sec: rawPct * safeDuration, pct: rawPct * 100 };
  };

  const playheadPct = Math.max(0, Math.min(100, (currentTimeSec / safeDuration) * 100));

  return (
    <div className="space-y-2 border-t border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {isAr ? "خريطة الجمل الزمنية" : "Speech timeline"}
          </span>
          <span>·</span>
          <span className="font-mono tabular-nums">
            {segments.length} {isAr ? "مقطع" : "cues"}
          </span>
          {diagnostics.gaps.length > 0 && (
            <>
              <span>·</span>
              <span className="text-amber-600 dark:text-amber-400">
                {diagnostics.gaps.length} {isAr ? "فراغ" : "gaps"}
              </span>
            </>
          )}
          {diagnostics.reviewSegmentIds.length > 0 && (
            <>
              <span>·</span>
              <span className="text-rose-600 dark:text-rose-400">
                {diagnostics.reviewSegmentIds.length} {isAr ? "تحتاج مراجعة" : "review"}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {formatVideoClock(currentTimeSec)} / {formatVideoClock(durationSec)}
          </span>
          {issueCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const target = findNextIssueTimeSec(
                  diagnostics,
                  segments,
                  currentTimeSec,
                  syncOffsetSec,
                  durationSec
                );
                if (target !== null) onSeek(target);
              }}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <SkipForward className="h-3 w-3" />
              <span>{isAr ? "التالي" : "Next issue"}</span>
            </button>
          )}
          {canRepair && issueCount > 0 && (
            <button
              type="button"
              disabled={isRepairing}
              onClick={onRepair}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-700 transition hover:bg-amber-500/25 disabled:opacity-50 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:bg-amber-500/30"
            >
              {isRepairing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              <span>
                {isRepairing
                  ? isAr
                    ? "جارٍ الإصلاح..."
                    : "Repairing..."
                  : isAr
                  ? "معالجة الفجوات والمراجعة"
                  : "Repair gaps & review"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Track */}
      <div
        ref={trackRef}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={isAr ? "شريط خريطة الجمل الزمنية" : "Speech timeline scrubber"}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(currentTimeSec)}
        onClick={(e) => {
          const { sec } = computeTimeFromPointer(e.clientX);
          onSeek(sec);
        }}
        onMouseMove={(e) => {
          const { sec, pct } = computeTimeFromPointer(e.clientX);
          setHoverTime(sec);
          setHoverPct(pct);
        }}
        onMouseLeave={() => setHoverTime(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") onSeek(Math.min(safeDuration, currentTimeSec + 2));
          if (e.key === "ArrowLeft") onSeek(Math.max(0, currentTimeSec - 2));
        }}
        className="relative h-7 w-full cursor-pointer select-none overflow-visible rounded-lg bg-slate-100 dark:bg-slate-800/80"
      >
        {/* Gap highlight bands */}
        {durationSec > 0 &&
          diagnostics.gaps.map((gap) => {
            const left = (gap.startSec / safeDuration) * 100;
            const width = Math.max(0.6, ((gap.endSec - gap.startSec) / safeDuration) * 100);
            return (
              <div
                key={gap.id}
                style={{ left: `${left}%`, width: `${width}%` }}
                className="pointer-events-none absolute top-1 bottom-1 rounded-sm border border-dashed border-amber-400/70 bg-amber-400/15"
              />
            );
          })}

        {/* Cue blocks (sync-consistent) */}
        {durationSec > 0 &&
          segments.map((seg) => {
            const win = getShiftedCueWindow(seg, syncOffsetSec, durationSec);
            const left = (win.startSec / safeDuration) * 100;
            const width = Math.max(0.8, ((win.endSec - win.startSec) / safeDuration) * 100);
            const isActive = seg.id === activeSegmentId;
            const needsReview = reviewSet.has(seg.id);
            const barClass = needsReview
              ? "bg-rose-500/85 hover:bg-rose-400"
              : isActive
              ? "bg-teal-400 shadow-[0_0_0_1px_rgba(20,184,166,0.6)]"
              : seg.isImported
              ? "bg-sky-500/75 hover:bg-sky-400"
              : "bg-teal-600/70 hover:bg-teal-500 dark:bg-teal-500/60";
            return (
              <div
                key={seg.id}
                style={{ left: `${left}%`, width: `${width}%` }}
                className={`pointer-events-none absolute top-1.5 bottom-1.5 rounded-[3px] transition-colors ${barClass}`}
              />
            );
          })}

        {/* Playhead */}
        <div
          style={{ left: `${playheadPct}%` }}
          className="pointer-events-none absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-slate-900 dark:bg-white"
        >
          <div className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-slate-900 dark:bg-white" />
        </div>

        {/* Hover tooltip */}
        {hoverTime !== null && (
          <div
            style={{ left: `${Math.max(8, Math.min(92, hoverPct))}%` }}
            className="pointer-events-none absolute -top-11 z-20 max-w-[260px] -translate-x-1/2 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white shadow-lg"
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[10px] tabular-nums text-teal-300">
              <span>{formatVideoClock(hoverTime, true)}</span>
            </div>
            {hoveredSeg && (
              <div
                dir="auto"
                className="truncate text-[11px] text-slate-100"
              >
                {hoveredSeg.translatedText || hoveredSeg.originalText}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
