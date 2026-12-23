import React, { useRef } from "react";
import {
  FileText,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { UiLang } from "../../data/studioPresets";
import type { CaptionPosition, CaptionVisualStyle } from "../../utils/videoExportWithCaptions";
import {
  detectTextDirection,
  formatVideoClock,
  type TimelineDiagnostics,
  type TimelineSegmentLike,
} from "../../utils/videoLiveAudio";
import { SpeechTimelineBar } from "./SpeechTimelineBar";

export type CaptionDisplayMode = "translated" | "bilingual" | "original" | "hidden";

interface VideoStagePlayerProps {
  uiLang: UiLang;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stageRef: React.RefObject<HTMLDivElement | null>;
  videoSrc: string;
  videoTitle: string;
  isPlaying: boolean;
  isMuted: boolean;
  isFullscreen: boolean;
  currentTimeSec: number;
  durationSec: number;
  playbackRate: number;
  activeSegment: TimelineSegmentLike | null;
  upcomingSegment: TimelineSegmentLike | null;
  wordProgress: number;
  segments: TimelineSegmentLike[];
  diagnostics: TimelineDiagnostics;
  syncOffsetSec: number;
  captionMode: CaptionDisplayMode;
  captionPosition: CaptionPosition;
  captionStyle: CaptionVisualStyle;
  captionSizeScale: number;
  wordFollow: boolean;
  showAppearance: boolean;
  isRepairing: boolean;
  canRepair: boolean;
  loopActiveCue: boolean;
  onToggleLoopActiveCue: () => void;
  onToggleAppearance: () => void;
  onSelectVideoFile: (file: File) => void;
  onSelectSubtitleFile: (file: File) => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onSeek: (sec: number) => void;
  onCyclePlaybackRate: () => void;
  onSyncOffsetChange: (offset: number) => void;
  onCaptionModeChange: (mode: CaptionDisplayMode) => void;
  onCaptionPositionChange: (pos: CaptionPosition) => void;
  onCaptionStyleChange: (style: CaptionVisualStyle) => void;
  onCaptionSizeChange: (scale: number) => void;
  onWordFollowChange: (enabled: boolean) => void;
  onRepairTimeline: () => void;
}

export const VideoStagePlayer: React.FC<VideoStagePlayerProps> = ({
  uiLang,
  videoRef,
  stageRef,
  videoSrc,
  videoTitle,
  isPlaying,
  isMuted,
  isFullscreen,
  currentTimeSec,
  durationSec,
  playbackRate,
  activeSegment,
  upcomingSegment,
  wordProgress,
  segments,
  diagnostics,
  syncOffsetSec,
  captionMode,
  captionPosition,
  captionStyle,
  captionSizeScale,
  wordFollow,
  showAppearance,
  isRepairing,
  canRepair,
  loopActiveCue,
  onToggleLoopActiveCue,
  onToggleAppearance,
  onSelectVideoFile,
  onSelectSubtitleFile,
  onTogglePlay,
  onToggleMute,
  onToggleFullscreen,
  onSeek,
  onCyclePlaybackRate,
  onSyncOffsetChange,
  onCaptionModeChange,
  onCaptionPositionChange,
  onCaptionStyleChange,
  onCaptionSizeChange,
  onWordFollowChange,
  onRepairTimeline,
}) => {
  const isAr = uiLang === "ar";
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const subInputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files || []);
    for (const file of files) {
      if (/\.(srt|vtt|ass|ssa)$/i.test(file.name)) {
        onSelectSubtitleFile(file);
      } else if (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|m4v|avi)$/i.test(file.name)) {
        onSelectVideoFile(file);
      }
    }
  };

  const renderTranslatedCaptionText = (text: string) => {
    const clean = text.trim();
    if (!clean) return null;
    if (!wordFollow) {
      return <span className="whitespace-pre-line">{clean}</span>;
    }

    const lines = clean.split("\n");
    const allWords = clean.split(/\s+/).filter(Boolean);
    const activeCount = Math.max(1, Math.round(wordProgress * allWords.length));
    let runningIdx = 0;

    return (
      <>
        {lines.map((line, lIdx) => {
          const words = line.split(/\s+/).filter(Boolean);
          return (
            <span key={lIdx} className="block">
              {words.map((w, wIdx) => {
                const idx = runningIdx;
                runningIdx += 1;
                const lit = idx < activeCount;
                return (
                  <span
                    key={`${lIdx}-${wIdx}`}
                    className={
                      lit
                        ? "text-white transition-colors duration-100"
                        : "text-white/55 transition-colors duration-100"
                    }
                  >
                    {w}
                    {wIdx < words.length - 1 ? " " : ""}
                  </span>
                );
              })}
            </span>
          );
        })}
      </>
    );
  };

  const overlayBoxClasses =
    captionStyle === "cinema-bar"
      ? "w-full bg-black/82 px-5 py-2.5"
      : captionStyle === "outline"
      ? "max-w-[90%] px-3 py-1 [text-shadow:0_2px_4px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,1)]"
      : "max-w-[90%] rounded-lg bg-black/74 px-4 py-2 backdrop-blur-[2px]";

  const showTranslated = captionMode === "translated" || captionMode === "bilingual";
  const showOriginal = captionMode === "original" || captionMode === "bilingual";

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Stage / Dropzone */}
      <div
        ref={stageRef}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-slate-950"
      >
        {videoSrc ? (
          <>
            <video
              ref={videoRef}
              src={videoSrc}
              playsInline
              crossOrigin="anonymous"
              onClick={onTogglePlay}
              className="h-full w-full cursor-pointer object-contain"
            />

            {/* Caption overlay with generous clearance above bottom controls */}
            {captionMode !== "hidden" && activeSegment && (
              <div
                className={`pointer-events-none absolute inset-x-0 z-10 flex justify-center px-3 ${
                  captionPosition === "top" ? "top-5" : "bottom-14 sm:bottom-16"
                }`}
              >
                <div className={`text-center ${overlayBoxClasses}`}>
                  {showTranslated && activeSegment.translatedText && (
                    <div
                      dir={detectTextDirection(activeSegment.translatedText)}
                      style={{ fontSize: `${Math.round(16 * captionSizeScale)}px` }}
                      className="font-semibold leading-snug text-white"
                    >
                      {renderTranslatedCaptionText(activeSegment.translatedText)}
                    </div>
                  )}
                  {showOriginal && activeSegment.originalText && (
                    <div
                      dir={detectTextDirection(activeSegment.originalText)}
                      style={{ fontSize: `${Math.round(12.5 * captionSizeScale)}px` }}
                      className={`${
                        showTranslated && activeSegment.translatedText ? "mt-1" : ""
                      } whitespace-pre-line font-normal text-slate-200/95`}
                    >
                      {activeSegment.originalText}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Top subtle title bar inside stage */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-3 py-2 text-xs text-white/90">
              <span className="truncate font-medium">{videoTitle}</span>
              {syncOffsetSec !== 0 && (
                <span className="font-mono text-[11px] tabular-nums text-teal-300">
                  {syncOffsetSec > 0 ? `+${syncOffsetSec.toFixed(1)}s` : `${syncOffsetSec.toFixed(1)}s`}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="flex max-w-md flex-col items-center justify-center px-6 py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-teal-400">
              <Upload className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-white">
              {isAr ? "أسقط ملف فيديو أو ملف ترجمة هنا" : "Drop a video or subtitle file here"}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {isAr
                ? "يدعم MP4 و WebM و MOV، ويمكنك استيراد ملفات SRT و VTT و ASS و SSA دون أي تعديل على النص."
                : "Supports MP4, WebM, MOV, plus verbatim import of SRT, VTT, ASS, and SSA subtitle tracks."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-teal-400"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{isAr ? "اختيار فيديو" : "Choose video"}</span>
              </button>
              <button
                type="button"
                onClick={() => subInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{isAr ? "استيراد ملف ترجمة" : "Import subtitles"}</span>
              </button>
            </div>
          </div>
        )}

        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSelectVideoFile(f);
            e.target.value = "";
          }}
        />
        <input
          ref={subInputRef}
          type="file"
          accept=".srt,.vtt,.ass,.ssa,text/vtt,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSelectSubtitleFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {/* Primary Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!videoSrc}
            onClick={() => onSeek(Math.max(0, currentTimeSec - 5))}
            aria-label={isAr ? "رجوع 5 ثوانٍ" : "Back 5 seconds"}
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-200/70 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!videoSrc}
            onClick={onTogglePlay}
            aria-label={isPlaying ? (isAr ? "إيقاف" : "Pause") : isAr ? "تشغيل" : "Play"}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white transition hover:bg-teal-500 disabled:opacity-40 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
          </button>
          <button
            type="button"
            disabled={!videoSrc}
            onClick={() => onSeek(Math.min(durationSec || currentTimeSec + 5, currentTimeSec + 5))}
            aria-label={isAr ? "تقديم 5 ثوانٍ" : "Forward 5 seconds"}
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-200/70 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!videoSrc}
            onClick={onToggleMute}
            aria-label={isMuted ? (isAr ? "إلغاء الكتم" : "Unmute") : isAr ? "كتم الصوت" : "Mute"}
            className={`rounded-lg p-1.5 transition disabled:opacity-40 ${
              isMuted
                ? "text-amber-600 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-950/50"
                : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <span className="ms-1 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {formatVideoClock(currentTimeSec)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!videoSrc || !activeSegment}
            onClick={onToggleLoopActiveCue}
            title={isAr ? "تكرار الجملة الحالية (L)" : "Loop current cue (L)"}
            aria-label={isAr ? "تكرار الجملة الحالية" : "Loop current cue"}
            className={`rounded-lg border p-1.5 transition disabled:opacity-40 ${
              loopActiveCue
                ? "border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-500/70 dark:bg-teal-950/40 dark:text-teal-300"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCyclePlaybackRate}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-medium tabular-nums text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {playbackRate}x
          </button>
          <button
            type="button"
            onClick={onToggleAppearance}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              showAppearance
                ? "border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-500/70 dark:bg-teal-950/40 dark:text-teal-300"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{isAr ? "المظهر والمزامنة" : "Appearance & sync"}</span>
          </button>
          <button
            type="button"
            disabled={!videoSrc}
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? (isAr ? "إنهاء ملء الشاشة" : "Exit fullscreen") : isAr ? "ملء الشاشة" : "Fullscreen"}
            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-200/70 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Collapsible Appearance & Sync panel */}
      {showAppearance && (
        <div className="grid gap-3 border-t border-slate-200 bg-slate-50/40 p-3.5 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-slate-900/60">
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {isAr ? "وضع العرض" : "Display mode"}
            </span>
            <select
              value={captionMode}
              onChange={(e) => onCaptionModeChange(e.target.value as CaptionDisplayMode)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="translated">{isAr ? "الترجمة فقط" : "Translation only"}</option>
              <option value="bilingual">{isAr ? "ثنائي اللغة" : "Bilingual"}</option>
              <option value="original">{isAr ? "الأصلي فقط" : "Original only"}</option>
              <option value="hidden">{isAr ? "إخفاء الترجمة" : "Hidden"}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {isAr ? "الموضع" : "Position"}
            </span>
            <select
              value={captionPosition}
              onChange={(e) => onCaptionPositionChange(e.target.value as CaptionPosition)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="bottom">{isAr ? "أسفل الفيديو" : "Bottom"}</option>
              <option value="top">{isAr ? "أعلى الفيديو" : "Top"}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {isAr ? "النمط البصري" : "Style"}
            </span>
            <select
              value={captionStyle}
              onChange={(e) => onCaptionStyleChange(e.target.value as CaptionVisualStyle)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="dark-box">{isAr ? "خلفية شفافة" : "Dark box"}</option>
              <option value="outline">{isAr ? "حدّ نصي واضح" : "Outlined text"}</option>
              <option value="cinema-bar">{isAr ? "شريط سينمائي" : "Cinema bar"}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {isAr ? "حجم الخط" : "Font size"}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                value={captionSizeScale}
                onChange={(e) => onCaptionSizeChange(Number(e.target.value))}
                className="studio-slider flex-1 accent-teal-600"
              />
              <span className="w-10 text-end font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                {Math.round(captionSizeScale * 100)}%
              </span>
            </div>
          </label>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {isAr ? "إزاحة المزامنة" : "Sync offset"}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSyncOffsetChange(Number((syncOffsetSec - 0.5).toFixed(2)))}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                -0.5s
              </button>
              <button
                type="button"
                onClick={() => onSyncOffsetChange(0)}
                className="min-w-[54px] rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-teal-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-teal-300 dark:hover:bg-slate-800"
              >
                {syncOffsetSec > 0 ? `+${syncOffsetSec.toFixed(1)}s` : `${syncOffsetSec.toFixed(1)}s`}
              </button>
              <button
                type="button"
                onClick={() => onSyncOffsetChange(Number((syncOffsetSec + 0.5).toFixed(2)))}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                +0.5s
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 self-end pb-1 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={wordFollow}
              onChange={(e) => onWordFollowChange(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-teal-600"
            />
            <span>{isAr ? "تتبّع الكلمات أثناء التشغيل" : "Highlight words while playing"}</span>
          </label>
        </div>
      )}

      {/* Speech Timeline Bar */}
      <SpeechTimelineBar
        uiLang={uiLang}
        durationSec={durationSec}
        currentTimeSec={currentTimeSec}
        syncOffsetSec={syncOffsetSec}
        segments={segments}
        diagnostics={diagnostics}
        activeSegmentId={activeSegment?.id ?? null}
        isRepairing={isRepairing}
        canRepair={canRepair}
        onSeek={onSeek}
        onRepair={onRepairTimeline}
      />

      {/* Active Cue Monitor below timeline */}
      <div className="border-t border-slate-200 bg-slate-50/40 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
        {activeSegment ? (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{isAr ? "الجملة الحالية" : "Active cue"}</span>
              <span className="font-mono tabular-nums">
                {formatVideoClock(activeSegment.startSec, true)} → {formatVideoClock(activeSegment.endSec, true)}
              </span>
            </div>
            <div
              dir={detectTextDirection(activeSegment.translatedText || activeSegment.originalText)}
              className="whitespace-pre-line text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {activeSegment.translatedText || activeSegment.originalText}
            </div>
          </div>
        ) : upcomingSegment ? (
          <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">
              {isAr ? "التالي:" : "Up next:"}{" "}
              <span dir="auto" className="text-slate-700 dark:text-slate-300">
                {(upcomingSegment.translatedText || upcomingSegment.originalText).split("\n")[0]}
              </span>
            </span>
            <span className="shrink-0 font-mono tabular-nums">
              {formatVideoClock(upcomingSegment.startSec)}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {isAr
                ? "شغّل الفيديو أو استورد ملف ترجمة لمتابعة النصوص هنا."
                : "Play the video or import a subtitle file to monitor live cues here."}
            </span>
            {videoSrc && (
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                Space · ←/→ · M · L · F
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
