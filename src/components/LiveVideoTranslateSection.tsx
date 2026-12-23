import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  FileText,
  Globe,
  Link2,
  Loader2,
  Radio,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import type { UiLang } from "../data/studioPresets";
import {
  analyzeHighAccuracyVideoChunk,
  GeminiClientError,
  retranslateVideoSegments,
  translateLiveVideoBatch,
} from "../services/geminiService";
import {
  extractEnhanced16kAudioSamples,
  measureMonoRangeEnergy,
  sliceMonoAudioRangeToWavChunks,
} from "../utils/audioExtractor";
import {
  exportVideoWithBurnedCaptions,
  type CaptionPosition,
  type CaptionVisualStyle,
} from "../utils/videoExportWithCaptions";
import {
  analyzeTimelineGapsAndReviewSegments,
  attachVideoAudioTap,
  buildCoalescedAudioRepairWindows,
  COMPREHENSIVE_TRANSLATION_LANGUAGES,
  computeRmsAmplitude,
  destroyVideoAudioTap,
  downsampleFloatBufferTo16kWavBase64Async,
  fetchRemoteVideoAsFile,
  formatSegmentsToSrt,
  formatSegmentsToVtt,
  getShiftedCueWindow,
  mergeTranslatedSegments,
  parseSubtitleFileToSegments,
  probeRemoteVideoCors,
  resolveSmartTrackingState,
  type TimelineSegmentLike,
  type VideoAudioTap,
} from "../utils/videoLiveAudio";
import { TranscriptPanel } from "./video-translate/TranscriptPanel";
import {
  VideoStagePlayer,
  type CaptionDisplayMode,
} from "./video-translate/VideoStagePlayer";

interface LiveVideoTranslateSectionProps {
  uiLang: UiLang;
  onDubTextInStudio: (text: string, targetLanguageLabel: string) => void;
}

const SPEED_STEPS = [0.75, 1, 1.25, 1.5, 2];

type QuotaPaceProfile = "saver" | "balanced" | "fast";

const QUOTA_PROFILES: Record<
  QuotaPaceProfile,
  { liveIntervalMs: number; chunkSec: number; interChunkDelayMs: number; labelAr: string; labelEn: string }
> = {
  saver: { liveIntervalMs: 14_000, chunkSec: 90, interChunkDelayMs: 2400, labelAr: "توفير الحصة", labelEn: "Quota saver" },
  balanced: { liveIntervalMs: 9_000, chunkSec: 75, interChunkDelayMs: 1400, labelAr: "متوازن", labelEn: "Balanced" },
  fast: { liveIntervalMs: 6_000, chunkSec: 45, interChunkDelayMs: 800, labelAr: "سريع", labelEn: "Fast" },
};

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export const LiveVideoTranslateSection: React.FC<LiveVideoTranslateSectionProps> = ({
  uiLang,
  onDubTextInStudio,
}) => {
  const isAr = uiLang === "ar";
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const subFileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceMode, setSourceMode] = useState<"file" | "url">("file");
  const [remoteUrlInput, setRemoteUrlInput] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoSrc, setVideoSrc] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [corsBlocked, setCorsBlocked] = useState(false);

  const [targetLangCode, setTargetLangCode] = useState("ar");
  const [customTargetLang, setCustomTargetLang] = useState("");
  const [detectedSourceLang, setDetectedSourceLang] = useState("");

  const [workMode, setWorkMode] = useState<"live" | "high-accuracy">("live");
  const [isLiveCapturing, setIsLiveCapturing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [isRepairing, setIsRepairing] = useState(false);
  const [isRetranslating, setIsRetranslating] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [importedFileName, setImportedFileName] = useState("");

  const [segments, setSegments] = useState<TimelineSegmentLike[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [captionMode, setCaptionMode] = useState<CaptionDisplayMode>("translated");
  const [captionPosition, setCaptionPosition] = useState<CaptionPosition>("bottom");
  const [captionStyle, setCaptionStyle] = useState<CaptionVisualStyle>("dark-box");
  const [captionSizeScale, setCaptionSizeScale] = useState(1);
  const [wordFollow, setWordFollow] = useState(false);
  const [syncOffsetSec, setSyncOffsetSec] = useState(0);
  const [showAppearance, setShowAppearance] = useState(false);
  const [paceProfile, setPaceProfile] = useState<QuotaPaceProfile>("balanced");
  const [loopActiveCue, setLoopActiveCue] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [rateLimitWaitSec, setRateLimitWaitSec] = useState(0);
  const [resumeChunkIndex, setResumeChunkIndex] = useState<number | null>(null);
  const [totalChunksForResume, setTotalChunksForResume] = useState<number>(0);

  const audioTapRef = useRef<VideoAudioTap | null>(null);
  const liveBuffersRef = useRef<Float32Array[]>([]);
  const liveSampleRateRef = useRef<number>(48000);
  const liveBatchStartSecRef = useRef<number>(0);
  const liveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const liveAbortRef = useRef<AbortController | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const prevContextRef = useRef<string>("");
  const objectUrlRef = useRef<string>("");
  const rateLimitUntilRef = useRef<number>(0);
  const preparedCacheRef = useRef<{
    file: File;
    samples: Float32Array;
    sampleRate: number;
    durationSec: number;
    chunkSec: number;
    chunks: ReturnType<typeof sliceMonoAudioRangeToWavChunks>;
  } | null>(null);

  const targetLanguageLabel = useMemo(() => {
    if (targetLangCode === "custom") {
      return customTargetLang.trim() || "Arabic";
    }
    const found = COMPREHENSIVE_TRANSLATION_LANGUAGES.find((l) => l.code === targetLangCode);
    return found ? found.label : "Arabic";
  }, [targetLangCode, customTargetLang]);

  const diagnostics = useMemo(
    () => analyzeTimelineGapsAndReviewSegments(segments, durationSec, targetLanguageLabel, syncOffsetSec),
    [segments, durationSec, targetLanguageLabel, syncOffsetSec]
  );

  const tracking = useMemo(
    () => resolveSmartTrackingState(segments, currentTimeSec, syncOffsetSec, durationSec),
    [segments, currentTimeSec, syncOffsetSec, durationSec]
  );

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = "";
    }
  }, []);

  const stopLiveCapture = useCallback(() => {
    setIsLiveCapturing(false);
    destroyVideoAudioTap(audioTapRef.current);
    audioTapRef.current = null;
    liveBuffersRef.current = [];
    liveAbortRef.current?.abort();
    liveAbortRef.current = null;
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopLiveCapture();
      analysisAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      revokeObjectUrl();
    };
  }, [stopLiveCapture, revokeObjectUrl]);

  // Wire video element events cleanly
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);
    const onTimeUpdate = () => setCurrentTimeSec(el.currentTime || 0);
    const onDuration = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setDurationSec(el.duration);
    };
    const onVolume = () => setIsMuted(el.muted || el.volume === 0);

    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("loadedmetadata", onDuration);
    el.addEventListener("durationchange", onDuration);
    el.addEventListener("volumechange", onVolume);

    return () => {
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("loadedmetadata", onDuration);
      el.removeEventListener("durationchange", onDuration);
      el.removeEventListener("volumechange", onVolume);
    };
  }, [videoSrc]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const formatFriendlyError = useCallback(
    (err: unknown, fallbackAr: string, fallbackEn: string): string => {
      if (err instanceof GeminiClientError && (err.status === 429 || err.code === "QUOTA_EXCEEDED")) {
        return isAr
          ? "تم الوصول إلى حد الطلبات المؤقت. تم تفعيل الانتظار التلقائي، أو اختر وضع «توفير الحصة»، أو فعّل مفتاح API مدفوع من Settings > Secrets."
          : "Rate limit or quota reached. Automatic cooldown is active — try Quota saver mode or select a billing-enabled API key in Settings > Secrets.";
      }
      if (err instanceof Error && err.message.trim()) return err.message;
      return isAr ? fallbackAr : fallbackEn;
    },
    [isAr]
  );

  // Countdown ticker for active rate-limit cooldown
  useEffect(() => {
    if (rateLimitWaitSec <= 0) return;
    const id = window.setInterval(() => {
      const remain = Math.max(0, Math.ceil((rateLimitUntilRef.current - Date.now()) / 1000));
      setRateLimitWaitSec(remain);
    }, 500);
    return () => window.clearInterval(id);
  }, [rateLimitWaitSec]);

  // Loop current active cue when enabled
  useEffect(() => {
    if (!loopActiveCue || !isPlaying || !tracking.activeSegment) return;
    const el = videoRef.current;
    if (!el) return;
    const win = getShiftedCueWindow(tracking.activeSegment, syncOffsetSec, durationSec);
    if (currentTimeSec >= win.endSec - 0.12) {
      el.currentTime = win.startSec;
      setCurrentTimeSec(win.startSec);
    }
  }, [loopActiveCue, isPlaying, currentTimeSec, tracking.activeSegment, syncOffsetSec, durationSec]);

  const handleSelectVideoFile = (file: File) => {
    stopLiveCapture();
    analysisAbortRef.current?.abort();
    revokeObjectUrl();
    preparedCacheRef.current = null;
    setResumeChunkIndex(null);
    setTotalChunksForResume(0);

    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;

    setVideoFile(file);
    setVideoSrc(nextUrl);
    setVideoTitle(file.name);
    setCorsBlocked(false);
    setCurrentTimeSec(0);
    setDurationSec(0);
    setErrorMessage("");
    setStatusMessage(
      isAr ? "تم تحميل الفيديو بنجاح." : "Video loaded and ready."
    );
  };

  const handleLoadRemoteUrl = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const url = remoteUrlInput.trim();
    if (!url) return;

    setErrorMessage("");
    setStatusMessage(isAr ? "جارٍ فحص الرابط..." : "Checking video URL...");
    const probe = await probeRemoteVideoCors(url);

    if (!probe.ok) {
      setErrorMessage(
        isAr
          ? `تعذر الوصول إلى الرابط (${probe.reason || "خطأ في الرابط"}).`
          : `Could not reach URL (${probe.reason || "invalid link"}).`
      );
      setStatusMessage("");
      // Preserve any already-imported subtitle cues when URL fails and no video is active
      return;
    }

    stopLiveCapture();
    revokeObjectUrl();
    setVideoFile(null);
    setVideoSrc(url);
    setVideoTitle(url.split("/").pop()?.split("?")[0] || url);
    setCorsBlocked(!probe.corsReady);
    setCurrentTimeSec(0);
    setDurationSec(0);
    setStatusMessage(
      probe.corsReady
        ? isAr
          ? "تم ربط الفيديو الخارجي بنجاح."
          : "External video connected."
        : isAr
        ? "تم تحميل الفيديو للعرض، لكن المتصفح يمنع التقاط الصوت مباشرة بسبب CORS."
        : "Video loaded for playback, but CORS blocks direct audio capture."
    );
  };

  const handleSelectSubtitleFile = async (file: File) => {
    try {
      const content = await file.text();
      const parsed = parseSubtitleFileToSegments(content, file.name);
      if (!parsed.length) {
        setErrorMessage(
          isAr
            ? "لم يتم العثور على جمل صالحة داخل ملف الترجمة."
            : "No valid subtitle cues were found in this file."
        );
        return;
      }
      setSegments(parsed);
      setImportedFileName(file.name);
      setErrorMessage("");
      setStatusMessage(
        isAr
          ? `تم استيراد ${parsed.length} جملة كما هي دون أي تعديل.`
          : `Imported ${parsed.length} cues verbatim.`
      );
    } catch {
      setErrorMessage(
        isAr ? "تعذر قراءة ملف الترجمة." : "Failed to read subtitle file."
      );
    }
  };

  const flushLiveBatch = useCallback(async () => {
    // Pause live flushing during active rate-limit cooldown so audio stays buffered cleanly
    if (Date.now() < rateLimitUntilRef.current) return;

    const chunks = liveBuffersRef.current;
    if (!chunks.length) return;
    const videoEl = videoRef.current;
    const batchEndSec = videoEl ? videoEl.currentTime : liveBatchStartSecRef.current + 9;
    const batchStartSec = Math.max(0, liveBatchStartSecRef.current);

    // Skip nearly silent batches to preserve API quota
    let energySum = 0;
    for (const c of chunks) energySum += computeRmsAmplitude(c);
    const avgRms = energySum / Math.max(1, chunks.length);
    setAudioLevel(Math.min(1, avgRms * 10));
    if (avgRms < 0.006) {
      liveBuffersRef.current = [];
      liveBatchStartSecRef.current = batchEndSec;
      return;
    }

    const capturedChunks = [...chunks];
    liveBuffersRef.current = [];
    liveBatchStartSecRef.current = batchEndSec;

    const wavBase64 = await downsampleFloatBufferTo16kWavBase64Async(
      capturedChunks,
      liveSampleRateRef.current
    );
    if (!wavBase64) return;

    const sampleCount = capturedChunks.reduce((acc, c) => acc + c.length, 0);
    const wavDurationSec = sampleCount / Math.max(8000, liveSampleRateRef.current);

    const controller = new AbortController();
    liveAbortRef.current = controller;

    liveQueueRef.current = liveQueueRef.current
      .then(async () => {
        if (controller.signal.aborted) return;
        const res = await translateLiveVideoBatch({
          audioBase64: wavBase64,
          mimeType: "audio/wav",
          targetLanguageLabel,
          batchStartSec,
          batchEndSec: Math.max(batchStartSec + 0.5, batchEndSec),
          wavDurationSec,
          previousContext: prevContextRef.current,
          signal: controller.signal,
        });

        if (res.detectedSourceLanguage) {
          setDetectedSourceLang(res.detectedSourceLanguage);
        }

        if (Array.isArray(res.segments) && res.segments.length > 0) {
          const mapped: TimelineSegmentLike[] = res.segments.map((s, idx) => ({
            id: `live-${Math.round(s.startSec * 1000)}-${idx}-${Date.now()}`,
            startSec: s.startSec,
            endSec: s.endSec,
            originalText: s.originalText,
            translatedText: s.translatedText,
          }));
          setSegments((prev) => mergeTranslatedSegments(prev, mapped));
          const tail = mapped[mapped.length - 1];
          prevContextRef.current = `${tail.originalText} -> ${tail.translatedText}`.slice(-240);
          setErrorMessage("");
          setStatusMessage(
            isAr ? "تتم الترجمة المباشرة أثناء التشغيل..." : "Live translating playback..."
          );
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (err instanceof GeminiClientError && (err.status === 429 || err.code === "QUOTA_EXCEEDED")) {
          const waitSec = Math.max(6, Math.min(45, err.retryAfterSec || 12));
          rateLimitUntilRef.current = Date.now() + waitSec * 1000;
          setRateLimitWaitSec(waitSec);
          // Re-queue captured audio at front so it isn't lost during cooldown
          liveBuffersRef.current = [...capturedChunks, ...liveBuffersRef.current];
          liveBatchStartSecRef.current = batchStartSec;
        }
        setErrorMessage(
          formatFriendlyError(
            err,
            "تعذر تحليل مقطع الصوت المباشر.",
            "Live audio batch translation failed."
          )
        );
      })
      .finally(() => {
        // Keep queue chain resolved so future batches never stall
      });
  }, [targetLanguageLabel, isAr, formatFriendlyError]);

  useEffect(() => {
    if (!isLiveCapturing) {
      setAudioLevel(0);
      return;
    }
    const intervalMs = QUOTA_PROFILES[paceProfile].liveIntervalMs;
    const timer = window.setInterval(() => {
      void flushLiveBatch();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isLiveCapturing, flushLiveBatch, paceProfile]);

  const startLiveCapture = async () => {
    const el = videoRef.current;
    if (!el || !videoSrc) return;
    if (corsBlocked) {
      setErrorMessage(
        isAr
          ? "لا يمكن التقاط صوت الفيديو الخارجي بسبب قيود CORS. حمّل الملف محلياً."
          : "Cannot capture audio from this external URL due to CORS. Please load a local video file."
      );
      return;
    }

    setErrorMessage("");
    liveBuffersRef.current = [];
    liveBatchStartSecRef.current = el.currentTime || 0;

    const tap = attachVideoAudioTap(el, (samples, sampleRate) => {
      liveSampleRateRef.current = sampleRate;
      liveBuffersRef.current.push(samples);
      const rms = computeRmsAmplitude(samples);
      setAudioLevel((prev) => Math.max(rms * 10, prev * 0.72));
    });

    if (!tap) {
      setErrorMessage(
        isAr ? "المتصفح لا يدعم التقاط الصوت." : "Browser does not support Web Audio capture."
      );
      return;
    }

    audioTapRef.current = tap;
    setIsLiveCapturing(true);
    setStatusMessage(
      isAr ? "الترجمة المباشرة مفعّلة — شغّل الفيديو." : "Live capture active — playing video."
    );
    if (el.paused) {
      await el.play().catch(() => undefined);
    }
  };

  const resolveAnalyzableFile = async (): Promise<File> => {
    if (videoFile) return videoFile;
    if (videoSrc && !corsBlocked) {
      setStatusMessage(isAr ? "جارٍ تجهيز الفيديو للتحليل..." : "Preparing video for analysis...");
      return fetchRemoteVideoAsFile(videoSrc);
    }
    throw new Error(
      isAr
        ? "ارفع ملف فيديو محلياً لإجراء التحليل عالي الدقة."
        : "Upload a local video file to run high-accuracy analysis."
    );
  };

  const runHighAccuracyAnalysis = async (startChunkIndex = 0) => {
    stopLiveCapture();
    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;

    const profile = QUOTA_PROFILES[paceProfile];
    setIsAnalyzing(true);
    setAnalysisProgress(startChunkIndex > 0 ? Math.round((startChunkIndex / Math.max(1, totalChunksForResume)) * 100) : 5);
    setErrorMessage("");
    setRateLimitWaitSec(0);
    rateLimitUntilRef.current = 0;

    try {
      const file = await resolveAnalyzableFile();
      let cache = preparedCacheRef.current;
      if (!cache || cache.file !== file || cache.chunkSec !== profile.chunkSec) {
        setStatusMessage(isAr ? "جارٍ استخراج وتنقية الصوت..." : "Extracting & enhancing audio...");
        const prepared = await extractEnhanced16kAudioSamples(file, (pct) => {
          setAnalysisProgress(Math.round(pct * 0.2));
        });
        const chunks = sliceMonoAudioRangeToWavChunks(
          prepared.samples,
          prepared.sampleRate,
          0,
          prepared.durationSec,
          profile.chunkSec,
          1.0
        );
        cache = {
          file,
          samples: prepared.samples,
          sampleRate: prepared.sampleRate,
          durationSec: prepared.durationSec,
          chunkSec: profile.chunkSec,
          chunks,
        };
        preparedCacheRef.current = cache;
      }

      const chunks = cache.chunks;
      if (!chunks.length) {
        throw new Error(isAr ? "الفيديو لا يحتوي على مسار صوتي قابل للتحليل." : "No analyzable audio found.");
      }

      setTotalChunksForResume(chunks.length);
      let collected: TimelineSegmentLike[] = startChunkIndex > 0 ? [...segments] : [];
      let prevContext =
        startChunkIndex > 0 && collected.length > 0
          ? `${collected[collected.length - 1].originalText} -> ${collected[collected.length - 1].translatedText}`.slice(-280)
          : "";

      let skippedSilent = 0;

      for (let i = startChunkIndex; i < chunks.length; i += 1) {
        if (controller.signal.aborted) {
          setResumeChunkIndex(i);
          break;
        }

        const chunk = chunks[i];
        // Skip silent chunks to avoid burning quota on empty pauses/intros
        const energy = measureMonoRangeEnergy(
          cache.samples,
          cache.sampleRate,
          chunk.offsetSec,
          chunk.offsetSec + chunk.durationSec
        );
        if (energy.rms < 0.0025 && energy.peak < 0.015) {
          skippedSilent += 1;
          setAnalysisProgress(20 + Math.round(((i + 1) / chunks.length) * 80));
          continue;
        }

        setStatusMessage(
          isAr
            ? `تحليل ذكي (${i + 1} من ${chunks.length}) — توفير الحصة نشط...`
            : `Smart analysis (${i + 1} of ${chunks.length})...`
        );

        let res: Awaited<ReturnType<typeof analyzeHighAccuracyVideoChunk>> | null = null;
        const maxRetriesOn429 = 3;

        for (let attempt = 0; attempt <= maxRetriesOn429; attempt += 1) {
          try {
            res = await analyzeHighAccuracyVideoChunk({
              audioBase64: chunk.audioBase64,
              mimeType: chunk.mimeType,
              targetLanguageLabel,
              chunkOffsetSec: chunk.offsetSec,
              chunkDurationSec: chunk.durationSec,
              previousContext: prevContext,
              signal: controller.signal,
            });
            setErrorMessage("");
            setRateLimitWaitSec(0);
            break;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") throw err;
            const is429 =
              err instanceof GeminiClientError && (err.status === 429 || err.code === "QUOTA_EXCEEDED");
            if (is429 && attempt < maxRetriesOn429) {
              const waitSec = Math.max(6, Math.min(35, (err.retryAfterSec || 8) + attempt * 4));
              rateLimitUntilRef.current = Date.now() + waitSec * 1000;
              setRateLimitWaitSec(waitSec);
              setStatusMessage(
                isAr
                  ? `انتظار تلقائي ${waitSec}ث لتجاوز حد الطلبات ثم المتابعة من الجزء ${i + 1}/${chunks.length}...`
                  : `Cooling down ${waitSec}s before retrying chunk ${i + 1}/${chunks.length}...`
              );
              await sleepAbortable(waitSec * 1000, controller.signal);
              setRateLimitWaitSec(0);
              continue;
            }
            setResumeChunkIndex(i);
            throw err;
          }
        }

        if (res) {
          if (res.detectedSourceLanguage) setDetectedSourceLang(res.detectedSourceLanguage);
          const nextBatch: TimelineSegmentLike[] = (res.segments || []).map((s, idx) => ({
            id: `ha-${i}-${idx}-${Math.round(s.startSec * 1000)}`,
            startSec: s.startSec,
            endSec: s.endSec,
            originalText: s.originalText,
            translatedText: s.translatedText,
          }));
          collected = mergeTranslatedSegments(collected, nextBatch);
          setSegments(collected);
          setImportedFileName("");
          if (nextBatch.length > 0) {
            const tail = nextBatch[nextBatch.length - 1];
            prevContext = `${tail.originalText} -> ${tail.translatedText}`.slice(-280);
          }
        }

        setAnalysisProgress(20 + Math.round(((i + 1) / chunks.length) * 80));

        // Pace consecutive requests gently to stay well within RPM limits
        if (i < chunks.length - 1 && !controller.signal.aborted) {
          await sleepAbortable(profile.interChunkDelayMs, controller.signal);
        }
      }

      if (!controller.signal.aborted) {
        setResumeChunkIndex(null);
        setStatusMessage(
          isAr
            ? `اكتمل التحليل بنجاح (${collected.length} جملة${skippedSilent ? ` · تم تخطي ${skippedSilent} مقطع صامت` : ""}).`
            : `Analysis complete (${collected.length} cues${skippedSilent ? ` · skipped ${skippedSilent} silent` : ""}).`
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setStatusMessage(
          isAr
            ? "تم إيقاف التحليل. يمكنك المتابعة من نفس النقطة لاحقاً."
            : "Analysis paused. You can resume from the same chunk."
        );
      } else {
        setErrorMessage(
          formatFriendlyError(
            err,
            "فشل التحليل عالي الدقة.",
            "High-accuracy analysis failed."
          )
        );
      }
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress(0);
    }
  };

  const handleRepairTimeline = async () => {
    if (isRepairing) return;
    setIsRepairing(true);
    setErrorMessage("");

    try {
      const reviewSet = new Set(diagnostics.reviewSegmentIds);
      const reviewSegs = segments.filter((s) => reviewSet.has(s.id) && !s.isImported);

      // 1) If we have a local video file and gaps exist, re-analyze coalesced windows from audio
      if (videoFile && diagnostics.gaps.length > 0) {
        setStatusMessage(isAr ? "جارٍ معالجة الفجوات الزمنية..." : "Repairing timeline gaps...");
        const prepared = await extractEnhanced16kAudioSamples(videoFile);
        const windows = buildCoalescedAudioRepairWindows(
          diagnostics.gaps,
          reviewSegs,
          durationSec || prepared.durationSec
        );

        let updated = [...segments];
        for (let i = 0; i < windows.length; i += 1) {
          const win = windows[i];
          const chunks = sliceMonoAudioRangeToWavChunks(
            prepared.samples,
            prepared.sampleRate,
            win.startSec,
            win.endSec,
            28,
            0.5
          );
          for (const chunk of chunks) {
            const res = await analyzeHighAccuracyVideoChunk({
              audioBase64: chunk.audioBase64,
              mimeType: chunk.mimeType,
              targetLanguageLabel,
              chunkOffsetSec: chunk.offsetSec,
              chunkDurationSec: chunk.durationSec,
            });
            const incoming: TimelineSegmentLike[] = (res.segments || []).map((s, idx) => ({
              id: `rep-${i}-${idx}-${Math.round(s.startSec * 1000)}`,
              startSec: s.startSec,
              endSec: s.endSec,
              originalText: s.originalText,
              translatedText: s.translatedText,
            }));
            updated = mergeTranslatedSegments(updated, incoming);
          }
        }
        setSegments(updated);
      }

      // 2) Retranslate any remaining segments flagged for review
      if (reviewSegs.length > 0) {
        setStatusMessage(isAr ? "جارٍ إعادة ترجمة الجمل التي تحتاج مراجعة..." : "Retranslating flagged cues...");
        const res = await retranslateVideoSegments({
          segments: reviewSegs.map((s) => ({
            id: s.id,
            originalText: s.originalText || s.translatedText,
            translatedText: s.translatedText,
          })),
          targetLanguageLabel,
        });
        const map = new Map(res.translations.map((t) => [t.id, t.translatedText]));
        setSegments((prev) =>
          prev.map((seg) => (map.has(seg.id) ? { ...seg, translatedText: map.get(seg.id) || seg.translatedText } : seg))
        );
      }

      setStatusMessage(isAr ? "تمت معالجة الفجوات والمراجعة بنجاح." : "Timeline repair complete.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isAr
          ? "تعذر إكمال إصلاح الخريطة الزمنية."
          : "Timeline repair failed."
      );
    } finally {
      setIsRepairing(false);
    }
  };

  const handleRepairSingleSegment = async (seg: TimelineSegmentLike) => {
    setErrorMessage("");
    try {
      const res = await retranslateVideoSegments({
        segments: [
          {
            id: seg.id,
            originalText: seg.originalText || seg.translatedText,
            translatedText: seg.translatedText,
          },
        ],
        targetLanguageLabel,
      });
      const updated = res.translations.find((t) => t.id === seg.id)?.translatedText;
      if (updated) {
        setSegments((prev) =>
          prev.map((s) => (s.id === seg.id ? { ...s, translatedText: updated } : s))
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : isAr ? "تعذر إعادة ترجمة السطر." : "Could not retranslate cue."
      );
    }
  };

  const handleRetranslateAll = async () => {
    const editable = segments.filter((s) => !s.isImported);
    if (!editable.length) return;
    setIsRetranslating(true);
    setErrorMessage("");
    try {
      const res = await retranslateVideoSegments({
        segments: editable.map((s) => ({
          id: s.id,
          originalText: s.originalText || s.translatedText,
          translatedText: s.translatedText,
        })),
        targetLanguageLabel,
      });
      const map = new Map(res.translations.map((t) => [t.id, t.translatedText]));
      setSegments((prev) =>
        prev.map((seg) => (map.has(seg.id) ? { ...seg, translatedText: map.get(seg.id) || seg.translatedText } : seg))
      );
      setStatusMessage(
        isAr ? "تم تحديث جميع الترجمات للغة المحددة." : "All cues retranslated."
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : isAr ? "فشلت إعادة الترجمة." : "Retranslation failed."
      );
    } finally {
      setIsRetranslating(false);
    }
  };

  const handleSeek = (sec: number) => {
    const el = videoRef.current;
    const clamped = Math.max(0, durationSec > 0 ? Math.min(durationSec, sec) : sec);
    if (el) el.currentTime = clamped;
    setCurrentTimeSec(clamped);
  };

  const handleJumpToSegment = (seg: TimelineSegmentLike) => {
    const win = getShiftedCueWindow(seg, syncOffsetSec, durationSec);
    handleSeek(win.startSec);
  };

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el || !videoSrc) return;
    if (el.paused) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  };

  const handleToggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  const handleToggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void el.requestFullscreen?.().catch(() => undefined);
    }
  };

  const handleCyclePlaybackRate = () => {
    const idx = SPEED_STEPS.indexOf(playbackRate);
    const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const triggerDownload = (content: string, filename: string, mime = "text/plain;charset=utf-8") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportTxt = () => {
    const body = segments.map((s) => s.translatedText || s.originalText).filter(Boolean).join("\n\n");
    triggerDownload(body, `${(videoTitle || "captions").replace(/\.[^.]+$/, "")}.txt`);
  };

  const handleExportSrt = () => {
    const srt = formatSegmentsToSrt(segments, syncOffsetSec, durationSec);
    triggerDownload(srt, `${(videoTitle || "captions").replace(/\.[^.]+$/, "")}.srt`);
  };

  const handleExportVtt = () => {
    const vtt = formatSegmentsToVtt(segments, syncOffsetSec, durationSec);
    triggerDownload(vtt, `${(videoTitle || "captions").replace(/\.[^.]+$/, "")}.vtt`, "text/vtt;charset=utf-8");
  };

  // Keyboard shortcuts for fast review (ignored inside text fields)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (!videoSrc) return;
      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeek(Math.max(0, currentTimeSec - 5));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeek(Math.min(durationSec || currentTimeSec + 5, currentTimeSec + 5));
      } else if (e.key.toLowerCase() === "m") {
        handleToggleMute();
      } else if (e.key.toLowerCase() === "f") {
        handleToggleFullscreen();
      } else if (e.key.toLowerCase() === "l" && tracking.activeSegment) {
        setLoopActiveCue((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleExportVideo = async () => {
    if (!videoSrc || !segments.length) return;
    stopLiveCapture();
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;

    setIsExportingVideo(true);
    setExportProgress(0);
    setErrorMessage("");
    setStatusMessage(isAr ? "جارٍ دمج الترجمة داخل الفيديو..." : "Burning captions into video...");

    try {
      const { blob, extension } = await exportVideoWithBurnedCaptions({
        videoUrl: videoSrc,
        segments,
        style: {
          visualStyle: captionStyle,
          position: captionPosition,
          fontSizeScale: captionSizeScale,
          showOriginal: captionMode === "bilingual",
          syncOffsetSec,
        },
        onProgress: (pct) => setExportProgress(pct),
        signal: controller.signal,
      });

      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = `${(videoTitle || "captioned-video").replace(/\.[^.]+$/, "")}-captioned.${extension}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      setStatusMessage(isAr ? "تم تصدير الفيديو مع الترجمة." : "Captioned video exported.");
    } catch (err) {
      if (!(err instanceof Error && err.message === "Export cancelled.")) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : isAr
            ? "تعذر تصدير الفيديو."
            : "Video export failed."
        );
      }
    } finally {
      setIsExportingVideo(false);
      setExportProgress(0);
    }
  };

  const handleAddCueAtPlayhead = (translatedText: string, originalText: string, spanSec: number) => {
    const startSec = Number(Math.max(0, currentTimeSec).toFixed(3));
    const endSec = Number(
      (durationSec > 0 ? Math.min(durationSec, startSec + spanSec) : startSec + spanSec).toFixed(3)
    );
    const nextCue: TimelineSegmentLike = {
      id: `manual-${Date.now()}`,
      startSec,
      endSec: Math.max(startSec + 0.2, endSec),
      originalText,
      translatedText,
    };
    setSegments((prev) => [...prev, nextCue].sort((a, b) => a.startSec - b.startSec));
  };

  const handleUpdateSegment = (id: string, patch: Partial<TimelineSegmentLike>) => {
    setSegments((prev) =>
      prev
        .map((seg) => (seg.id === id ? { ...seg, ...patch } : seg))
        .sort((a, b) => a.startSec - b.startSec)
    );
  };

  const handleDeleteSegment = (id: string) => {
    setSegments((prev) => prev.filter((seg) => seg.id !== id));
  };

  const handleClearAll = () => {
    setSegments([]);
    setImportedFileName("");
    setDetectedSourceLang("");
    prevContextRef.current = "";
  };

  const handleDubInStudio = () => {
    const text = segments.map((s) => s.translatedText || s.originalText).filter(Boolean).join("\n");
    if (text) onDubTextInStudio(text, targetLanguageLabel);
  };

  return (
    <section className="space-y-4">
      {/* 3-Zone Top Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Zone 1: Source */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setSourceMode("file")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  sourceMode === "file"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {isAr ? "ملف محلي" : "Local video"}
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("url")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  sourceMode === "url"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {isAr ? "رابط خارجي" : "External URL"}
              </button>
            </div>

            {sourceMode === "file" ? (
              <button
                type="button"
                onClick={() => videoFileInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{videoSrc ? (isAr ? "تغيير الفيديو" : "Replace video") : isAr ? "رفع فيديو" : "Load video"}</span>
              </button>
            ) : (
              <form onSubmit={handleLoadRemoteUrl} className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={remoteUrlInput}
                  onChange={(e) => setRemoteUrlInput(e.target.value)}
                  dir="ltr"
                  placeholder="https://.../video.mp4"
                  className="w-48 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-500 sm:w-56 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{isAr ? "تحميل" : "Load"}</span>
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => subFileInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{isAr ? "استيراد ترجمة" : "Import subtitles"}</span>
            </button>
          </div>

          {/* Zone 2: Target Language */}
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <select
              value={targetLangCode}
              onChange={(e) => setTargetLangCode(e.target.value)}
              aria-label={isAr ? "لغة الترجمة المستهدفة" : "Target language"}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {COMPREHENSIVE_TRANSLATION_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
              <option value="custom">{isAr ? "لغة أخرى..." : "Custom language..."}</option>
            </select>
            {targetLangCode === "custom" && (
              <input
                type="text"
                value={customTargetLang}
                onChange={(e) => setCustomTargetLang(e.target.value)}
                placeholder={isAr ? "اكتب اللغة..." : "Type language..."}
                className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            )}
            {detectedSourceLang && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? "المصدر:" : "Detected:"}{" "}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {detectedSourceLang}
                </span>
              </span>
            )}
          </div>

          {/* Zone 3: Mode + Primary Action */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setWorkMode("live")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  workMode === "live"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {isAr ? "مباشر" : "Live"}
              </button>
              <button
                type="button"
                onClick={() => setWorkMode("high-accuracy")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  workMode === "high-accuracy"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {isAr ? "دقة عالية" : "High accuracy"}
              </button>
            </div>

            <select
              value={paceProfile}
              onChange={(e) => setPaceProfile(e.target.value as QuotaPaceProfile)}
              aria-label={isAr ? "معدل الطلبات وحفظ الحصة" : "Quota pacing"}
              title={isAr ? "التحكم في استهلاك الحصة" : "API quota pacing"}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="saver">{QUOTA_PROFILES.saver[isAr ? "labelAr" : "labelEn"]}</option>
              <option value="balanced">{QUOTA_PROFILES.balanced[isAr ? "labelAr" : "labelEn"]}</option>
              <option value="fast">{QUOTA_PROFILES.fast[isAr ? "labelAr" : "labelEn"]}</option>
            </select>

            {workMode === "live" ? (
              isLiveCapturing ? (
                <button
                  type="button"
                  onClick={stopLiveCapture}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>{isAr ? "إيقاف الترجمة" : "Stop live"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!videoSrc || isAnalyzing}
                  onClick={startLiveCapture}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-500 disabled:opacity-40 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>{isAr ? "بدء الترجمة المباشرة" : "Start live"}</span>
                </button>
              )
            ) : isAnalyzing ? (
              <button
                type="button"
                onClick={() => analysisAbortRef.current?.abort()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{isAr ? "إيقاف التحليل" : "Pause"}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                {resumeChunkIndex !== null && resumeChunkIndex > 0 && (
                  <button
                    type="button"
                    disabled={!videoSrc || isLiveCapturing}
                    onClick={() => void runHighAccuracyAnalysis(resumeChunkIndex)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-500/60 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 disabled:opacity-40 dark:bg-teal-950/40 dark:text-teal-300 dark:hover:bg-teal-950/70"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {isAr
                        ? `متابعة (${resumeChunkIndex + 1}/${totalChunksForResume})`
                        : `Resume (${resumeChunkIndex + 1}/${totalChunksForResume})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!videoSrc || isLiveCapturing}
                  onClick={() => void runHighAccuracyAnalysis(0)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-500 disabled:opacity-40 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isAr ? "تحليل بدقة عالية" : "Analyze video"}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={videoFileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleSelectVideoFile(f);
            e.target.value = "";
          }}
        />
        <input
          ref={subFileInputRef}
          type="file"
          accept=".srt,.vtt,.ass,.ssa,text/vtt,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleSelectSubtitleFile(f);
            e.target.value = "";
          }}
        />

        {/* Integrated status / quota countdown / audio meter strip */}
        {(statusMessage || isAnalyzing || isExportingVideo || isLiveCapturing || errorMessage || rateLimitWaitSec > 0) && (
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
            {errorMessage && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                {rateLimitWaitSec > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] tabular-nums font-semibold">
                      {isAr ? `إعادة المحاولة خلال ${rateLimitWaitSec}ث` : `Cooldown ${rateLimitWaitSec}s`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        rateLimitUntilRef.current = 0;
                        setRateLimitWaitSec(0);
                        setErrorMessage("");
                        if (isLiveCapturing) void flushLiveBatch();
                      }}
                      className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500"
                    >
                      {isAr ? "حاول الآن" : "Retry now"}
                    </button>
                  </div>
                )}
              </div>
            )}
            {!errorMessage && (statusMessage || isLiveCapturing) && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  {(isAnalyzing || isExportingVideo || isRepairing) && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600 dark:text-teal-400" />
                  )}
                  <span>{statusMessage}</span>
                  {isAnalyzing && (
                    <span className="font-mono tabular-nums text-teal-600 dark:text-teal-400">
                      {analysisProgress}%
                    </span>
                  )}
                  {isExportingVideo && (
                    <span className="font-mono tabular-nums text-teal-600 dark:text-teal-400">
                      {exportProgress}%
                    </span>
                  )}
                </div>

                {isLiveCapturing && (
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{isAr ? "مستوى الصوت" : "Audio level"}</span>
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full bg-teal-500 transition-[width] duration-100"
                        style={{ width: `${Math.round(Math.min(1, audioLevel) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            {(isAnalyzing || isExportingVideo) && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-teal-600 transition-[width] duration-200 dark:bg-teal-400"
                  style={{ width: `${isExportingVideo ? exportProgress : analysisProgress}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Muted-video warning banner in live mode */}
      {isLiveCapturing && isMuted && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
          <span>
            {isAr
              ? "الفيديو مكتوم حالياً، ولن يتم التقاط الصوت للترجمة المباشرة حتى تلغي الكتم."
              : "Video is currently muted. Unmute playback so live audio translation can hear speech."}
          </span>
          <button
            type="button"
            onClick={handleToggleMute}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-500"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>{isAr ? "إلغاء الكتم" : "Unmute"}</span>
          </button>
        </div>
      )}

      {/* 12-Col Workbench Layout (7 + 5) */}
      <div className="grid items-stretch gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <VideoStagePlayer
            uiLang={uiLang}
            videoRef={videoRef}
            stageRef={stageRef}
            videoSrc={videoSrc}
            videoTitle={videoTitle}
            isPlaying={isPlaying}
            isMuted={isMuted}
            isFullscreen={isFullscreen}
            currentTimeSec={currentTimeSec}
            durationSec={durationSec}
            playbackRate={playbackRate}
            activeSegment={tracking.activeSegment}
            upcomingSegment={tracking.upcomingSegment}
            wordProgress={tracking.wordProgress}
            segments={segments}
            diagnostics={diagnostics}
            syncOffsetSec={syncOffsetSec}
            captionMode={captionMode}
            captionPosition={captionPosition}
            captionStyle={captionStyle}
            captionSizeScale={captionSizeScale}
            wordFollow={wordFollow}
            showAppearance={showAppearance}
            isRepairing={isRepairing}
            canRepair={Boolean(videoFile || diagnostics.reviewSegmentIds.length > 0)}
            loopActiveCue={loopActiveCue}
            onToggleLoopActiveCue={() => setLoopActiveCue((v) => !v)}
            onToggleAppearance={() => setShowAppearance((v) => !v)}
            onSelectVideoFile={handleSelectVideoFile}
            onSelectSubtitleFile={(f) => void handleSelectSubtitleFile(f)}
            onTogglePlay={handleTogglePlay}
            onToggleMute={handleToggleMute}
            onToggleFullscreen={handleToggleFullscreen}
            onSeek={handleSeek}
            onCyclePlaybackRate={handleCyclePlaybackRate}
            onSyncOffsetChange={setSyncOffsetSec}
            onCaptionModeChange={setCaptionMode}
            onCaptionPositionChange={setCaptionPosition}
            onCaptionStyleChange={setCaptionStyle}
            onCaptionSizeChange={setCaptionSizeScale}
            onWordFollowChange={setWordFollow}
            onRepairTimeline={() => void handleRepairTimeline()}
          />
        </div>

        <div className="min-w-0 lg:col-span-5">
          <TranscriptPanel
            uiLang={uiLang}
            segments={segments}
            diagnostics={diagnostics}
            activeSegmentId={tracking.activeSegment?.id ?? null}
            currentTimeSec={currentTimeSec}
            importedFileName={importedFileName}
            isExportingVideo={isExportingVideo}
            isRetranslating={isRetranslating}
            hasVideo={Boolean(videoSrc)}
            onJumpToSegment={handleJumpToSegment}
            onUpdateSegment={handleUpdateSegment}
            onDeleteSegment={handleDeleteSegment}
            onAddCueAtPlayhead={handleAddCueAtPlayhead}
            onRepairSingleSegment={(seg) => void handleRepairSingleSegment(seg)}
            onRetranslateAll={() => void handleRetranslateAll()}
            onExportTxt={handleExportTxt}
            onExportSrt={handleExportSrt}
            onExportVtt={handleExportVtt}
            onExportVideo={() => void handleExportVideo()}
            onDubInStudio={handleDubInStudio}
            onClearAll={handleClearAll}
          />
        </div>
      </div>
    </section>
  );
};
