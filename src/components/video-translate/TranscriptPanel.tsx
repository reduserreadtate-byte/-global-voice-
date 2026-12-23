import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileDown,
  Loader2,
  Mic,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { UiLang } from "../../data/studioPresets";
import {
  detectTextDirection,
  formatVideoClock,
  type TimelineDiagnostics,
  type TimelineSegmentLike,
} from "../../utils/videoLiveAudio";

interface TranscriptPanelProps {
  uiLang: UiLang;
  segments: TimelineSegmentLike[];
  diagnostics: TimelineDiagnostics;
  activeSegmentId: string | null;
  currentTimeSec: number;
  importedFileName: string;
  isExportingVideo: boolean;
  isRetranslating: boolean;
  hasVideo: boolean;
  onJumpToSegment: (seg: TimelineSegmentLike) => void;
  onUpdateSegment: (id: string, patch: Partial<TimelineSegmentLike>) => void;
  onDeleteSegment: (id: string) => void;
  onAddCueAtPlayhead: (translatedText: string, originalText: string, durationSec: number) => void;
  onRepairSingleSegment: (seg: TimelineSegmentLike) => void;
  onRetranslateAll: () => void;
  onExportTxt: () => void;
  onExportSrt: () => void;
  onExportVtt: () => void;
  onExportVideo: () => void;
  onDubInStudio: () => void;
  onClearAll: () => void;
}

export const TranscriptPanel: React.FC<TranscriptPanelProps> = ({
  uiLang,
  segments,
  diagnostics,
  activeSegmentId,
  currentTimeSec,
  importedFileName,
  isExportingVideo,
  isRetranslating,
  hasVideo,
  onJumpToSegment,
  onUpdateSegment,
  onDeleteSegment,
  onAddCueAtPlayhead,
  onRepairSingleSegment,
  onRetranslateAll,
  onExportTxt,
  onExportSrt,
  onExportVtt,
  onExportVideo,
  onDubInStudio,
  onClearAll,
}) => {
  const isAr = uiLang === "ar";
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedAll, setCopiedAll] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "review">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTrans, setDraftTrans] = useState("");
  const [draftOrig, setDraftOrig] = useState("");
  const [draftStart, setDraftStart] = useState("0");
  const [draftEnd, setDraftEnd] = useState("0");
  const [showAddComposer, setShowAddComposer] = useState(false);
  const [newCueTrans, setNewCueTrans] = useState("");
  const [newCueOrig, setNewCueOrig] = useState("");
  const [newCueDur, setNewCueDur] = useState("3.5");

  const reviewSet = useMemo(
    () => new Set(diagnostics.reviewSegmentIds),
    [diagnostics.reviewSegmentIds]
  );

  const filteredSegments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return segments.filter((seg) => {
      if (filterMode === "review" && !reviewSet.has(seg.id)) return false;
      if (!q) return true;
      return (
        seg.translatedText.toLowerCase().includes(q) ||
        seg.originalText.toLowerCase().includes(q)
      );
    });
  }, [segments, searchQuery, filterMode, reviewSet]);

  const startEdit = (seg: TimelineSegmentLike) => {
    setEditingId(seg.id);
    setDraftTrans(seg.translatedText);
    setDraftOrig(seg.originalText);
    setDraftStart(seg.startSec.toFixed(3));
    setDraftEnd(seg.endSec.toFixed(3));
  };

  const commitEdit = () => {
    if (!editingId) return;
    const s = Math.max(0, Number(draftStart) || 0);
    const e = Math.max(s + 0.1, Number(draftEnd) || s + 1.5);
    onUpdateSegment(editingId, {
      translatedText: draftTrans,
      originalText: draftOrig,
      startSec: Number(s.toFixed(3)),
      endSec: Number(e.toFixed(3)),
    });
    setEditingId(null);
  };

  const handleAddCue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCueTrans.trim() && !newCueOrig.trim()) return;
    const dur = Math.max(0.5, Number(newCueDur) || 3.5);
    onAddCueAtPlayhead(newCueTrans.trim(), newCueOrig.trim(), dur);
    setNewCueTrans("");
    setNewCueOrig("");
    setShowAddComposer(false);
  };

  const hasImported = segments.some((s) => s.isImported);

  return (
    <div className="flex h-full min-h-[460px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
        <div className="flex items-center gap-1.5 text-xs">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? "قائمة الترجمات" : "Transcript cues"}
          </h3>
          <span className="text-slate-400">·</span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {segments.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowAddComposer((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Plus className="h-3 w-3" />
            <span>{isAr ? "إضافة سطر" : "Add cue"}</span>
          </button>
          {segments.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                const full = segments
                  .map((s) => s.translatedText || s.originalText)
                  .filter(Boolean)
                  .join("\n");
                await navigator.clipboard.writeText(full).catch(() => undefined);
                setCopiedAll(true);
                setTimeout(() => setCopiedAll(false), 1600);
              }}
              title={isAr ? "نسخ النص الكامل" : "Copy full transcript"}
              className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {copiedAll ? (
                <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          {segments.length > 0 && !hasImported && (
            <button
              type="button"
              disabled={isRetranslating}
              onClick={onRetranslateAll}
              title={isAr ? "إعادة ترجمة الكل" : "Retranslate all"}
              className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRetranslating ? "animate-spin" : ""}`} />
            </button>
          )}
          {segments.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title={isAr ? "مسح الكل" : "Clear all"}
              className="rounded-md p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Add-cue-at-playhead composer */}
      {showAddComposer && (
        <form
          onSubmit={handleAddCue}
          className="space-y-2 border-b border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {isAr ? "إضافة جملة عند الموضع الحالي" : "Add cue at playhead"}{" "}
              <span className="font-mono tabular-nums text-teal-600 dark:text-teal-400">
                {formatVideoClock(currentTimeSec, true)}
              </span>
            </span>
            <button type="button" onClick={() => setShowAddComposer(false)} className="hover:text-slate-900 dark:hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            value={newCueTrans}
            onChange={(e) => setNewCueTrans(e.target.value)}
            rows={2}
            dir="auto"
            placeholder={isAr ? "نص الترجمة..." : "Translated text..."}
            className="w-full resize-none rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCueOrig}
              onChange={(e) => setNewCueOrig(e.target.value)}
              dir="auto"
              placeholder={isAr ? "النص الأصلي (اختياري)" : "Original text (optional)"}
              className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <input
              type="number"
              min="0.5"
              max="30"
              step="0.5"
              value={newCueDur}
              onChange={(e) => setNewCueDur(e.target.value)}
              className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="shrink-0 rounded-md bg-teal-600 px-3 py-1 text-xs font-medium text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
            >
              {isAr ? "إضافة" : "Add"}
            </button>
          </div>
        </form>
      )}

      {/* Search & filter row */}
      <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 ltr:left-2.5 rtl:right-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isAr ? "بحث في الترجمات..." : "Search cues..."}
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-500 ltr:pl-8 ltr:pr-2 rtl:pl-2 rtl:pr-8 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div className="flex shrink-0 items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`rounded px-2 py-1 font-medium transition ${
              filterMode === "all"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {isAr ? "الكل" : "All"}
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("review")}
            className={`rounded px-2 py-1 font-medium transition ${
              filterMode === "review"
                ? "bg-white text-rose-600 shadow-sm dark:bg-slate-800 dark:text-rose-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {isAr ? "مراجعة" : "Review"}
            {diagnostics.reviewSegmentIds.length > 0 && (
              <span className="ms-1 font-mono tabular-nums">({diagnostics.reviewSegmentIds.length})</span>
            )}
          </button>
        </div>
      </div>

      {/* Imported verbatim notice */}
      {hasImported && (
        <div className="border-b border-sky-200/80 bg-sky-50/70 px-3.5 py-2 text-[11px] text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-300">
          {isAr
            ? `تم استيراد ${importedFileName ? `"${importedFileName}"` : "ملف الترجمة"} كما هو تماماً دون أي تعديل تلقائي.`
            : `Imported ${importedFileName ? `"${importedFileName}"` : "subtitle file"} verbatim without automatic changes.`}
        </div>
      )}

      {/* Cue list */}
      <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/80">
        {filteredSegments.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {segments.length === 0
              ? isAr
                ? "لا توجد ترجمات بعد. ابدأ الترجمة المباشرة، التحليل عالي الدقة، أو استورد ملف ترجمة."
                : "No cues yet. Start live translation, run high-accuracy analysis, or import a subtitle file."
              : isAr
              ? "لا توجد نتائج مطابقة للبحث أو التصفية."
              : "No cues match your current search or filter."}
          </div>
        ) : (
          filteredSegments.map((seg) => {
            const isActive = seg.id === activeSegmentId;
            const needsReview = reviewSet.has(seg.id);
            const isEditing = editingId === seg.id;

            return (
              <div
                key={seg.id}
                className={`group px-3.5 py-2.5 transition-colors ${
                  isActive
                    ? "bg-teal-50/80 dark:bg-teal-950/30"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={draftStart}
                        onChange={(e) => setDraftStart(e.target.value)}
                        className="w-24 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <span className="text-xs text-slate-400">→</span>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={draftEnd}
                        onChange={(e) => setDraftEnd(e.target.value)}
                        className="w-24 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <textarea
                      value={draftTrans}
                      onChange={(e) => setDraftTrans(e.target.value)}
                      rows={2}
                      dir="auto"
                      className="w-full resize-none rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={draftOrig}
                      onChange={(e) => setDraftOrig(e.target.value)}
                      dir="auto"
                      placeholder={isAr ? "النص الأصلي" : "Original text"}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded px-2.5 py-1 text-[11px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {isAr ? "إلغاء" : "Cancel"}
                      </button>
                      <button
                        type="button"
                        onClick={commitEdit}
                        className="inline-flex items-center gap-1 rounded bg-teal-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-500"
                      >
                        <Check className="h-3 w-3" />
                        <span>{isAr ? "حفظ" : "Save"}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToSegment(seg)}
                        className={`font-mono text-[11px] tabular-nums transition ${
                          isActive
                            ? "font-semibold text-teal-700 dark:text-teal-300"
                            : "text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-300"
                        }`}
                      >
                        {formatVideoClock(seg.startSec, true)} → {formatVideoClock(seg.endSec, true)}
                      </button>

                      <div className="flex items-center gap-0.5 opacity-80 transition group-hover:opacity-100">
                        {needsReview && !seg.isImported && (
                          <button
                            type="button"
                            onClick={() => onRepairSingleSegment(seg)}
                            title={isAr ? "إعادة ترجمة السطر" : "Repair cue"}
                            className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Sparkles className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(seg)}
                          title={isAr ? "تعديل" : "Edit"}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSegment(seg.id)}
                          title={isAr ? "حذف" : "Delete"}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onJumpToSegment(seg)}
                      className="text-start"
                    >
                      <div
                        dir={detectTextDirection(seg.translatedText || seg.originalText)}
                        className={`whitespace-pre-line text-sm leading-relaxed ${
                          needsReview
                            ? "text-rose-700 dark:text-rose-300"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {seg.translatedText || (
                          <span className="italic text-slate-400">
                            {isAr ? "بدون ترجمة" : "No translation"}
                          </span>
                        )}
                      </div>
                      {seg.originalText && (
                        <div
                          dir={detectTextDirection(seg.originalText)}
                          className="mt-0.5 whitespace-pre-line text-xs text-slate-500 dark:text-slate-400"
                        >
                          {seg.originalText}
                        </div>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Export Dock */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-950/60">
        <button
          type="button"
          disabled={!segments.length}
          onClick={onExportTxt}
          className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          <span>TXT</span>
        </button>
        <button
          type="button"
          disabled={!segments.length}
          onClick={onExportSrt}
          className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FileDown className="h-3.5 w-3.5" />
          <span>SRT</span>
        </button>
        <button
          type="button"
          disabled={!segments.length}
          onClick={onExportVtt}
          className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FileDown className="h-3.5 w-3.5" />
          <span>VTT</span>
        </button>
        <button
          type="button"
          disabled={!segments.length || !hasVideo || isExportingVideo}
          onClick={onExportVideo}
          className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-teal-600 px-2 py-1.5 text-[11px] font-semibold text-white transition hover:bg-teal-500 disabled:opacity-40 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
        >
          {isExportingVideo ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          <span>{isAr ? "تصدير" : "Video"}</span>
        </button>
        <button
          type="button"
          disabled={!segments.length}
          onClick={onDubInStudio}
          className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Mic className="h-3.5 w-3.5" />
          <span>{isAr ? "دبلجة" : "Dub"}</span>
        </button>
      </div>
    </div>
  );
};
