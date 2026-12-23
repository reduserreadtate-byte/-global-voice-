import {
  useState,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";
import {
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileUp,
  Film,
  Languages,
  Maximize2,
  Minimize2,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import type { UiLang } from "../../data/studioPresets";
import type { VideoTranslatedSegment } from "../../services/geminiService";
import type { CaptionOverlayStyle } from "../../utils/videoExportWithCaptions";
import {
  formatVideoClock,
  type SmartTrackingState,
  type TimelineDiagnosticsResult,
} from "../../utils/videoLiveAudio";
import { SpeechTimelineBar } from "./SpeechTimelineBar";

interface VideoStagePlayerProps {
  uiLang: UiLang;
  activeVideoSrc: string | null;
  sourceMode: "local" | "url";
  isDragOver: boolean;
  isStageFullscreen: boolean;
  playerStageStyle?: CSSProperties;
  videoDurationSec: number;
  currentTimeSec: number;
  playbackRate: number;
  loopSentence: boolean;
  showCaptionBar: boolean;
  showOriginalText: boolean;
  captionDisplayMode: "on_video" | "below_video" | "both";
  overlayPosition: "bottom" | "top";
  captionStyle: CaptionOverlayStyle;
  captionFontSize: "sm" | "md" | "lg";
  wordFollow: boolean;
  syncOffsetSec: number;
  isImportedSubtitles: boolean;
  importedSubtitleFileName: string;
  targetCaptionLabel: string;
  isArabicTarget: boolean;
  liveStatus: string;
  hasSegments: boolean;
  segments: VideoTranslatedSegment[];
  smartTracking: SmartTrackingState;
  activeSegment: VideoTranslatedSegment | null;
  activeDisplayedText: string;
  activeCaptionWords: string[];
  captionDirection: "rtl" | "ltr";
  sourceDirection: "rtl" | "ltr";
  captionFontSizeClass: string;
  timelineDiagnostics: TimelineDiagnosticsResult;
  timelineHoverTip: { sec: number; pct: number } | null;
  isRepairingTimeline: boolean;
  isAnalyzingAccurate: boolean;
  hasCorsIssue: boolean;
  labels: {
    dropPrompt: string;
    dropActivePrompt: string;
    orDropSubtitles: string;
    importSrtBtn: string;
    fullscreenBtn: string;
    exitFullscreenBtn: string;
    timelineLabel: string;
    gapTooltipPrefix: string;
    repairTimelineHint: string;
    repairTimelineBtn: string;
    repairingBtn: string;
    prevBtn: string;
    replayBtn: string;
    nextBtn: string;
    loopSentenceBtn: string;
    showOriginalLabel: string;
    toggleBarShow: string;
    toggleBarHide: string;
    appearanceSettingsBtn: string;
    displayModeLabel: string;
    displayOnVideo: string;
    displayBelow: string;
    displayBoth: string;
    captionPositionLabel: string;
    posBottom: string;
    posTop: string;
    captionStyleLabel: string;
    styleBox: string;
    styleCinema: string;
    styleOutline: string;
    captionSizeLabel: string;
    sizeSmall: string;
    sizeMedium: string;
    sizeLarge: string;
    wordFollowLabel: string;
    syncLabel: string;
    importedStatus: string;
    captionSilent: string;
    captionWaiting: string;
    nextCueLabel: string;
    shortcutsHint: string;
  };
  playerStageRef: RefObject<HTMLDivElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  timelineTrackRef: RefObject<HTMLDivElement | null>;
  timelineNeedleRef: RefObject<HTMLSpanElement | null>;
  timelineClockRef: RefObject<HTMLSpanElement | null>;
  overlayWordsWrapRef: RefObject<HTMLParagraphElement | null>;
  belowWordsWrapRef: RefObject<HTMLParagraphElement | null>;
  overlayProgressBarRef: RefObject<HTMLDivElement | null>;
  belowProgressBarRef: RefObject<HTMLDivElement | null>;
  canShowOriginalForSegment: (seg: VideoTranslatedSegment | null) => boolean;
  formatSegmentCaption: (seg: VideoTranslatedSegment | null) => string;
  onDragOver: (e: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent<HTMLDivElement>) => void;
  onPickVideoFile: () => void;
  onPickSubtitleFile: () => void;
  onStageKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
  onLoadedMetadata: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onTimeUpdate: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onPlay: () => void;
  onPause: () => void;
  onVolumeChange: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onSeeking: () => void;
  onSeeked: () => void;
  onEnded: () => void;
  onError: () => void;
  onToggleFullscreen: () => void;
  onTimelinePointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onTimelinePointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onTimelinePointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onTimelinePointerCancel: () => void;
  onTimelinePointerLeave: () => void;
  onTimelineKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
  onRepairAll: () => void;
  onStepSentence: (direction: -1 | 0 | 1) => void;
  onToggleLoopSentence: () => void;
  onChangePlaybackRate: (rate: number) => void;
  onToggleShowOriginal: () => void;
  onToggleShowCaptionBar: () => void;
  onChangeCaptionDisplayMode: (mode: "on_video" | "below_video" | "both") => void;
  onChangeOverlayPosition: (pos: "bottom" | "top") => void;
  onChangeCaptionStyle: (style: CaptionOverlayStyle) => void;
  onChangeCaptionFontSize: (size: "sm" | "md" | "lg") => void;
  onToggleWordFollow: () => void;
  onNudgeSyncOffset: (delta: number | null) => void;
}

export function VideoStagePlayer({
  uiLang,
  activeVideoSrc,
  sourceMode,
  isDragOver,
  isStageFullscreen,
  playerStageStyle,
  videoDurationSec,
  currentTimeSec,
  playbackRate,
  loopSentence,
  showCaptionBar,
  showOriginalText,
  captionDisplayMode,
  overlayPosition,
  captionStyle,
  captionFontSize,
  wordFollow,
  syncOffsetSec,
  isImportedSubtitles,
  importedSubtitleFileName,
  targetCaptionLabel,
  isArabicTarget,
  liveStatus,
  hasSegments,
  segments,
  smartTracking,
  activeSegment,
  activeDisplayedText,
  activeCaptionWords,
  captionDirection,
  sourceDirection,
  captionFontSizeClass,
  timelineDiagnostics,
  timelineHoverTip,
  isRepairingTimeline,
  isAnalyzingAccurate,
  hasCorsIssue,
  labels,
  playerStageRef,
  videoRef,
  timelineTrackRef,
  timelineNeedleRef,
  timelineClockRef,
  overlayWordsWrapRef,
  belowWordsWrapRef,
  overlayProgressBarRef,
  belowProgressBarRef,
  canShowOriginalForSegment,
  formatSegmentCaption,
  onDragOver,
  onDragLeave,
  onDrop,
  onPickVideoFile,
  onPickSubtitleFile,
  onStageKeyDown,
  onLoadedMetadata,
  onTimeUpdate,
  onPlay,
  onPause,
  onVolumeChange,
  onSeeking,
  onSeeked,
  onEnded,
  onError,
  onToggleFullscreen,
  onTimelinePointerDown,
  onTimelinePointerMove,
  onTimelinePointerUp,
  onTimelinePointerCancel,
  onTimelinePointerLeave,
  onTimelineKeyDown,
  onRepairAll,
  onStepSentence,
  onToggleLoopSentence,
  onChangePlaybackRate,
  onToggleShowOriginal,
  onToggleShowCaptionBar,
  onChangeCaptionDisplayMode,
  onChangeOverlayPosition,
  onChangeCaptionStyle,
  onChangeCaptionFontSize,
  onToggleWordFollow,
  onNudgeSyncOffset,
}: VideoStagePlayerProps) {
  const [appearanceOpen, setAppearanceOpen] = useState(false);

  if (!activeVideoSrc) {
    return (
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`min-h-[360px] flex-1 border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-colors ${
          isDragOver
            ? "border-teal-600 dark:border-emerald-400 bg-teal-50/70 dark:bg-emerald-950/40"
            : "border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-teal-600/60 dark:hover:border-emerald-500/50"
        }`}
      >
        <button
          type="button"
          onClick={onPickVideoFile}
          className="flex flex-col items-center justify-center text-center cursor-pointer group focus:outline-none"
        >
          <span className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-emerald-950/60 text-teal-700 dark:text-emerald-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Film className="w-6 h-6" />
          </span>
          <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            {isDragOver ? labels.dropActivePrompt : labels.dropPrompt}
          </span>
          <span className="mt-1 text-xs text-slate-500 dark:text-zinc-400 font-mono">
            MP4 · WebM · MOV · MKV
          </span>
        </button>

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-zinc-800/90 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <span>{labels.orDropSubtitles}</span>
          <button
            type="button"
            onClick={onPickSubtitleFile}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/50 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200/80 dark:border-emerald-800/70 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>{labels.importSrtBtn}</span>
          </button>
        </div>
      </div>
    );
  }

  const showOverlayNow =
    showCaptionBar &&
    (captionDisplayMode === "on_video" || captionDisplayMode === "both") &&
    Boolean(activeSegment) &&
    Boolean(activeDisplayedText);

  return (
    <div
      tabIndex={0}
      onKeyDown={onStageKeyDown}
      className="bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs flex flex-col focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:focus:ring-emerald-500/30"
    >
      {/* Video Frame + GPU-isolated Caption Overlay */}
      <div
        ref={playerStageRef}
        style={playerStageStyle}
        className={`relative isolate bg-black flex items-center justify-center group ${
          isStageFullscreen ? "w-screen h-screen" : "w-full"
        }`}
      >
        <video
          key={activeVideoSrc}
          ref={videoRef}
          src={activeVideoSrc}
          crossOrigin={sourceMode === "url" ? "anonymous" : undefined}
          preload="auto"
          controls
          playsInline
          onLoadedMetadata={onLoadedMetadata}
          onTimeUpdate={onTimeUpdate}
          onPlay={onPlay}
          onPause={onPause}
          onVolumeChange={onVolumeChange}
          onSeeking={onSeeking}
          onSeeked={onSeeked}
          onEnded={onEnded}
          onError={onError}
          className="w-full h-full object-contain transform-gpu"
        />

        {/* Fullscreen toggle */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isStageFullscreen ? labels.exitFullscreenBtn : labels.fullscreenBtn}
          aria-label={isStageFullscreen ? labels.exitFullscreenBtn : labels.fullscreenBtn}
          className="absolute top-3 end-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-black/75 hover:bg-black/95 border border-white/15 rounded-lg opacity-85 group-hover:opacity-100 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isStageFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">
            {isStageFullscreen ? labels.exitFullscreenBtn : labels.fullscreenBtn}
          </span>
        </button>

        {/* On-video caption overlay (clearance above native hover controls) */}
        {showOverlayNow && activeSegment && (
          <div
            dir={captionDirection}
            style={{ contain: "layout style" }}
            className={`pointer-events-none transform-gpu absolute inset-x-3 sm:inset-x-6 z-10 flex justify-center ${
              overlayPosition === "top"
                ? "top-12"
                : isStageFullscreen
                ? "bottom-20"
                : "bottom-14 sm:bottom-16"
            }`}
          >
            <div
              className={`relative max-w-[94%] sm:max-w-[84%] text-center overflow-hidden ${
                captionStyle === "outline"
                  ? "bg-transparent px-3 py-1"
                  : captionStyle === "cinema"
                  ? "bg-zinc-950/92 border border-emerald-400/30 rounded-xl px-6 py-2.5 shadow-md"
                  : "bg-black/84 border border-white/10 rounded-lg px-4 py-2.5 shadow-md"
              }`}
            >
              <p
                ref={overlayWordsWrapRef}
                className={`${
                  isStageFullscreen
                    ? "text-xl sm:text-3xl"
                    : captionFontSize === "sm"
                    ? "text-sm sm:text-base"
                    : captionFontSize === "md"
                    ? "text-base sm:text-lg"
                    : "text-base sm:text-xl"
                } font-bold leading-snug text-white whitespace-pre-line ${
                  captionStyle === "outline"
                    ? "[text-shadow:_0_2px_6px_rgba(0,0,0,0.95),_0_0_2px_rgba(0,0,0,1)]"
                    : ""
                } ${smartTracking.isBridgedHold ? "opacity-85" : "opacity-100"}`}
              >
                {!isImportedSubtitles &&
                wordFollow &&
                !smartTracking.isBridgedHold &&
                activeCaptionWords.length > 1 ? (
                  activeCaptionWords.map((word, idx) => (
                    <span key={`${activeSegment.id}-ov-${idx}`}>
                      <span data-word-idx={idx}>{word}</span>
                      {idx < activeCaptionWords.length - 1 ? " " : ""}
                    </span>
                  ))
                ) : (
                  <span className="text-white">{activeDisplayedText}</span>
                )}
              </p>

              {canShowOriginalForSegment(activeSegment) && (
                <p
                  dir={sourceDirection}
                  className={`mt-1 text-xs sm:text-sm text-zinc-300/90 leading-snug whitespace-pre-line ${
                    captionStyle === "outline"
                      ? "[text-shadow:_0_1px_4px_rgba(0,0,0,0.95)]"
                      : ""
                  }`}
                >
                  {activeSegment.originalText}
                </p>
              )}

              {captionStyle !== "outline" && (
                <div className="absolute bottom-0 inset-x-0 h-0.5 bg-white/10 overflow-hidden">
                  <div
                    ref={overlayProgressBarRef}
                    className="h-full w-full bg-emerald-400 will-change-transform"
                    style={{
                      transformOrigin: captionDirection === "rtl" ? "right center" : "left center",
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Speech Timeline Bar */}
      <SpeechTimelineBar
        videoDurationSec={videoDurationSec}
        currentTimeSec={currentTimeSec}
        syncOffsetSec={syncOffsetSec}
        segments={segments}
        activeSegment={activeSegment}
        timelineDiagnostics={timelineDiagnostics}
        timelineHoverTip={timelineHoverTip}
        isImportedSubtitles={isImportedSubtitles}
        isRepairingTimeline={isRepairingTimeline}
        isAnalyzingAccurate={isAnalyzingAccurate}
        hasActiveVideo={Boolean(activeVideoSrc)}
        hasCorsIssue={hasCorsIssue}
        labels={{
          timelineLabel: labels.timelineLabel,
          gapTooltipPrefix: labels.gapTooltipPrefix,
          repairTimelineHint: labels.repairTimelineHint,
          repairTimelineBtn: labels.repairTimelineBtn,
          repairingBtn: labels.repairingBtn,
        }}
        timelineTrackRef={timelineTrackRef}
        timelineNeedleRef={timelineNeedleRef}
        timelineClockRef={timelineClockRef}
        formatSegmentCaption={formatSegmentCaption}
        onPointerDown={onTimelinePointerDown}
        onPointerMove={onTimelinePointerMove}
        onPointerUp={onTimelinePointerUp}
        onPointerCancel={onTimelinePointerCancel}
        onPointerLeave={onTimelinePointerLeave}
        onKeyDown={onTimelineKeyDown}
        onRepairAll={onRepairAll}
      />

      {/* Primary Transport & Caption Bar (Always tidy & single-level) */}
      <div className="bg-zinc-950 border-t border-zinc-800/90 flex flex-col">
        {showCaptionBar && (
          <div className="h-0.5 w-full bg-zinc-900 overflow-hidden">
            <div
              ref={belowProgressBarRef}
              className="h-full w-full bg-emerald-500 will-change-transform"
              style={{
                transformOrigin: captionDirection === "rtl" ? "right center" : "left center",
              }}
            />
          </div>
        )}

        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
          {/* Track Label + Active Cue Timing */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 min-w-0">
              <Captions className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[160px]">
                {isImportedSubtitles
                  ? importedSubtitleFileName || labels.importSrtBtn
                  : targetCaptionLabel}
              </span>
            </span>
            {activeSegment && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-mono tabular-nums text-zinc-400 whitespace-nowrap shrink-0">
                  {formatVideoClock(activeSegment.startSec)} – {formatVideoClock(activeSegment.endSec)}
                </span>
              </>
            )}
          </div>

          {/* Organized Primary Playback Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {hasSegments && (
              <div className="inline-flex items-center bg-zinc-900 border border-zinc-800 rounded-md overflow-hidden">
                <button
                  type="button"
                  onClick={() => onStepSentence(-1)}
                  title={labels.prevBtn}
                  aria-label={labels.prevBtn}
                  className="px-1.5 py-1 hover:bg-zinc-800 text-zinc-300 transition-colors cursor-pointer"
                >
                  {uiLang === "ar" ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronLeft className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onStepSentence(0)}
                  disabled={!activeSegment}
                  title={labels.replayBtn}
                  aria-label={labels.replayBtn}
                  className="px-1.5 py-1 hover:bg-zinc-800 disabled:opacity-40 text-zinc-300 border-x border-zinc-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onStepSentence(1)}
                  title={labels.nextBtn}
                  aria-label={labels.nextBtn}
                  className="px-1.5 py-1 hover:bg-zinc-800 text-zinc-300 transition-colors cursor-pointer"
                >
                  {uiLang === "ar" ? (
                    <ChevronLeft className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}

            {hasSegments && (
              <button
                type="button"
                onClick={onToggleLoopSentence}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  loopSentence
                    ? "bg-emerald-950/75 text-emerald-300 border-emerald-800"
                    : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                }`}
              >
                <Repeat className="w-3 h-3" />
                <span>{labels.loopSentenceBtn}</span>
              </button>
            )}

            <div className="inline-flex items-center bg-zinc-900 border border-zinc-800 rounded-md overflow-hidden">
              {([0.75, 1, 1.25, 1.5] as const).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onChangePlaybackRate(rate)}
                  className={`px-1.5 py-1 text-[10px] font-mono tabular-nums font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    playbackRate === rate
                      ? "bg-zinc-800 text-emerald-300"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            {!isImportedSubtitles && (
              <button
                type="button"
                onClick={onToggleShowOriginal}
                aria-pressed={showOriginalText}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  showOriginalText
                    ? "bg-emerald-950/75 text-emerald-300 border-emerald-800"
                    : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                }`}
              >
                <Languages className="w-3 h-3" />
                <span>{labels.showOriginalLabel}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleShowCaptionBar}
              title={showCaptionBar ? labels.toggleBarHide : labels.toggleBarShow}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {showCaptionBar ? (
                <EyeOff className="w-3 h-3" />
              ) : (
                <Eye className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">
                {showCaptionBar ? labels.toggleBarHide : labels.toggleBarShow}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAppearanceOpen((prev) => !prev)}
              aria-expanded={appearanceOpen}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                appearanceOpen
                  ? "bg-zinc-800 text-emerald-300 border-zinc-700"
                  : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:text-white"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{labels.appearanceSettingsBtn}</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${
                  appearanceOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
        </div>

        {/* Collapsible Appearance & Sync Settings Panel */}
        {appearanceOpen && (
          <div className="px-4 py-3 bg-zinc-900/70 border-t border-zinc-800/90 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[11px] text-zinc-300">
            {/* Display Mode */}
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400 whitespace-nowrap shrink-0">
                {labels.displayModeLabel}:
              </span>
              <div className="inline-flex items-center bg-zinc-950 border border-zinc-800 rounded-md overflow-hidden">
                {(
                  [
                    { id: "on_video", label: labels.displayOnVideo },
                    { id: "below_video", label: labels.displayBelow },
                    { id: "both", label: labels.displayBoth },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCaptionDisplayMode(opt.id)}
                    className={`px-2 py-1 text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      captionDisplayMode === opt.id
                        ? "bg-emerald-950/80 text-emerald-300"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Position + Style when overlay active */}
            {(captionDisplayMode === "on_video" || captionDisplayMode === "both") && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400 whitespace-nowrap shrink-0">
                    {labels.captionPositionLabel}:
                  </span>
                  <div className="inline-flex items-center bg-zinc-950 border border-zinc-800 rounded-md overflow-hidden">
                    {(
                      [
                        { id: "bottom", label: labels.posBottom },
                        { id: "top", label: labels.posTop },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => onChangeOverlayPosition(pos.id)}
                        className={`px-2 py-1 text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          overlayPosition === pos.id
                            ? "bg-zinc-800 text-emerald-300"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400 whitespace-nowrap shrink-0">
                    {labels.captionStyleLabel}:
                  </span>
                  <div className="inline-flex items-center bg-zinc-950 border border-zinc-800 rounded-md overflow-hidden">
                    {(
                      [
                        { id: "box", label: labels.styleBox },
                        { id: "cinema", label: labels.styleCinema },
                        { id: "outline", label: labels.styleOutline },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onChangeCaptionStyle(st.id)}
                        className={`px-2 py-1 text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          captionStyle === st.id
                            ? "bg-zinc-800 text-emerald-300"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Text Size */}
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-400 whitespace-nowrap shrink-0">
                {labels.captionSizeLabel}:
              </span>
              <div className="inline-flex items-center bg-zinc-950 border border-zinc-800 rounded-md overflow-hidden">
                {(["sm", "md", "lg"] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeCaptionFontSize(sz)}
                    className={`px-2 py-1 text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      captionFontSize === sz
                        ? "bg-zinc-800 text-emerald-300"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {sz === "sm"
                      ? labels.sizeSmall
                      : sz === "md"
                      ? labels.sizeMedium
                      : labels.sizeLarge}
                  </button>
                ))}
              </div>
            </div>

            {/* Word Follow */}
            {!isImportedSubtitles && (
              <button
                type="button"
                onClick={onToggleWordFollow}
                aria-pressed={wordFollow}
                className={`px-2.5 py-1 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  wordFollow
                    ? "bg-emerald-950/75 text-emerald-300 border-emerald-800"
                    : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                }`}
              >
                {labels.wordFollowLabel}
              </button>
            )}

            {/* Sync Offset Micro-Nudge */}
            <div className="inline-flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-md px-2 py-0.5">
              <span className="text-[10px] text-zinc-400 whitespace-nowrap">
                {labels.syncLabel}
              </span>
              <button
                type="button"
                onClick={() => onNudgeSyncOffset(-0.5)}
                className="px-1.5 py-0.5 hover:text-white cursor-pointer"
                aria-label="Sync -0.5s"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => onNudgeSyncOffset(null)}
                className="font-mono tabular-nums text-[10px] text-zinc-200 min-w-[38px] text-center cursor-pointer"
              >
                {syncOffsetSec > 0
                  ? `+${syncOffsetSec.toFixed(1)}s`
                  : `${syncOffsetSec.toFixed(1)}s`}
              </button>
              <button
                type="button"
                onClick={() => onNudgeSyncOffset(0.5)}
                className="px-1.5 py-0.5 hover:text-white cursor-pointer"
                aria-label="Sync +0.5s"
              >
                +
              </button>
            </div>
          </div>
        )}

        {/* Active Cue / Next-Cue Below-Video Monitor */}
        {showCaptionBar &&
          (captionDisplayMode === "on_video" ? (
            <div
              dir={captionDirection}
              className="px-4 py-2.5 border-t border-zinc-900 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400"
            >
              {!activeSegment ? (
                <span>
                  {isImportedSubtitles
                    ? labels.importedStatus
                    : isArabicTarget
                    ? liveStatus === "listening"
                      ? labels.captionSilent
                      : labels.captionWaiting
                    : `${targetCaptionLabel} · …`}
                </span>
              ) : smartTracking.nextSegment ? (
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="font-semibold text-emerald-400 shrink-0">
                    {isImportedSubtitles || isArabicTarget ? labels.nextCueLabel : "→"}
                  </span>
                  <span className="truncate text-zinc-300">
                    {formatSegmentCaption(smartTracking.nextSegment).replace(/\s*\n+\s*/g, " ")}
                  </span>
                </div>
              ) : (
                <span className="text-zinc-400 truncate">
                  {activeDisplayedText.replace(/\s*\n+\s*/g, " ")}
                </span>
              )}
            </div>
          ) : (
            <div
              dir={captionDirection}
              className="px-5 py-4 min-h-[112px] border-t border-zinc-900 flex flex-col justify-center gap-2"
            >
              {activeSegment && activeDisplayedText ? (
                <>
                  <p
                    ref={belowWordsWrapRef}
                    className={`${captionFontSizeClass} font-bold leading-relaxed text-white whitespace-pre-line transition-opacity ${
                      smartTracking.isBridgedHold ? "opacity-85" : "opacity-100"
                    }`}
                  >
                    {!isImportedSubtitles &&
                    wordFollow &&
                    !smartTracking.isBridgedHold &&
                    activeCaptionWords.length > 1 ? (
                      activeCaptionWords.map((word, idx) => (
                        <span key={`${activeSegment.id}-w-${idx}`}>
                          <span data-word-idx={idx}>{word}</span>
                          {idx < activeCaptionWords.length - 1 ? " " : ""}
                        </span>
                      ))
                    ) : (
                      <span className="text-white">{activeDisplayedText}</span>
                    )}
                  </p>

                  {canShowOriginalForSegment(activeSegment) && (
                    <p
                      dir={sourceDirection}
                      className="text-xs sm:text-sm text-zinc-400 leading-relaxed whitespace-pre-line"
                    >
                      {activeSegment.originalText}
                    </p>
                  )}

                  {smartTracking.nextSegment && (
                    <div className="pt-1.5 mt-0.5 border-t border-zinc-900 flex items-baseline gap-2 text-xs text-zinc-500">
                      <span className="font-semibold text-zinc-400 shrink-0">
                        {isImportedSubtitles || isArabicTarget ? labels.nextCueLabel : "→"}
                      </span>
                      <span className="truncate">
                        {formatSegmentCaption(smartTracking.nextSegment).replace(/\s*\n+\s*/g, " ")}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col gap-1">
                  <p className="text-sm text-zinc-400">
                    {isImportedSubtitles
                      ? labels.importedStatus
                      : isArabicTarget
                      ? liveStatus === "listening"
                        ? labels.captionSilent
                        : labels.captionWaiting
                      : `${targetCaptionLabel} · …`}
                  </p>
                  {smartTracking.nextSegment && (
                    <p className="text-xs text-zinc-500">
                      <span className="font-semibold text-zinc-400">
                        {isImportedSubtitles || isArabicTarget ? labels.nextCueLabel : "→"}{" "}
                      </span>
                      {formatSegmentCaption(smartTracking.nextSegment).replace(/\s*\n+\s*/g, " ")}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}

        {/* Keyboard shortcuts bar */}
        <div className="px-4 py-1.5 bg-zinc-950 border-t border-zinc-900 text-[10px] text-zinc-500 hidden sm:block">
          {labels.shortcutsHint}
        </div>
      </div>
    </div>
  );
}
