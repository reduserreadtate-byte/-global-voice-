import { useState, type MutableRefObject, type RefObject } from "react";
import {
  Captions,
  Check,
  Copy,
  Download,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import type { VideoTranslatedSegment } from "../../services/geminiService";
import {
  detectTextDirection,
  formatVideoClock,
  type SmartTrackingState,
  type TimelineDiagnosticsResult,
} from "../../utils/videoLiveAudio";

interface TranscriptPanelProps {
  segments: VideoTranslatedSegment[];
  filteredSegments: VideoTranslatedSegment[];
  activeSegment: VideoTranslatedSegment | null;
  smartTracking: SmartTrackingState;
  timelineDiagnostics: TimelineDiagnosticsResult;
  currentTimeSec: number;
  autoFollow: boolean;
  transcriptSearch: string;
  transcriptFilter: "all" | "review";
  isImportedSubtitles: boolean;
  importedSubtitleFileName: string;
  detectedSourceLanguage: string;
  targetPromptLabel: string;
  isRtlTarget: boolean;
  isRetranslating: boolean;
  copiedTranscript: boolean;
  activeVideoSrc: string | null;
  hasCorsIssue: boolean;
  isRepairingTimeline: boolean;
  isAnalyzingAccurate: boolean;
  repairingSegmentId: string | null;
  isExportingVideo: boolean;
  editingSegmentId: string | null;
  editingDraftText: string;
  editingStartSec: number;
  editingEndSec: number;
  labels: {
    transcriptTitle: string;
    transcriptHint: string;
    transcriptEmpty: string;
    noSearchMatch: string;
    jumpActiveBtn: string;
    autoFollowBtn: string;
    importSrtBtn: string;
    addCueBtn: string;
    addCuePlaceholder: string;
    retranslateBtn: string;
    copyBtn: string;
    copied: string;
    downloadTxtBtn: string;
    downloadSrtBtn: string;
    clearBtn: string;
    searchPlaceholder: string;
    clearSearchBtn: string;
    filterAllBtn: string;
    filterReviewBtn: string;
    importedBadge: string;
    importedResumeAiBtn: string;
    needsReviewLabel: string;
    repairSegmentBtn: string;
    editSegmentBtn: string;
    deleteSegmentBtn: string;
    timingStartLabel: string;
    timingEndLabel: string;
    alignNowBtn: string;
    saveSegmentBtn: string;
    cancelEditBtn: string;
    segmentsCountLabel: string;
    exportingBtn: string;
    downloadVideoBtn: string;
    sendToStudioBtn: string;
  };
  transcriptContainerRef: RefObject<HTMLDivElement | null>;
  segmentRowRefs: MutableRefObject<Record<string, HTMLDivElement | null>>;
  activeRowProgressBarRef: RefObject<HTMLDivElement | null>;
  activeRowPctRef: RefObject<HTMLSpanElement | null>;
  formatSegmentCaption: (seg: VideoTranslatedSegment | null) => string;
  canShowOriginalForSegment: (seg: VideoTranslatedSegment | null) => boolean;
  onScrollToActive: (segId: string) => void;
  onToggleAutoFollow: () => void;
  onPickSubtitleFile: () => void;
  onRetranslateAll: () => void;
  onCopyAll: () => void;
  onDownloadTxt: () => void;
  onDownloadSrt: () => void;
  onClearAll: () => void;
  onSearchChange: (val: string) => void;
  onFilterChange: (val: "all" | "review") => void;
  onResumeAiFromImported: () => void;
  onJumpToSegment: (seg: VideoTranslatedSegment) => void;
  onRepairSingleSegment: (seg: VideoTranslatedSegment) => void;
  onStartEditSegment: (seg: VideoTranslatedSegment) => void;
  onEditingDraftChange: (val: string) => void;
  onEditingStartChange: (updater: (prev: number) => number) => void;
  onEditingEndChange: (updater: (prev: number) => number) => void;
  onAlignEditingToPlayhead: () => void;
  onSaveEditSegment: (segId: string) => void;
  onCancelEditSegment: () => void;
  onDeleteSegment: (segId: string) => void;
  onAddManualSegment: (text: string, startSec: number, endSec: number) => void;
  onExportVideo: () => void;
  onSendToStudio: () => void;
}

export function TranscriptPanel({
  segments,
  filteredSegments,
  activeSegment,
  smartTracking,
  timelineDiagnostics,
  currentTimeSec,
  autoFollow,
  transcriptSearch,
  transcriptFilter,
  isImportedSubtitles,
  importedSubtitleFileName,
  detectedSourceLanguage,
  targetPromptLabel,
  isRtlTarget,
  isRetranslating,
  copiedTranscript,
  activeVideoSrc,
  hasCorsIssue,
  isRepairingTimeline,
  isAnalyzingAccurate,
  repairingSegmentId,
  isExportingVideo,
  editingSegmentId,
  editingDraftText,
  editingStartSec,
  editingEndSec,
  labels,
  transcriptContainerRef,
  segmentRowRefs,
  activeRowProgressBarRef,
  activeRowPctRef,
  formatSegmentCaption,
  canShowOriginalForSegment,
  onScrollToActive,
  onToggleAutoFollow,
  onPickSubtitleFile,
  onRetranslateAll,
  onCopyAll,
  onDownloadTxt,
  onDownloadSrt,
  onClearAll,
  onSearchChange,
  onFilterChange,
  onResumeAiFromImported,
  onJumpToSegment,
  onRepairSingleSegment,
  onStartEditSegment,
  onEditingDraftChange,
  onEditingStartChange,
  onEditingEndChange,
  onAlignEditingToPlayhead,
  onSaveEditSegment,
  onCancelEditSegment,
  onDeleteSegment,
  onAddManualSegment,
  onExportVideo,
  onSendToStudio,
}: TranscriptPanelProps) {
  const [isAddingCue, setIsAddingCue] = useState(false);
  const [newCueText, setNewCueText] = useState("");
  const [newCueStartSec, setNewCueStartSec] = useState(0);

  const handleOpenAddCue = () => {
    setNewCueStartSec(Number(Math.max(0, currentTimeSec).toFixed(2)));
    setNewCueText("");
    setIsAddingCue(true);
  };

  const handleSubmitNewCue = () => {
    const trimmed = newCueText.trim();
    if (!trimmed) {
      setIsAddingCue(false);
      return;
    }
    const start = Number(Math.max(0, newCueStartSec).toFixed(2));
    const end = Number((start + 2.5).toFixed(2));
    onAddManualSegment(trimmed, start, end);
    setNewCueText("");
    setIsAddingCue(false);
  };

  return (
    <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl flex flex-col overflow-hidden min-h-[360px] max-h-[650px]">
      {/* Panel Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-zinc-800 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              {labels.transcriptTitle}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              {labels.transcriptHint}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeSegment && (
              <button
                type="button"
                onClick={() => onScrollToActive(activeSegment.id)}
                title={labels.jumpActiveBtn}
                className="px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/50 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {labels.jumpActiveBtn}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleAutoFollow}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                autoFollow
                  ? "bg-teal-50 dark:bg-emerald-950/60 text-teal-800 dark:text-emerald-300 border-teal-200 dark:border-emerald-800"
                  : "bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800"
              }`}
            >
              {labels.autoFollowBtn}
            </button>

            <button
              type="button"
              onClick={handleOpenAddCue}
              title={labels.addCueBtn}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>{labels.addCueBtn}</span>
            </button>

            <button
              type="button"
              onClick={onPickSubtitleFile}
              title={labels.importSrtBtn}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-3 h-3" />
              <span>{labels.importSrtBtn}</span>
            </button>

            {segments.length > 0 && (
              <>
                {!isImportedSubtitles && (
                  <button
                    type="button"
                    onClick={onRetranslateAll}
                    disabled={isRetranslating}
                    title={labels.retranslateBtn}
                    aria-label={labels.retranslateBtn}
                    className="p-1.5 text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRetranslating ? "animate-spin" : ""}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onCopyAll}
                  title={labels.copyBtn}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedTranscript ? (
                    <Check className="w-3 h-3 text-teal-700 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedTranscript ? labels.copied : labels.copyBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={onDownloadTxt}
                  title={labels.downloadTxtBtn}
                  className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  TXT
                </button>

                <button
                  type="button"
                  onClick={onDownloadSrt}
                  title={labels.downloadSrtBtn}
                  className="px-2 py-1 text-[11px] font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  SRT
                </button>

                <button
                  type="button"
                  onClick={onClearAll}
                  title={labels.clearBtn}
                  aria-label={labels.clearBtn}
                  className="p-1.5 text-slate-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Inline Add-Cue Composer */}
        {isAddingCue && (
          <div className="p-2.5 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-400">
              <span className="font-mono tabular-nums font-semibold">
                {formatVideoClock(newCueStartSec)} – {formatVideoClock(newCueStartSec + 2.5)}
              </span>
              <button
                type="button"
                onClick={() => setIsAddingCue(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                autoFocus
                dir={isRtlTarget ? "rtl" : "auto"}
                value={newCueText}
                onChange={(e) => setNewCueText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSubmitNewCue();
                  } else if (e.key === "Escape") {
                    setIsAddingCue(false);
                  }
                }}
                placeholder={labels.addCuePlaceholder}
                className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={handleSubmitNewCue}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                {labels.saveSegmentBtn}
              </button>
            </div>
          </div>
        )}

        {/* Search & Filter Row */}
        {(segments.length > 2 || timelineDiagnostics.reviewCount > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {segments.length > 2 && (
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={transcriptSearch}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={labels.searchPlaceholder}
                  className="w-full ps-8 pe-8 py-1.5 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                />
                {transcriptSearch && (
                  <button
                    type="button"
                    onClick={() => onSearchChange("")}
                    aria-label={labels.clearSearchBtn}
                    title={labels.clearSearchBtn}
                    className="absolute end-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {timelineDiagnostics.reviewCount > 0 && (
              <div className="inline-flex items-center bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onFilterChange("all")}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    transcriptFilter === "all"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  {labels.filterAllBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onFilterChange("review")}
                  className={`px-2 py-1 text-[11px] font-semibold tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    transcriptFilter === "review"
                      ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 shadow-xs"
                      : "text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-200"
                  }`}
                >
                  {labels.filterReviewBtn} ({timelineDiagnostics.reviewCount})
                </button>
              </div>
            )}
          </div>
        )}

        {/* Imported Subtitle Verbatim Status */}
        {isImportedSubtitles && (
          <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-teal-800 dark:text-emerald-300 font-medium truncate max-w-[260px]">
              {importedSubtitleFileName
                ? `${importedSubtitleFileName} · ${labels.importedBadge}`
                : labels.importedBadge}
            </span>
            <button
              type="button"
              onClick={onResumeAiFromImported}
              className="px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {labels.importedResumeAiBtn}
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Segment List */}
      <div
        ref={transcriptContainerRef}
        className="relative flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800/80"
      >
        {segments.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            <Captions className="w-8 h-8 text-slate-300 dark:text-zinc-700 mb-2.5" />
            <p>{labels.transcriptEmpty}</p>
          </div>
        ) : filteredSegments.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center px-6 py-12 text-xs text-slate-500 dark:text-zinc-400">
            {labels.noSearchMatch}
          </div>
        ) : (
          filteredSegments.map((seg) => {
            const isActive = activeSegment?.id === seg.id;
            const isEditing = editingSegmentId === seg.id;
            const rowNeedsReview = timelineDiagnostics.reviewById.has(seg.id);
            const rowOrderIndex = segments.findIndex((item) => item.id === seg.id);
            const rowText = formatSegmentCaption(seg);
            const rowDir = detectTextDirection(
              rowText,
              isImportedSubtitles ? "" : targetPromptLabel
            );
            const rowOrigDir = detectTextDirection(
              seg.originalText,
              detectedSourceLanguage
            );

            return (
              <div
                key={seg.id}
                ref={(el) => {
                  segmentRowRefs.current[seg.id] = el;
                }}
                className={`group/row w-full px-4 py-3 text-start transition-colors ${
                  isActive
                    ? "bg-teal-50/90 dark:bg-emerald-950/50"
                    : rowNeedsReview
                    ? "bg-amber-50/55 dark:bg-amber-950/20 hover:bg-amber-50/90 dark:hover:bg-amber-950/35"
                    : "hover:bg-slate-50 dark:hover:bg-zinc-800/45"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    {rowOrderIndex >= 0 && (
                      <span className="font-mono text-[10px] font-medium tabular-nums text-slate-400 dark:text-zinc-500 select-none shrink-0">
                        {rowOrderIndex + 1}.
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onJumpToSegment(seg)}
                      className={`font-mono text-[11px] font-semibold tabular-nums cursor-pointer ${
                        isActive
                          ? "text-teal-800 dark:text-emerald-300"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      {formatVideoClock(seg.startSec)} – {formatVideoClock(seg.endSec)}
                    </button>
                    {rowNeedsReview && (
                      <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                        · {labels.needsReviewLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isActive && (
                      <span
                        ref={activeRowPctRef}
                        className="font-mono text-[10px] font-semibold tabular-nums text-teal-700 dark:text-emerald-400"
                      >
                        {smartTracking.progressPct}%
                      </span>
                    )}
                    {!isImportedSubtitles && (
                      <button
                        type="button"
                        onClick={() => onRepairSingleSegment(seg)}
                        disabled={
                          !activeVideoSrc ||
                          isRepairingTimeline ||
                          isAnalyzingAccurate ||
                          Boolean(repairingSegmentId) ||
                          hasCorsIssue
                        }
                        title={labels.repairSegmentBtn}
                        aria-label={labels.repairSegmentBtn}
                        className={`p-1 rounded transition-colors disabled:opacity-40 cursor-pointer ${
                          rowNeedsReview
                            ? "text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200 opacity-100"
                            : "text-slate-400 dark:text-zinc-500 hover:text-teal-700 dark:hover:text-emerald-400 opacity-80 group-hover/row:opacity-100"
                        }`}
                      >
                        {repairingSegmentId === seg.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Wrench className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onStartEditSegment(seg)}
                      title={labels.editSegmentBtn}
                      aria-label={labels.editSegmentBtn}
                      className="p-1 text-slate-400 dark:text-zinc-500 hover:text-teal-700 dark:hover:text-emerald-400 rounded transition-colors opacity-80 group-hover/row:opacity-100 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSegment(seg.id)}
                      title={labels.deleteSegmentBtn}
                      aria-label={labels.deleteSegmentBtn}
                      className="p-1 text-slate-400 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors opacity-80 group-hover/row:opacity-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex flex-col gap-2 mt-1">
                    <textarea
                      rows={2}
                      dir={rowDir}
                      value={editingDraftText}
                      onChange={(e) => onEditingDraftChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          onSaveEditSegment(seg.id);
                        } else if (e.key === "Escape") {
                          onCancelEditSegment();
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs sm:text-sm bg-white dark:bg-zinc-900 border border-teal-500/50 dark:border-emerald-500/50 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 text-slate-900 dark:text-zinc-100"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-zinc-300">
                        <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                          <span>{labels.timingStartLabel}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onEditingStartChange((v) =>
                                Math.max(0, Number((v - 0.2).toFixed(3)))
                              )
                            }
                            className="px-1 font-bold hover:text-teal-700 cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-mono tabular-nums font-medium">
                            {editingStartSec.toFixed(1)}s
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onEditingStartChange((v) =>
                                Math.min(editingEndSec - 0.2, Number((v + 0.2).toFixed(3)))
                              )
                            }
                            className="px-1 font-bold hover:text-teal-700 cursor-pointer"
                          >
                            +
                          </button>
                        </span>

                        <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                          <span>{labels.timingEndLabel}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onEditingEndChange((v) =>
                                Math.max(editingStartSec + 0.2, Number((v - 0.2).toFixed(3)))
                              )
                            }
                            className="px-1 font-bold hover:text-teal-700 cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-mono tabular-nums font-medium">
                            {editingEndSec.toFixed(1)}s
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onEditingEndChange((v) => Number((v + 0.2).toFixed(3)))
                            }
                            className="px-1 font-bold hover:text-teal-700 cursor-pointer"
                          >
                            +
                          </button>
                        </span>

                        <button
                          type="button"
                          onClick={onAlignEditingToPlayhead}
                          className="px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800 rounded whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {labels.alignNowBtn}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSaveEditSegment(seg.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {labels.saveSegmentBtn}
                        </button>
                        <button
                          type="button"
                          onClick={onCancelEditSegment}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 rounded whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {labels.cancelEditBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onJumpToSegment(seg)}
                    className="w-full text-start cursor-pointer"
                  >
                    <p
                      dir={rowDir}
                      className={`text-sm leading-relaxed whitespace-pre-line ${
                        isActive
                          ? "font-semibold text-slate-900 dark:text-zinc-50"
                          : "font-medium text-slate-800 dark:text-zinc-200"
                      }`}
                    >
                      {rowText}
                    </p>

                    {canShowOriginalForSegment(seg) && (
                      <p
                        dir={rowOrigDir}
                        className="mt-1 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed whitespace-pre-line"
                      >
                        {seg.originalText}
                      </p>
                    )}
                  </button>
                )}

                {isActive && (
                  <div className="mt-2 h-1 w-full bg-teal-200/60 dark:bg-emerald-950 rounded-full overflow-hidden">
                    <div
                      ref={activeRowProgressBarRef}
                      className="h-full w-full bg-teal-600 dark:bg-emerald-400 will-change-transform"
                      style={{
                        transformOrigin: rowDir === "rtl" ? "right center" : "left center",
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Export & Studio Handoff Dock */}
      {segments.length > 0 && (
        <div className="px-4 py-3 border-t border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
            {segments.length} · {labels.segmentsCountLabel}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {activeVideoSrc && !hasCorsIssue && (
              <button
                type="button"
                onClick={onExportVideo}
                disabled={isExportingVideo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isExportingVideo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {isExportingVideo ? labels.exportingBtn : labels.downloadVideoBtn}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onSendToStudio}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{labels.sendToStudioBtn}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
