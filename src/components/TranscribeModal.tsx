import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  Check,
  Copy,
  Download,
  FileAudio,
  FileVideo,
  Languages,
  Loader2,
  MessageSquare,
  SlidersHorizontal,
  Square,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  STUDIO_LANGUAGES,
  UI_COPY,
  type LanguageId,
  type UiLang,
} from "../data/studioPresets";
import {
  transcribeMediaClient,
  type TranscribeMode,
  type TranscribeSegment,
} from "../services/geminiService";
import {
  buildSrtFromTranscriptSegments,
  extractCleanAudioWavBlob,
  extractDualDialogueFromTranscript,
  formatMediaDuration,
  isVideoLikeFile,
  prepareMediaForTranscription,
} from "../utils/audioExtractor";

interface TranscribeModalProps {
  isOpen: boolean;
  uiLang: UiLang;
  defaultLanguage: LanguageId;
  onClose: () => void;
  onApplyToEditor: (text: string) => void;
  onApplyDialogue: (speaker1Text: string, speaker2Text: string) => void;
  onSendToTranslator: (text: string) => void;
  formatApiError: (err: unknown, fallback: string) => string;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

export function TranscribeModal({
  isOpen,
  uiLang,
  defaultLanguage,
  onClose,
  onApplyToEditor,
  onApplyDialogue,
  onSendToTranslator,
  formatApiError,
}: TranscribeModalProps) {
  const t = UI_COPY[uiLang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [mode, setMode] = useState<TranscribeMode>("clean");
  const [languageHint, setLanguageHint] = useState<LanguageId | "auto">("auto");
  const [enhanceSpeech, setEnhanceSpeech] = useState<boolean>(true);
  const [customTerms, setCustomTerms] = useState<string>("");

  const [phase, setPhase] = useState<
    "idle" | "extracting" | "transcribing" | "downloading_audio"
  >("idle");
  const [extractStage, setExtractStage] = useState<
    "decoding" | "enhancing" | "chunking"
  >("decoding");
  const [chunkProgress, setChunkProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [totalDurationSec, setTotalDurationSec] = useState<number>(0);

  const [transcriptText, setTranscriptText] = useState("");
  const [segments, setSegments] = useState<TranscribeSegment[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phase === "idle") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose, phase]);

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      abortRef.current = null;
      setPhase("idle");
      setChunkProgress(null);
    }
  }, [isOpen]);

  const dualDialogue = useMemo(
    () => extractDualDialogueFromTranscript(transcriptText),
    [transcriptText]
  );

  if (!isOpen) return null;

  const isBusy = phase !== "idle";

  const handleSelectFile = (file: File | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    setErrorMessage(null);
    setInfoNotice(null);
    setTranscriptText("");
    setSegments([]);
    setTotalDurationSec(0);
    setChunkProgress(null);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    handleSelectFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    const file = e.dataTransfer.files?.[0];
    handleSelectFile(file);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
    setChunkProgress(null);
    if (transcriptText.trim()) {
      setInfoNotice(t.transcribeCancelledNotice);
    }
  };

  const handleStartExtraction = async () => {
    if (!selectedFile || isBusy) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("extracting");
    setExtractStage("decoding");
    setErrorMessage(null);
    setInfoNotice(null);
    setTranscriptText("");
    setSegments([]);
    setChunkProgress(null);

    try {
      const prepared = await prepareMediaForTranscription(selectedFile, {
        enhanceSpeech,
        onStage: (stage) => {
          if (!controller.signal.aborted) {
            setExtractStage(stage);
          }
        },
      });
      if (controller.signal.aborted) return;

      setTotalDurationSec(prepared.totalDurationSec);
      setPhase("transcribing");

      const combinedTexts: string[] = [];
      const combinedSegments: TranscribeSegment[] = [];
      const separator = mode === "clean" ? "\n\n" : "\n";
      const cleanTerms = customTerms.trim() || undefined;

      for (let i = 0; i < prepared.chunks.length; i++) {
        if (controller.signal.aborted) return;
        setChunkProgress({ current: i + 1, total: prepared.chunks.length });

        const chunk = prepared.chunks[i];
        const previousContext =
          combinedTexts.length > 0
            ? combinedTexts[combinedTexts.length - 1].slice(-280)
            : undefined;

        const res = await transcribeMediaClient({
          audioBase64: chunk.audioBase64,
          mimeType: chunk.mimeType,
          languageHint,
          mode,
          chunkOffsetSec: chunk.startSec,
          chunkDurationSec: chunk.durationSec,
          previousContext,
          customTerms: cleanTerms,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (res.text.trim()) {
          combinedTexts.push(res.text.trim());
          setTranscriptText(combinedTexts.join(separator));
        }
        if (res.segments?.length) {
          combinedSegments.push(...res.segments);
          setSegments([...combinedSegments]);
        }
      }

      if (controller.signal.aborted) return;
      if (combinedTexts.length === 0) {
        setErrorMessage(t.transcribeEmptySpeechErr);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (err instanceof Error) {
        if (err.message === "NO_AUDIO_TRACK") {
          setErrorMessage(t.transcribeNoAudioErr);
          return;
        }
        if (err.message === "UNSUPPORTED_LARGE_MEDIA") {
          setErrorMessage(t.transcribeLargeUnsupportedErr);
          return;
        }
      }
      setErrorMessage(
        formatApiError(
          err,
          uiLang === "ar"
            ? "تعذر استخراج النص من الملف المحدد."
            : "Could not transcribe the selected media file."
        )
      );
    } finally {
      abortRef.current = null;
      setPhase("idle");
      setChunkProgress(null);
    }
  };

  const handleExtractAudioWav = async () => {
    if (!selectedFile || isBusy) return;
    setPhase("downloading_audio");
    setErrorMessage(null);
    setInfoNotice(null);

    try {
      const extracted = await extractCleanAudioWavBlob(selectedFile, {
        enhanceSpeech,
      });
      setTotalDurationSec((prev) => prev || extracted.durationSec);
      const baseName = selectedFile.name.replace(/\.[^.]+$/, "") || "extracted-audio";
      const suffix = enhanceSpeech ? "-clean-audio.wav" : "-audio.wav";
      triggerBlobDownload(extracted.blob, `${baseName}${suffix}`);
      setInfoNotice(t.transcribeAudioReadyNotice);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "NO_AUDIO_TRACK") {
          setErrorMessage(t.transcribeNoAudioErr);
          return;
        }
        if (err.message === "UNSUPPORTED_LARGE_MEDIA") {
          setErrorMessage(t.transcribeLargeUnsupportedErr);
          return;
        }
      }
      setErrorMessage(
        formatApiError(
          err,
          uiLang === "ar"
            ? "تعذر استخراج المسار الصوتي من الملف."
            : "Could not extract the audio track from this file."
        )
      );
    } finally {
      setPhase("idle");
    }
  };

  const handleCopyTranscript = async () => {
    if (!transcriptText.trim()) return;
    try {
      await navigator.clipboard.writeText(transcriptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadTxt = () => {
    if (!transcriptText.trim()) return;
    const blob = new Blob([transcriptText], { type: "text/plain;charset=utf-8" });
    const baseName = selectedFile?.name.replace(/\.[^.]+$/, "") || "transcript";
    triggerBlobDownload(blob, `${baseName}-transcript.txt`);
  };

  const handleDownloadSrt = () => {
    const srt = buildSrtFromTranscriptSegments(segments, totalDurationSec);
    if (!srt) return;
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const baseName = selectedFile?.name.replace(/\.[^.]+$/, "") || "subtitles";
    triggerBlobDownload(blob, `${baseName}.srt`);
  };

  const fileSizeLabel = selectedFile
    ? selectedFile.size >= 1024 * 1024
      ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(selectedFile.size / 1024))} KB`
    : "";

  const stageLabel =
    extractStage === "enhancing"
      ? t.transcribeStageEnhancing
      : extractStage === "chunking"
      ? t.transcribeStageChunking
      : t.transcribeStageDecoding;

  const progressPct =
    phase === "transcribing" && chunkProgress && chunkProgress.total > 0
      ? Math.round((chunkProgress.current / chunkProgress.total) * 100)
      : phase === "extracting"
      ? extractStage === "decoding"
        ? 25
        : extractStage === "enhancing"
        ? 60
        : 88
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transcribe-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <FileAudio className="w-5 h-5 text-teal-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2
                id="transcribe-modal-title"
                className="text-base font-bold text-slate-900 dark:text-zinc-100"
              >
                {t.transcribeModalTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                {t.transcribeModalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isBusy) handleCancel();
              onClose();
            }}
            aria-label={t.customVoiceCancelBtn}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,audio/*,.mp4,.mov,.webm,.mkv,.mp3,.wav,.m4a,.ogg,.aac,.flac,.opus"
            onChange={handleFileInput}
            className="hidden"
          />

          {/* Dropzone / Selected Media Preview */}
          {!selectedFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`p-7 border border-dashed rounded-xl text-center cursor-pointer transition-colors ${
                isDragging
                  ? "border-teal-700 dark:border-emerald-500 bg-teal-50/50 dark:bg-emerald-950/30"
                  : "border-slate-300 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-950/70 hover:border-teal-700/70 dark:hover:border-emerald-500/70"
              }`}
            >
              <Upload className="w-6 h-6 text-teal-700 dark:text-emerald-400 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
                {t.transcribeDropPrompt}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                {t.transcribeFormatsHint}
              </p>
            </div>
          ) : (
            <div className="p-3.5 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isVideoLikeFile(selectedFile) ? (
                    <FileVideo className="w-4 h-4 text-teal-700 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <FileAudio className="w-4 h-4 text-teal-700 dark:text-emerald-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                      {fileSizeLabel}
                      {totalDurationSec > 0
                        ? ` · ${formatMediaDuration(totalDurationSec)}`
                        : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.transcribeChangeFile}
                </button>
              </div>

              {previewUrl &&
                (isVideoLikeFile(selectedFile) ? (
                  <video
                    src={previewUrl}
                    controls
                    className="w-full max-h-40 rounded-lg bg-black"
                  />
                ) : (
                  <audio src={previewUrl} controls className="w-full h-9" />
                ))}
            </div>
          )}

          {/* Extraction Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
                {t.transcribeModeLabel}
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                {(
                  [
                    { id: "clean", label: t.transcribeModeClean },
                    { id: "timestamps", label: t.transcribeModeTimestamps },
                    { id: "speakers", label: t.transcribeModeSpeakers },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setMode(opt.id)}
                    className={`px-2 py-1.5 text-[11px] rounded-md transition-colors truncate cursor-pointer ${
                      mode === opt.id
                        ? "bg-white dark:bg-zinc-800 text-teal-800 dark:text-emerald-300 font-semibold shadow-xs"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="transcribe-lang-select"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
              >
                {t.transcribeLangLabel}
              </label>
              <select
                id="transcribe-lang-select"
                value={languageHint}
                disabled={isBusy}
                onChange={(e) => setLanguageHint(e.target.value as LanguageId | "auto")}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 cursor-pointer"
              >
                <option value="auto">{t.transcribeLangAuto}</option>
                {STUDIO_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.nativeName} · {uiLang === "ar" ? lang.arName : lang.enName}
                    {lang.id === defaultLanguage ? " ★" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Accuracy Controls: DSP Speech Clarity + Domain Terms Hint */}
          <div className="p-3.5 bg-slate-50 dark:bg-zinc-950/70 border border-slate-200 dark:border-zinc-800 rounded-xl space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enhanceSpeech}
                disabled={isBusy}
                onChange={(e) => setEnhanceSpeech(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-zinc-700 accent-teal-700 dark:accent-emerald-500 cursor-pointer"
              />
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-100">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                  <span>{t.transcribeEnhanceAudioLabel}</span>
                </span>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                  {t.transcribeEnhanceAudioHint}
                </p>
              </div>
            </label>

            <div>
              <label
                htmlFor="transcribe-terms-input"
                className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1"
              >
                {t.transcribeTermsLabel}
              </label>
              <input
                id="transcribe-terms-input"
                type="text"
                dir="auto"
                value={customTerms}
                disabled={isBusy}
                maxLength={400}
                onChange={(e) => setCustomTerms(e.target.value)}
                placeholder={t.transcribeTermsPlaceholder}
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Primary Actions & Progress */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!selectedFile || isBusy}
                onClick={handleStartExtraction}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {phase === "extracting" || phase === "transcribing" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileAudio className="w-4 h-4" />
                )}
                <span>
                  {phase === "extracting"
                    ? stageLabel
                    : phase === "transcribing" && chunkProgress
                    ? `${t.transcribeProcessingChunk} ${chunkProgress.current} ${t.ofWord} ${chunkProgress.total}`
                    : t.transcribeStartBtn}
                </span>
              </button>

              <button
                type="button"
                disabled={!selectedFile || isBusy}
                onClick={handleExtractAudioWav}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-zinc-100 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 border border-slate-200 dark:border-zinc-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {phase === "downloading_audio" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                )}
                <span>
                  {phase === "downloading_audio"
                    ? t.transcribeDownloadingAudioBtn
                    : t.transcribeDownloadAudioBtn}
                </span>
              </button>

              {(phase === "extracting" || phase === "transcribing") && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 rounded-lg transition-colors cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>{t.cancelBtn}</span>
                </button>
              )}
            </div>

            {(phase === "extracting" || phase === "transcribing") && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                  <span>
                    {phase === "extracting"
                      ? stageLabel
                      : `${t.transcribeProcessingChunk} ${chunkProgress?.current ?? 1} / ${chunkProgress?.total ?? 1}`}
                  </span>
                  <span>{progressPct}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-700 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.max(6, progressPct)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {infoNotice && !errorMessage && (
            <div className="p-3 bg-teal-50 dark:bg-emerald-950/40 border border-teal-200 dark:border-emerald-900/60 rounded-lg text-xs text-teal-800 dark:text-emerald-300">
              {infoNotice}
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-lg text-xs text-red-700 dark:text-red-300">
              {errorMessage}
            </div>
          )}

          {/* Transcript Output */}
          {transcriptText && (
            <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="transcribed-output-textarea"
                  className="text-xs font-semibold text-slate-700 dark:text-zinc-200"
                >
                  {t.transcribeResultLabel}
                </label>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  <button
                    type="button"
                    onClick={handleCopyTranscript}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? t.copied : t.copyBtn}</span>
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.transcribeDownloadTxt}</span>
                  </button>
                  {segments.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={handleDownloadSrt}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.transcribeDownloadSrt}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <textarea
                id="transcribed-output-textarea"
                dir="auto"
                rows={7}
                value={transcriptText}
                onChange={(e) => setTranscriptText(e.target.value)}
                className="w-full p-3.5 text-sm leading-relaxed bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 resize-y"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onApplyToEditor(transcriptText);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{t.transcribeUseInEditorBtn}</span>
                </button>

                {dualDialogue && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyDialogue(dualDialogue.speaker1, dualDialogue.speaker2);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-zinc-100 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{t.transcribeUseDialogueBtn}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onSendToTranslator(transcriptText);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-zinc-100 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{t.transcribeSendTranslateBtn}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
