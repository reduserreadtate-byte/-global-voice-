import React, { useRef, useState } from "react";
import { AlertCircle, Check, Copy, FileAudio, Loader2, Upload, X } from "lucide-react";
import { STUDIO_LANGUAGES, type LanguageId, type UiLang } from "../data/studioPresets";
import { transcribeMedia, type TranscribeMode } from "../services/geminiService";
import { prepareMediaForTranscription } from "../utils/audioExtractor";

interface TranscribeModalProps {
  open: boolean;
  uiLang: UiLang;
  onClose: () => void;
  onInsertText: (text: string) => void;
}

export const TranscribeModal: React.FC<TranscribeModalProps> = ({
  open,
  uiLang,
  onClose,
  onInsertText,
}) => {
  const isAr = uiLang === "ar";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [languageHint, setLanguageHint] = useState<LanguageId | "auto">("auto");
  const [mode, setMode] = useState<TranscribeMode>("clean");
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [resultText, setResultText] = useState("");
  const [detectedLang, setDetectedLang] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleTranscribe = async () => {
    if (!selectedFile) return;
    setBusy(true);
    setErrorMsg("");
    setResultText("");
    setDetectedLang("");
    try {
      setProgressText(isAr ? "جارٍ استخراج وتنقية الصوت..." : "Extracting & enhancing audio...");
      const { chunks } = await prepareMediaForTranscription(selectedFile, 45);
      if (!chunks.length) {
        throw new Error(isAr ? "لم يتم العثور على صوت داخل الملف." : "No audio track detected.");
      }

      const pieces: string[] = [];
      let detected = "";
      let prevContext = "";

      for (let i = 0; i < chunks.length; i += 1) {
        setProgressText(
          isAr
            ? `جارٍ التفريغ (${i + 1} من ${chunks.length})...`
            : `Transcribing (${i + 1} of ${chunks.length})...`
        );
        const chunk = chunks[i];
        const res = await transcribeMedia({
          audioBase64: chunk.audioBase64,
          mimeType: chunk.mimeType,
          languageHint,
          mode,
          chunkOffsetSec: chunk.offsetSec,
          chunkDurationSec: chunk.durationSec,
          previousContext: prevContext,
        });
        if (res.detectedLanguage && !detected) detected = res.detectedLanguage;
        if (res.text.trim()) {
          pieces.push(res.text.trim());
          prevContext = res.text.trim().slice(-240);
        }
      }

      setDetectedLang(detected);
      setResultText(pieces.join("\n\n"));
      setProgressText("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAr
          ? "حدث خطأ أثناء تفريغ الملف."
          : "Failed to transcribe file."
      );
      setProgressText("");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!resultText) return;
    await navigator.clipboard.writeText(resultText).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? "تفريغ ملف صوتي أو فيديو" : "Transcribe Audio or Video"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isAr
                ? "استخرج النص بدقة عالية وأدرجه مباشرة في محرر الاستوديو"
                : "Extract accurate text from media and insert it directly into the editor"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق" : "Close"}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-sm text-slate-700 transition hover:border-teal-500 hover:bg-teal-50/40 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-200 dark:hover:border-teal-500"
          >
            {selectedFile ? (
              <>
                <FileAudio className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                <span className="truncate font-medium">{selectedFile.name}</span>
              </>
            ) : (
              <>
                <Upload className="h-5 w-5 text-slate-400" />
                <span>
                  {isAr ? "اختر ملف صوت أو فيديو (MP3, WAV, M4A, MP4, WebM)" : "Select audio or video file (MP3, WAV, M4A, MP4, WebM)"}
                </span>
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              setSelectedFile(f);
              setErrorMsg("");
            }}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {isAr ? "اللغة المتوقعة" : "Language hint"}
              </span>
              <select
                value={languageHint}
                onChange={(e) => setLanguageHint(e.target.value as LanguageId | "auto")}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="auto">{isAr ? "كشف تلقائي" : "Auto detect"}</option>
                {STUDIO_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {isAr ? l.labelAr : l.labelEn}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {isAr ? "نمط التفريغ" : "Transcription mode"}
              </span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as TranscribeMode)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="clean">{isAr ? "نص منقّح وسلس" : "Clean readable text"}</option>
                <option value="exact">{isAr ? "تفريغ حرفي كامل" : "Exact verbatim"}</option>
                <option value="subtitles">{isAr ? "مقسّم كترجمات" : "Subtitle phrasing"}</option>
              </select>
            </label>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {progressText && (
            <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{progressText}</span>
            </div>
          )}

          {resultText && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {detectedLang
                    ? `${isAr ? "اللغة المكتشفة:" : "Detected:"} ${detectedLang}`
                    : isAr
                    ? "النص المستخرج"
                    : "Transcript"}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-teal-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? (isAr ? "تم النسخ" : "Copied") : isAr ? "نسخ" : "Copy"}</span>
                </button>
              </div>
              <textarea
                value={resultText}
                onChange={(e) => setResultText(e.target.value)}
                rows={6}
                dir="auto"
                className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {isAr ? "إلغاء" : "Cancel"}
          </button>
          {resultText && (
            <button
              type="button"
              onClick={() => {
                onInsertText(resultText);
                onClose();
              }}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              {isAr ? "إدراج في المحرر" : "Insert in editor"}
            </button>
          )}
          <button
            type="button"
            disabled={!selectedFile || busy}
            onClick={handleTranscribe}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{isAr ? "بدء التفريغ" : "Start transcription"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
