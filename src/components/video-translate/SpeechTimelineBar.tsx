import type { PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent, RefObject } from "react";
import { Loader2, Wrench } from "lucide-react";
import type { VideoTranslatedSegment } from "../../services/geminiService";
import {
  findHoveredSegmentAtPlayhead,
  formatVideoClock,
  getShiftedCueWindow,
  type TimelineDiagnosticsResult,
} from "../../utils/videoLiveAudio";

interface SpeechTimelineBarProps {
  videoDurationSec: number;
  currentTimeSec: number;
  syncOffsetSec: number;
  segments: VideoTranslatedSegment[];
  activeSegment: VideoTranslatedSegment | null;
  timelineDiagnostics: TimelineDiagnosticsResult;
  timelineHoverTip: { sec: number; pct: number } | null;
  isImportedSubtitles: boolean;
  isRepairingTimeline: boolean;
  isAnalyzingAccurate: boolean;
  hasActiveVideo: boolean;
  hasCorsIssue: boolean;
  labels: {
    timelineLabel: string;
    gapTooltipPrefix: string;
    repairTimelineHint: string;
    repairTimelineBtn: string;
    repairingBtn: string;
  };
  timelineTrackRef: RefObject<HTMLDivElement | null>;
  timelineNeedleRef: RefObject<HTMLSpanElement | null>;
  timelineClockRef: RefObject<HTMLSpanElement | null>;
  formatSegmentCaption: (seg: VideoTranslatedSegment | null) => string;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
  onRepairAll: () => void;
}

export function SpeechTimelineBar({
  videoDurationSec,
  currentTimeSec,
  syncOffsetSec,
  segments,
  activeSegment,
  timelineDiagnostics,
  timelineHoverTip,
  isImportedSubtitles,
  isRepairingTimeline,
  isAnalyzingAccurate,
  hasActiveVideo,
  hasCorsIssue,
  labels,
  timelineTrackRef,
  timelineNeedleRef,
  timelineClockRef,
  formatSegmentCaption,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  onKeyDown,
  onRepairAll,
}: SpeechTimelineBarProps) {
  if (videoDurationSec <= 0) return null;

  return (
    <div className="px-4 py-2.5 bg-zinc-900 border-t border-zinc-800/90 flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="text-[11px] font-medium text-zinc-400 whitespace-nowrap shrink-0">
        {labels.timelineLabel}
      </span>

      <div
        ref={timelineTrackRef}
        dir="ltr"
        role="slider"
        aria-label={labels.timelineLabel}
        aria-valuemin={0}
        aria-valuemax={Math.round(videoDurationSec)}
        aria-valuenow={Math.round(currentTimeSec)}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={onPointerLeave}
        onKeyDown={onKeyDown}
        className="relative flex-1 min-w-[140px] py-2 -my-1.5 cursor-pointer group select-none touch-none focus:outline-none"
      >
        {timelineHoverTip && (() => {
          const hoveredSeg = findHoveredSegmentAtPlayhead(
            segments,
            timelineHoverTip.sec,
            syncOffsetSec
          );
          const hoveredGap = !hoveredSeg
            ? timelineDiagnostics.gaps.find(
                (g) =>
                  timelineHoverTip.sec >= g.startSec &&
                  timelineHoverTip.sec <= g.endSec
              )
            : undefined;
          const tipSnippet = hoveredSeg
            ? formatSegmentCaption(hoveredSeg).replace(/\s*\n+\s*/g, " ")
            : hoveredGap
            ? `${labels.gapTooltipPrefix} (${Math.max(1, Math.round(hoveredGap.durationSec))}s)`
            : "";

          return (
            <span
              style={{ left: `${Math.max(6, Math.min(94, timelineHoverTip.pct))}%` }}
              className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 text-[10px] font-medium text-white bg-zinc-950 border border-zinc-700 rounded shadow-xs z-30 whitespace-nowrap max-w-[260px] truncate"
            >
              <span className="font-mono tabular-nums">{formatVideoClock(timelineHoverTip.sec)}</span>
              {tipSnippet ? ` · ${tipSnippet}` : ""}
            </span>
          );
        })()}

        <div className="relative h-2.5 bg-zinc-800 rounded-full overflow-hidden">
          {/* Candidate empty gaps highlighted softly on the timeline */}
          {timelineDiagnostics.gaps.map((gap) => {
            const leftPct = Math.max(0, Math.min(100, (gap.startSec / videoDurationSec) * 100));
            const widthPct = Math.min(
              Math.max(0, 100 - leftPct),
              ((gap.endSec - gap.startSec) / videoDurationSec) * 100
            );
            if (widthPct <= 0.15) return null;
            return (
              <span
                key={gap.id}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className="absolute top-0 bottom-0 bg-amber-500/20 border-x border-amber-400/35"
              />
            );
          })}

          {/* Shifted segment bars (aligned strictly with effective playback window) */}
          {segments.map((seg, idx) => {
            const win = getShiftedCueWindow(seg, syncOffsetSec, 0.1);
            const leftPct = Math.max(0, Math.min(100, (win.startSec / videoDurationSec) * 100));
            const nextSeg = segments[idx + 1];
            const nextStartSec = nextSeg
              ? getShiftedCueWindow(nextSeg, syncOffsetSec, 0.1).startSec
              : undefined;
            const maxEndSec =
              typeof nextStartSec === "number" && nextStartSec > win.startSec
                ? Math.min(win.endSec, nextStartSec)
                : win.endSec;
            const maxSpanToNextPct =
              typeof nextStartSec === "number" && nextStartSec > win.startSec
                ? ((nextStartSec - win.startSec) / videoDurationSec) * 100
                : 100;
            const rawWidthPct = ((maxEndSec - win.startSec) / videoDurationSec) * 100;
            const maxAvailablePct = Math.max(0, 100 - leftPct);
            const widthPct = Math.min(
              maxAvailablePct,
              maxSpanToNextPct,
              Math.max(0.35, rawWidthPct)
            );
            if (widthPct <= 0.05) return null;
            const isCur = activeSegment?.id === seg.id;
            const needsReview = timelineDiagnostics.reviewById.has(seg.id);
            return (
              <span
                key={seg.id}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`absolute top-0 bottom-0 transition-colors ${
                  isCur
                    ? needsReview
                      ? "bg-amber-300 z-10 shadow-[0_0_6px_rgba(252,211,77,0.6)]"
                      : "bg-emerald-400 z-10 shadow-[0_0_6px_rgba(52,211,153,0.55)]"
                    : needsReview
                    ? "bg-amber-500/80 group-hover:bg-amber-400/90"
                    : "bg-emerald-700/70 group-hover:bg-emerald-500/80"
                }`}
              />
            );
          })}
        </div>

        <span
          ref={timelineNeedleRef}
          className="absolute inset-y-1 left-0 w-full pointer-events-none z-20 will-change-transform"
        >
          <span className="block w-0.5 h-full bg-white rounded-full shadow-[0_0_4px_rgba(0,0,0,0.85)] -translate-x-1/2" />
        </span>
      </div>

      <span
        ref={timelineClockRef}
        className="font-mono text-[11px] tabular-nums text-zinc-400 whitespace-nowrap shrink-0"
      >
        {formatVideoClock(currentTimeSec)} / {formatVideoClock(videoDurationSec)}
      </span>

      {!isImportedSubtitles && (
        <button
          type="button"
          onClick={onRepairAll}
          disabled={
            isRepairingTimeline ||
            isAnalyzingAccurate ||
            !hasActiveVideo ||
            hasCorsIssue
          }
          title={labels.repairTimelineHint}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer ${
            timelineDiagnostics.totalIssuesCount > 0
              ? "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-400/40"
              : "bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700"
          }`}
        >
          {isRepairingTimeline ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Wrench className="w-3 h-3" />
          )}
          <span>
            {isRepairingTimeline
              ? labels.repairingBtn
              : timelineDiagnostics.totalIssuesCount > 0
              ? `${labels.repairTimelineBtn} (${timelineDiagnostics.totalIssuesCount})`
              : labels.repairTimelineBtn}
          </span>
        </button>
      )}
    </div>
  );
}
