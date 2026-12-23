import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
} from "react";
import {
  AlertTriangle,
  Check,
  Download,
  FileUp,
  Film,
  Globe,
  Link2,
  Loader2,
  Mic,
  Radio,
  RefreshCw,
  Sparkles,
  Upload,
  Volume2,
} from "lucide-react";
import { UI_COPY, type LanguageId, type UiLang } from "../data/studioPresets";
import {
  GeminiClientError,
  analyzeHighAccuracyVideoClient,
  retranslateVideoSegmentsClient,
  translateLiveVideoAudioClient,
  GLOSSARY_STORAGE_KEY,
  type VideoTranslatedSegment,
} from "../services/geminiService";
import {
  extractEnhanced16kAudioSamples,
  measureMonoRangeEnergy,
  prepareMediaForTranscription,
  sliceMonoAudioRangeToWavChunks,
} from "../utils/audioExtractor";
import {
  exportVideoWithBurnedCaptions,
  type CaptionOverlayStyle,
} from "../utils/videoExportWithCaptions";
import {
  COMPREHENSIVE_TRANSLATION_LANGUAGES,
  analyzeTimelineGapsAndReviewSegments,
  attachVideoAudioTap,
  buildCoalescedAudioRepairWindows,
  computePeakAmplitude,
  computeRmsAmplitude,
  containsArabicScript,
  destroyVideoAudioTap,
  detectTextDirection,
  downsampleFloatBufferTo16kWavBase64Async,
  fetchRemoteVideoAsFile,
  formatVideoClock,
  getShiftedCueWindow,
  isArabicTargetLanguage,
  isRtlLanguageName,
  mergeTranslatedSegments,
  parseSubtitleFileToSegments,
  probeRemoteVideoCors,
  resolveSmartTrackingState,
  sanitizeCaptionForTargetLanguage,
  usesArabicScriptTarget,
} from "../utils/videoLiveAudio";
import { VideoStagePlayer } from "./video-translate/VideoStagePlayer";
import { TranscriptPanel } from "./video-translate/TranscriptPanel";

interface LiveVideoTranslateSectionProps {
  uiLang: UiLang;
  defaultTargetLanguage: LanguageId;
  formatApiError: (err: unknown, fallback: string) => string;
  onSendToVoiceStudio: (language: LanguageId, scriptText: string) => void;
}

type VideoSourceMode = "local" | "url";
type TranslationMode = "live" | "high_accuracy";
type LiveStatus =
  | "idle"
  | "listening"
  | "paused"
  | "analyzing"
  | "translating"
  | "ready"
  | "fallback"
  | "error";
type CorsIssueKind = "youtube_host" | "cors_blocked" | null;

const OTHER_LANGUAGE_ID = "__other__";
const MIN_SILENCE_FLUSH_SEC = 5;
const SOFT_PAUSE_TARGET_SEC = 8.5;
const MAX_LIVE_BATCH_SEC = 14;
const MAX_BUFFER_HOLD_SEC = 18;
const SILENCE_TAIL_TRIGGER_SEC = 0.36;
const SILENCE_PEAK_THRESHOLD = 0.011;
const SILENCE_RMS_THRESHOLD = 0.0038;
const MIN_LIVE_DISPATCH_INTERVAL_MS = 4500;

export function LiveVideoTranslateSection({
  uiLang,
  defaultTargetLanguage,
  formatApiError,
  onSendToVoiceStudio,
}: LiveVideoTranslateSectionProps) {
  const t = UI_COPY[uiLang];

  const [sourceMode, setSourceMode] = useState<VideoSourceMode>("local");
  const [translationMode, setTranslationMode] = useState<TranslationMode>("high_accuracy");
  const [glossary, setGlossary] = useState(() => {
    try {
      return localStorage.getItem(GLOSSARY_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [selectedLangId, setSelectedLangId] = useState<string>(() => {
    const match = COMPREHENSIVE_TRANSLATION_LANGUAGES.find(
      (l) => l.studioLangId === defaultTargetLanguage || l.id === defaultTargetLanguage
    );
    return match ? match.id : "ar";
  });
  const [customLanguageInput, setCustomLanguageInput] = useState<string>("");
  const [committedCustomLang, setCommittedCustomLang] = useState<string>("");

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [remoteUrlDraft, setRemoteUrlDraft] = useState<string>("");
  const [activeRemoteUrl, setActiveRemoteUrl] = useState<string>("");
  const [isProbingUrl, setIsProbingUrl] = useState<boolean>(false);
  const [corsIssue, setCorsIssue] = useState<CorsIssueKind>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isVideoMuted, setIsVideoMuted] = useState<boolean>(false);

  const [liveStatus, setLiveStatus] = useState<LiveStatus>("idle");
  const [detectedSourceLanguage, setDetectedSourceLanguage] = useState<string>("");
  const [segments, setSegments] = useState<VideoTranslatedSegment[]>([]);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(0);
  const [videoResolution, setVideoResolution] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [showCaptionBar, setShowCaptionBar] = useState<boolean>(true);
  const [captionDisplayMode, setCaptionDisplayMode] = useState<
    "on_video" | "below_video" | "both"
  >("on_video");
  const [overlayPosition, setOverlayPosition] = useState<"bottom" | "top">("bottom");
  const [isStageFullscreen, setIsStageFullscreen] = useState<boolean>(false);
  const [showOriginalText, setShowOriginalText] = useState<boolean>(false);
  const [autoFollow, setAutoFollow] = useState<boolean>(true);
  const [wordFollow, setWordFollow] = useState<boolean>(true);
  const [captionFontSize, setCaptionFontSize] = useState<"sm" | "md" | "lg">("lg");
  const [captionStyle, setCaptionStyle] = useState<CaptionOverlayStyle>("box");
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [loopSentence, setLoopSentence] = useState<boolean>(false);
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [editingDraftText, setEditingDraftText] = useState<string>("");
  const [editingStartSec, setEditingStartSec] = useState<number>(0);
  const [editingEndSec, setEditingEndSec] = useState<number>(0);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<{
    percent: number;
    currentSec: number;
    durationSec: number;
  } | null>(null);
  const [exportSuccessNotice, setExportSuccessNotice] = useState<string | null>(null);
  const [syncOffsetSec, setSyncOffsetSec] = useState<number>(0);
  const [transcriptSearch, setTranscriptSearch] = useState<string>("");
  const [transcriptFilter, setTranscriptFilter] = useState<"all" | "review">("all");
  const [isImportedSubtitles, setIsImportedSubtitles] = useState<boolean>(false);
  const [importedSubtitleFileName, setImportedSubtitleFileName] = useState<string>("");
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState<boolean>(false);
  const [isRetranslating, setIsRetranslating] = useState<boolean>(false);
  const [isAnalyzingAccurate, setIsAnalyzingAccurate] = useState<boolean>(false);
  const [isRepairingTimeline, setIsRepairingTimeline] = useState<boolean>(false);
  const [repairingSegmentId, setRepairingSegmentId] = useState<string | null>(null);
  const [repairStatusNotice, setRepairStatusNotice] = useState<string | null>(null);
  const [verifiedSilentGaps, setVerifiedSilentGaps] = useState<
    Array<{ startSec: number; endSec: number }>
  >([]);
  const [analyzeProgress, setAnalyzeProgress] = useState<{
    current: number;
    total: number;
    stage: string;
  } | null>(null);
  const [inFlightLiveBatches, setInFlightLiveBatches] = useState<number>(0);
  const [rateLimitWaitSec, setRateLimitWaitSec] = useState<number>(0);
  const [timelineHoverTip, setTimelineHoverTip] = useState<{
    sec: number;
    pct: number;
  } | null>(null);

  const playerStageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const segmentRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const timelineTrackRef = useRef<HTMLDivElement | null>(null);
  const timelineNeedleRef = useRef<HTMLSpanElement | null>(null);
  const timelineClockRef = useRef<HTMLSpanElement | null>(null);
  const statusClockRef = useRef<HTMLSpanElement | null>(null);
  const overlayWordsWrapRef = useRef<HTMLParagraphElement | null>(null);
  const belowWordsWrapRef = useRef<HTMLParagraphElement | null>(null);
  const overlayProgressBarRef = useRef<HTMLDivElement | null>(null);
  const belowProgressBarRef = useRef<HTMLDivElement | null>(null);
  const activeRowProgressBarRef = useRef<HTMLDivElement | null>(null);
  const activeRowPctRef = useRef<HTMLSpanElement | null>(null);
  const isScrubbingTimelineRef = useRef<boolean>(false);
  const scrubSeekRafRef = useRef<number>(0);
  const pendingScrubTimeRef = useRef<number | null>(null);

  // Real-time audio buffer & concurrency guards
  const tapDetachRef = useRef<(() => void) | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const pcmTotalSamplesRef = useRef<number>(0);
  const sampleRateRef = useRef<number>(48000);
  const batchStartSecRef = useRef<number>(0);
  const speechDetectedInBufferRef = useRef<boolean>(false);
  const silenceTailSecRef = useRef<number>(0);
  const isSeekingRef = useRef<boolean>(false);
  const seekGuardTimerRef = useRef<number>(0);
  const epochRef = useRef<number>(1);
  const segmentIdCounterRef = useRef<number>(1);
  const cooldownUntilRef = useRef<number>(0);
  const lastLiveDispatchAtRef = useRef<number>(0);

  const liveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const liveAbortRef = useRef<AbortController | null>(null);
  const accurateAbortRef = useRef<AbortController | null>(null);
  const repairAbortRef = useRef<AbortController | null>(null);
  const retranslateAbortRef = useRef<AbortController | null>(null);
  const urlProbeAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const cachedMonoAudioRef = useRef<{
    src: string;
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);
  const loopAnchorIdRef = useRef<string | null>(null);
  const lastWordIdxRef = useRef<number>(-1);
  const lastClockTextRef = useRef<string>("");
  const lastAriaSecRef = useRef<number>(-1);
  const lastProgressPaintAtRef = useRef<number>(0);
  const lastPctTextRef = useRef<number>(-1);
  const latestObjectUrlRef = useRef<string | null>(null);

  // Translation cache by language key -> { segId -> translatedText }
  const translationCacheRef = useRef<Map<string, Map<string, string>>>(new Map());
  const segmentsRef = useRef<VideoTranslatedSegment[]>([]);
  segmentsRef.current = segments;
  const liveStatusRef = useRef<LiveStatus>(liveStatus);
  liveStatusRef.current = liveStatus;
  const isImportedSubtitlesRef = useRef<boolean>(isImportedSubtitles);
  isImportedSubtitlesRef.current = isImportedSubtitles;

  const activeTargetInfo = useMemo(() => {
    if (selectedLangId === OTHER_LANGUAGE_ID) {
      const cleanCustom = (committedCustomLang || customLanguageInput).trim();
      const label = cleanCustom || (uiLang === "ar" ? "Arabic" : "English");
      const isArabic = isArabicTargetLanguage(label, OTHER_LANGUAGE_ID);
      const usesArabicScript = usesArabicScriptTarget(label, OTHER_LANGUAGE_ID);
      return {
        key: `custom:${label.toLowerCase()}`,
        promptLabel: label,
        displayLabel: cleanCustom || t.videoLiveOtherLangOption,
        captionLabel: cleanCustom || (isArabic ? "العربية" : "English"),
        isRtl: isRtlLanguageName(label),
        isArabic,
        usesArabicScript,
        studioLangId: undefined as LanguageId | undefined,
      };
    }

    const found =
      COMPREHENSIVE_TRANSLATION_LANGUAGES.find((l) => l.id === selectedLangId) ||
      COMPREHENSIVE_TRANSLATION_LANGUAGES[0];

    const isArabic = isArabicTargetLanguage(found.promptLabel, found.id);
    const usesArabicScript = usesArabicScriptTarget(found.promptLabel, found.id);

    return {
      key: `preset:${found.id}`,
      promptLabel: found.promptLabel,
      displayLabel: isArabic
        ? `${found.nativeName} · ${uiLang === "ar" ? found.arName : found.enName}`
        : `${found.nativeName} · ${found.enName}`,
      captionLabel: found.nativeName,
      isRtl: found.dir === "rtl",
      isArabic,
      usesArabicScript,
      studioLangId: found.studioLangId,
    };
  }, [committedCustomLang, customLanguageInput, selectedLangId, t.videoLiveOtherLangOption, uiLang]);

  const activeTargetInfoRef = useRef(activeTargetInfo);
  activeTargetInfoRef.current = activeTargetInfo;

  const activeVideoSrc = sourceMode === "local" ? videoObjectUrl : activeRemoteUrl || null;

  const nextSegmentId = useCallback(() => {
    const id = `vseg-${segmentIdCounterRef.current}`;
    segmentIdCounterRef.current += 1;
    return id;
  }, []);

  const resetCaptureAccumulator = useCallback((anchorSec?: number) => {
    pcmChunksRef.current = [];
    pcmTotalSamplesRef.current = 0;
    speechDetectedInBufferRef.current = false;
    silenceTailSecRef.current = 0;
    if (typeof anchorSec === "number" && Number.isFinite(anchorSec)) {
      batchStartSecRef.current = Math.max(0, anchorSec);
    } else if (videoRef.current) {
      batchStartSecRef.current = Math.max(0, videoRef.current.currentTime || 0);
    } else {
      batchStartSecRef.current = 0;
    }
  }, []);

  const invalidateLiveEpoch = useCallback(
    (anchorSec?: number) => {
      epochRef.current += 1;
      liveAbortRef.current?.abort();
      liveAbortRef.current = null;
      lastLiveDispatchAtRef.current = 0;
      resetCaptureAccumulator(anchorSec);
      setInFlightLiveBatches(0);
    },
    [resetCaptureAccumulator]
  );

  const beginSeekGuard = useCallback((vid: HTMLVideoElement, targetSec: number) => {
    if (seekGuardTimerRef.current) {
      window.clearTimeout(seekGuardTimerRef.current);
      seekGuardTimerRef.current = 0;
    }
    if (Math.abs((vid.currentTime || 0) - targetSec) < 0.03) {
      isSeekingRef.current = false;
      return;
    }
    isSeekingRef.current = true;
    seekGuardTimerRef.current = window.setTimeout(() => {
      seekGuardTimerRef.current = 0;
      if (!vid.seeking) {
        isSeekingRef.current = false;
      }
    }, 450);
  }, []);

  // Revoke previous object URL whenever replaced
  useEffect(() => {
    const prev = latestObjectUrlRef.current;
    if (prev && prev !== videoObjectUrl) {
      URL.revokeObjectURL(prev);
    }
    latestObjectUrlRef.current = videoObjectUrl;
  }, [videoObjectUrl]);

  // Destroy WebAudio pipeline whenever switching video source
  useEffect(() => {
    const el = videoRef.current;
    return () => {
      tapDetachRef.current?.();
      tapDetachRef.current = null;
      destroyVideoAudioTap(el);
    };
  }, [activeVideoSrc]);

  // Dedicated unmount cleanup
  useEffect(() => {
    return () => {
      if (seekGuardTimerRef.current) {
        window.clearTimeout(seekGuardTimerRef.current);
        seekGuardTimerRef.current = 0;
      }
      if (scrubSeekRafRef.current) {
        cancelAnimationFrame(scrubSeekRafRef.current);
        scrubSeekRafRef.current = 0;
      }
      liveAbortRef.current?.abort();
      accurateAbortRef.current?.abort();
      repairAbortRef.current?.abort();
      retranslateAbortRef.current?.abort();
      urlProbeAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      cachedMonoAudioRef.current = null;
      if (latestObjectUrlRef.current) {
        URL.revokeObjectURL(latestObjectUrlRef.current);
        latestObjectUrlRef.current = null;
      }
    };
  }, []);

  // Keep player playbackRate synchronized cleanly
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, activeVideoSrc]);

  // Track browser fullscreen state
  useEffect(() => {
    const handleFsChange = () => {
      setIsStageFullscreen(document.fullscreenElement === playerStageRef.current);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleStageFullscreen = useCallback(async () => {
    const stage = playerStageRef.current;
    if (!stage) return;
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
      } else {
        await stage.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }, []);

  const updateTimelineVisualDom = useCallback((timeSec: number, durationSec: number) => {
    const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
    const pct = safeDur > 0 ? Math.max(0, Math.min(100, (timeSec / safeDur) * 100)) : 0;
    if (timelineNeedleRef.current) {
      timelineNeedleRef.current.style.transform = `translate3d(${pct.toFixed(3)}%, 0, 0)`;
    }

    const roundedSec = Math.round(timeSec);
    if (roundedSec !== lastAriaSecRef.current) {
      lastAriaSecRef.current = roundedSec;
      if (timelineTrackRef.current) {
        timelineTrackRef.current.setAttribute("aria-valuenow", String(roundedSec));
      }
    }

    const clockStr = `${formatVideoClock(timeSec)} / ${formatVideoClock(safeDur)}`;
    if (clockStr !== lastClockTextRef.current) {
      lastClockTextRef.current = clockStr;
      if (timelineClockRef.current) {
        timelineClockRef.current.textContent = clockStr;
      }
      if (statusClockRef.current) {
        statusClockRef.current.textContent = clockStr;
      }
    }
  }, []);

  const applyLiveWordAndProgressDom = useCallback(
    (
      wordCount: number,
      progressPct: number,
      isBridgedHold: boolean,
      wordFollowEnabled: boolean,
      hasActiveCue: boolean,
      forceProgress = false
    ) => {
      const targetWordCount =
        !hasActiveCue || !wordFollowEnabled || isBridgedHold ? -1 : wordCount;

      if (targetWordCount !== lastWordIdxRef.current) {
        lastWordIdxRef.current = targetWordCount;
        const paintContainerWords = (
          container: HTMLParagraphElement | null,
          dimColor: string
        ) => {
          if (!container) return;
          const spans = container.querySelectorAll<HTMLSpanElement>("[data-word-idx]");
          for (let i = 0; i < spans.length; i++) {
            const el = spans[i];
            const idx = Number(el.dataset.wordIdx);
            if (targetWordCount < 0) {
              el.style.color = "#ffffff";
            } else if (idx === targetWordCount - 1) {
              el.style.color = "#6ee7b7";
            } else if (idx < targetWordCount) {
              el.style.color = "#ffffff";
            } else {
              el.style.color = dimColor;
            }
          }
        };
        paintContainerWords(overlayWordsWrapRef.current, "rgba(212, 212, 216, 0.78)");
        paintContainerWords(belowWordsWrapRef.current, "#a1a1aa");
      }

      const nowMs = performance.now();
      if (forceProgress || nowMs - lastProgressPaintAtRef.current >= 95) {
        lastProgressPaintAtRef.current = nowMs;
        const clampedPct = hasActiveCue ? Math.max(0, Math.min(100, progressPct)) : 0;
        const scaleExpr = `scaleX(${(clampedPct / 100).toFixed(4)})`;
        if (overlayProgressBarRef.current) {
          overlayProgressBarRef.current.style.transform = scaleExpr;
        }
        if (belowProgressBarRef.current) {
          belowProgressBarRef.current.style.transform = scaleExpr;
        }
        if (activeRowProgressBarRef.current) {
          activeRowProgressBarRef.current.style.transform = scaleExpr;
        }
        const roundedPct = Math.round(clampedPct);
        if (roundedPct !== lastPctTextRef.current) {
          lastPctTextRef.current = roundedPct;
          if (activeRowPctRef.current) {
            activeRowPctRef.current.textContent = `${roundedPct}%`;
          }
        }
      }
    },
    []
  );

  // Smooth 60fps DOM playhead + sync-consistent loop & zero-React-rerender progress updates
  useEffect(() => {
    let rafId = 0;
    let lastTrackKey = "";

    const syncFrame = () => {
      const vid = videoRef.current;
      if (!vid) {
        rafId = 0;
        return;
      }

      const now = vid.currentTime || 0;
      const dur =
        Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : videoDurationSec;

      if (!isScrubbingTimelineRef.current) {
        updateTimelineVisualDom(now, dur);
      }

      const loopAnchor =
        loopSentence && loopAnchorIdRef.current
          ? segmentsRef.current.find((s) => s.id === loopAnchorIdRef.current) || null
          : null;

      if (loopAnchor && !isSeekingRef.current && !vid.paused && !vid.ended) {
        const loopWin = getShiftedCueWindow(loopAnchor, syncOffsetSec, 0.25);
        if (now >= loopWin.endSec - 0.04) {
          beginSeekGuard(vid, loopWin.startSec);
          vid.currentTime = loopWin.startSec;
          lastWordIdxRef.current = -1;
          lastProgressPaintAtRef.current = 0;
          updateTimelineVisualDom(loopWin.startSec, dur);
          applyLiveWordAndProgressDom(
            1,
            0,
            false,
            wordFollow && !isImportedSubtitlesRef.current,
            true,
            true
          );
          setCurrentTimeSec(loopWin.startSec);
        } else {
          const span = Math.max(0.25, loopWin.endSec - loopWin.startSec);
          const ratio = Math.max(0, Math.min(1, (now - loopWin.startSec) / span));
          const words = loopAnchor.translatedText.trim().split(/\s+/).filter(Boolean);
          const wCount =
            words.length > 0
              ? Math.max(1, Math.min(words.length, Math.ceil(ratio * words.length)))
              : 0;
          applyLiveWordAndProgressDom(
            wCount,
            Math.round(ratio * 100),
            false,
            wordFollow && !isImportedSubtitlesRef.current,
            true,
            false
          );
        }
      } else {
        const track = resolveSmartTrackingState(
          segmentsRef.current,
          now,
          syncOffsetSec,
          isImportedSubtitlesRef.current
        );
        const cue = track.displaySegment;
        const trackKey = `${cue?.id ?? ""}|${track.isBridgedHold ? 1 : 0}|${
          track.nextSegment?.id ?? ""
        }`;

        if (trackKey !== lastTrackKey) {
          lastTrackKey = trackKey;
          lastWordIdxRef.current = -1;
          lastProgressPaintAtRef.current = 0;
          setCurrentTimeSec(now);
        } else {
          applyLiveWordAndProgressDom(
            track.highlightedWordCount,
            track.progressPct,
            track.isBridgedHold,
            wordFollow && !isImportedSubtitlesRef.current,
            Boolean(cue),
            false
          );
        }
      }

      if (!vid.paused && !vid.ended) {
        rafId = requestAnimationFrame(syncFrame);
      } else {
        rafId = 0;
      }
    };

    const ensureRaf = () => {
      const vid = videoRef.current;
      if (!rafId && vid && !vid.paused && !vid.ended) {
        rafId = requestAnimationFrame(syncFrame);
      }
    };

    const vid = videoRef.current;
    if (vid) {
      vid.addEventListener("play", ensureRaf);
      if (!vid.paused && !vid.ended) {
        ensureRaf();
      }
    }

    return () => {
      if (vid) {
        vid.removeEventListener("play", ensureRaf);
      }
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    liveStatus,
    loopSentence,
    syncOffsetSec,
    wordFollow,
    activeVideoSrc,
    videoDurationSec,
    beginSeekGuard,
    updateTimelineVisualDom,
    applyLiveWordAndProgressDom,
  ]);

  const playerStageStyle = useMemo(
    () =>
      !isStageFullscreen
        ? {
            aspectRatio: videoResolution
              ? `${videoResolution.width} / ${videoResolution.height}`
              : "16 / 9",
            maxHeight: "540px",
          }
        : undefined,
    [isStageFullscreen, videoResolution]
  );

  const smartTracking = useMemo(
    () =>
      resolveSmartTrackingState(
        segments,
        currentTimeSec,
        syncOffsetSec,
        isImportedSubtitles
      ),
    [segments, currentTimeSec, syncOffsetSec, isImportedSubtitles]
  );

  const timelineDiagnostics = useMemo(
    () =>
      analyzeTimelineGapsAndReviewSegments({
        segments,
        totalDurationSec: videoDurationSec,
        isArabicTarget: activeTargetInfo.isArabic,
        usesArabicScript: activeTargetInfo.usesArabicScript,
        detectedSourceLanguage,
        targetPromptLabel: activeTargetInfo.promptLabel,
        verifiedSilentRanges: verifiedSilentGaps,
        isImportedTrack: isImportedSubtitles,
      }),
    [
      activeTargetInfo.isArabic,
      activeTargetInfo.promptLabel,
      activeTargetInfo.usesArabicScript,
      detectedSourceLanguage,
      isImportedSubtitles,
      segments,
      videoDurationSec,
      verifiedSilentGaps,
    ]
  );

  const activeSegment = smartTracking.displaySegment;
  const activeSegmentId = activeSegment?.id ?? null;

  useEffect(() => {
    if (transcriptFilter === "review" && timelineDiagnostics.reviewCount === 0) {
      setTranscriptFilter("all");
    }
  }, [timelineDiagnostics.reviewCount, transcriptFilter]);

  const filteredTranscriptSegments = useMemo(() => {
    const base =
      transcriptFilter === "review"
        ? segments.filter((s) => timelineDiagnostics.reviewById.has(s.id))
        : segments;
    const q = transcriptSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.translatedText.toLowerCase().includes(q) ||
        s.originalText.toLowerCase().includes(q)
    );
  }, [segments, timelineDiagnostics.reviewById, transcriptFilter, transcriptSearch]);

  const scrollRowIntoTranscriptView = useCallback((segmentId: string) => {
    const container = transcriptContainerRef.current;
    const rowEl = segmentRowRefs.current[segmentId];
    if (!container || !rowEl) return;
    const relativeTop = rowEl.offsetTop - container.offsetTop;
    const targetScroll = relativeTop - container.clientHeight / 2 + rowEl.clientHeight / 2;
    container.scrollTo({
      top: Math.max(0, targetScroll),
      behavior: "smooth",
    });
  }, []);

  useEffect(() => {
    if (!autoFollow || !activeSegmentId || transcriptSearch.trim() || transcriptFilter !== "all") {
      return;
    }
    const rafId = requestAnimationFrame(() => {
      const container = transcriptContainerRef.current;
      const rowEl = segmentRowRefs.current[activeSegmentId];
      if (!container || !rowEl) return;

      const rowTop = rowEl.offsetTop;
      const rowBottom = rowTop + rowEl.offsetHeight;
      const viewTop = container.scrollTop;
      const viewBottom = viewTop + container.clientHeight;

      if (rowTop < viewTop + 8 || rowBottom > viewBottom - 8) {
        const targetScroll = rowTop - container.clientHeight / 2 + rowEl.clientHeight / 2;
        container.scrollTo({
          top: Math.max(0, targetScroll),
          behavior: "smooth",
        });
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [activeSegmentId, autoFollow, transcriptFilter, transcriptSearch]);

  const switchToHighAccuracyFallback = useCallback(() => {
    tapDetachRef.current?.();
    tapDetachRef.current = null;
    invalidateLiveEpoch();
    setTranslationMode("high_accuracy");
    setFallbackNotice(t.videoLiveFallbackNotice);
    setLiveStatus("fallback");
  }, [invalidateLiveEpoch, t.videoLiveFallbackNotice]);

  const runHighAccuracyAnalysis = useCallback(
    async (isAutoFallback = false) => {
      if (!activeVideoSrc) return;
      if (sourceMode === "url" && corsIssue) return;

      tapDetachRef.current?.();
      tapDetachRef.current = null;
      invalidateLiveEpoch(videoRef.current?.currentTime ?? 0);
      videoRef.current?.pause();

      accurateAbortRef.current?.abort();
      const controller = new AbortController();
      accurateAbortRef.current = controller;

      const targetLang = activeTargetInfoRef.current;
      setIsImportedSubtitles(false);
      setImportedSubtitleFileName("");
      setErrorMessage(null);
      if (!isAutoFallback) setFallbackNotice(null);
      setIsAnalyzingAccurate(true);
      setLiveStatus("analyzing");
      setAnalyzeProgress({
        current: 0,
        total: 1,
        stage: t.transcribeExtractingAudio,
      });

      try {
        let mediaFile = videoFile;
        if (!mediaFile && sourceMode === "url" && activeRemoteUrl) {
          mediaFile = await fetchRemoteVideoAsFile(activeRemoteUrl, controller.signal);
        }
        if (!mediaFile) {
          throw new Error(t.transcribeNoAudioErr);
        }

        const prepared = await prepareMediaForTranscription(mediaFile);
        if (controller.signal.aborted) return;

        let accumulated: VideoTranslatedSegment[] = [];
        let resolvedSourceLang = "";

        for (let i = 0; i < prepared.chunks.length; i++) {
          if (controller.signal.aborted) return;
          const chunk = prepared.chunks[i];
          setAnalyzeProgress({
            current: i + 1,
            total: prepared.chunks.length,
            stage: `${t.transcribeProcessingChunk} ${i + 1} ${t.ofWord} ${prepared.chunks.length}...`,
          });

          const priorContext = accumulated
            .slice(-3)
            .map((s) => s.originalText.trim())
            .filter(Boolean)
            .join(" ")
            .slice(-260);

          const result = await analyzeHighAccuracyVideoClient({
            audioBase64: chunk.audioBase64,
            mimeType: chunk.mimeType,
            targetLanguageLabel: targetLang.promptLabel,
            chunkOffsetSec: chunk.startSec,
            chunkDurationSec: chunk.durationSec,
            previousContext: priorContext || undefined,
            signal: controller.signal,
          });

          if (result.detectedSourceLanguage && !resolvedSourceLang) {
            resolvedSourceLang = result.detectedSourceLanguage;
            setDetectedSourceLanguage(resolvedSourceLang);
          }

          if (result.segments.length > 0) {
            const chunkEnd =
              chunk.durationSec > 0
                ? chunk.startSec + chunk.durationSec
                : result.segments[result.segments.length - 1].endSec + 1;
            accumulated = mergeTranslatedSegments(
              accumulated,
              result.segments,
              chunk.startSec,
              chunkEnd,
              nextSegmentId
            );

            let langMap = translationCacheRef.current.get(targetLang.key);
            if (!langMap) {
              langMap = new Map();
              translationCacheRef.current.set(targetLang.key, langMap);
            }
            for (const s of accumulated) {
              langMap.set(s.id, s.translatedText);
            }
            setSegments(accumulated);
          }
        }

        if (accumulated.length === 0) {
          setErrorMessage(t.videoLiveNoSpeechErr);
          setLiveStatus("error");
        } else {
          setLiveStatus("ready");
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "";
        if (msg === "EXTERNAL_HOST_UNSUPPORTED") {
          setCorsIssue("youtube_host");
          setLiveStatus("error");
        } else if (msg === "CORS_BLOCKED") {
          setCorsIssue("cors_blocked");
          setLiveStatus("error");
        } else if (msg === "NO_AUDIO_TRACK") {
          setErrorMessage(t.transcribeNoAudioErr);
          setLiveStatus("error");
        } else if (msg === "UNSUPPORTED_LARGE_MEDIA") {
          setErrorMessage(t.transcribeLargeUnsupportedErr);
          setLiveStatus("error");
        } else {
          setErrorMessage(formatApiError(err, "Failed to analyze video audio."));
          setLiveStatus("error");
        }
      } finally {
        if (accurateAbortRef.current === controller) {
          accurateAbortRef.current = null;
          setIsAnalyzingAccurate(false);
          setAnalyzeProgress(null);
        }
      }
    },
    [
      activeRemoteUrl,
      activeVideoSrc,
      corsIssue,
      formatApiError,
      invalidateLiveEpoch,
      nextSegmentId,
      sourceMode,
      t.ofWord,
      t.transcribeExtractingAudio,
      t.transcribeLargeUnsupportedErr,
      t.transcribeNoAudioErr,
      t.transcribeProcessingChunk,
      t.videoLiveNoSpeechErr,
      videoFile,
    ]
  );

  // Enqueue a captured WAV slice for live translation (guaranteed never to stall chain)
  const enqueueLiveBatchTranslation = useCallback(
    (samples: Float32Array, sampleRate: number, startSec: number, endSec: number) => {
      const peak = computePeakAmplitude(samples);
      const rms = computeRmsAmplitude(samples);
      if (peak < 0.004 && rms < 0.0012) {
        return;
      }

      const captureEpoch = epochRef.current;
      const targetLang = activeTargetInfoRef.current;
      const priorContext = segmentsRef.current
        .filter((s) => s.endSec <= startSec + 0.6)
        .slice(-2)
        .map((s) => s.originalText.trim())
        .filter(Boolean)
        .join(" ")
        .slice(-220);

      setInFlightLiveBatches((n) => n + 1);

      liveQueueRef.current = liveQueueRef.current
        .then(async () => {
          if (epochRef.current !== captureEpoch) return;
          if (Date.now() < cooldownUntilRef.current) return;

          const wavBase64 = await downsampleFloatBufferTo16kWavBase64Async(
            samples,
            sampleRate
          );
          if (epochRef.current !== captureEpoch) return;

          const controller = new AbortController();
          liveAbortRef.current = controller;
          lastLiveDispatchAtRef.current = Date.now();
          const wavDurationSec = Number(
            (samples.length / Math.max(8000, sampleRate)).toFixed(3)
          );

          try {
            const result = await translateLiveVideoAudioClient({
              audioBase64: wavBase64,
              mimeType: "audio/wav",
              targetLanguageLabel: targetLang.promptLabel,
              batchStartSec: startSec,
              batchEndSec: endSec,
              wavDurationSec,
              previousContext: priorContext || undefined,
              signal: controller.signal,
            });

            if (epochRef.current !== captureEpoch) return;

            setErrorMessage(null);
            setRateLimitWaitSec(0);
            cooldownUntilRef.current = 0;

            if (result.detectedSourceLanguage) {
              setDetectedSourceLanguage(result.detectedSourceLanguage);
            }

            if (result.segments.length > 0) {
              setSegments((prev) => {
                const updated = mergeTranslatedSegments(
                  prev,
                  result.segments,
                  startSec,
                  endSec,
                  nextSegmentId
                );

                let langMap = translationCacheRef.current.get(targetLang.key);
                if (!langMap) {
                  langMap = new Map();
                  translationCacheRef.current.set(targetLang.key, langMap);
                }
                for (const seg of updated) {
                  langMap.set(seg.id, seg.translatedText);
                }
                return updated;
              });
            }
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return;
            }
            if (
              err instanceof GeminiClientError &&
              (err.status === 429 || err.code === "QUOTA_EXCEEDED")
            ) {
              const secMatch = err.retryAfter?.match(/(\d+)/);
              const waitSec = secMatch
                ? Math.max(10, Math.min(120, Number.parseInt(secMatch[1], 10)))
                : 45;
              cooldownUntilRef.current = Date.now() + waitSec * 1000;
              setRateLimitWaitSec(waitSec);
            } else if (
              err instanceof GeminiClientError &&
              (err.status === 503 ||
                err.code === "MODEL_OVERLOADED" ||
                /high demand|overloaded|spikes? in demand|UNAVAILABLE/i.test(err.message))
            ) {
              cooldownUntilRef.current = Date.now() + 12 * 1000;
              setRateLimitWaitSec(12);
            }
            const msg = formatApiError(err, "Live batch translation failed.");
            setErrorMessage(msg);
          } finally {
            if (liveAbortRef.current === controller) {
              liveAbortRef.current = null;
            }
          }
        })
        .catch(() => undefined)
        .finally(() => {
          setInFlightLiveBatches((n) => Math.max(0, n - 1));
        });
    },
    [formatApiError, nextSegmentId]
  );

  // Live countdown ticker for rate-limit cooldown
  useEffect(() => {
    if (rateLimitWaitSec <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldownUntilRef.current - Date.now()) / 1000));
      setRateLimitWaitSec(remaining);
      if (remaining <= 0) {
        cooldownUntilRef.current = 0;
        setErrorMessage(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitWaitSec]);

  const flushPcmBuffer = useCallback(
    (force = false) => {
      if (pcmTotalSamplesRef.current === 0) return;

      const sr = sampleRateRef.current || 48000;
      const bufferedSec = pcmTotalSamplesRef.current / sr;
      if (!force && bufferedSec < 1.2) {
        return;
      }

      const vid = videoRef.current;
      const rate =
        vid && Number.isFinite(vid.playbackRate) && vid.playbackRate > 0
          ? vid.playbackRate
          : 1;
      const mediaDelta = bufferedSec * rate;

      if (Date.now() < cooldownUntilRef.current) {
        if (!force && bufferedSec < MAX_BUFFER_HOLD_SEC) {
          return;
        }
        resetCaptureAccumulator(batchStartSecRef.current + mediaDelta);
        return;
      }

      if (!force && Date.now() - lastLiveDispatchAtRef.current < MIN_LIVE_DISPATCH_INTERVAL_MS) {
        if (bufferedSec < MAX_BUFFER_HOLD_SEC) {
          return;
        }
      }

      const merged = new Float32Array(pcmTotalSamplesRef.current);
      let cursor = 0;
      for (const chunk of pcmChunksRef.current) {
        merged.set(chunk, cursor);
        cursor += chunk.length;
      }

      const startSec = batchStartSecRef.current;
      const liveNow =
        vid && Number.isFinite(vid.currentTime) ? vid.currentTime : startSec + mediaDelta;
      const endSec =
        !force && liveNow > startSec + 0.4 && Math.abs(liveNow - (startSec + mediaDelta)) < 4
          ? liveNow
          : startSec + mediaDelta;
      const hadSpeech = speechDetectedInBufferRef.current;

      pcmChunksRef.current = [];
      pcmTotalSamplesRef.current = 0;
      speechDetectedInBufferRef.current = false;
      silenceTailSecRef.current = 0;
      batchStartSecRef.current = endSec;

      if (hadSpeech) {
        enqueueLiveBatchTranslation(merged, sr, startSec, endSec);
      }
    },
    [enqueueLiveBatchTranslation, resetCaptureAccumulator]
  );

  const startLiveAudioCapture = useCallback(() => {
    const vid = videoRef.current;
    if (!vid || translationMode !== "live") return;
    if (sourceMode === "url" && corsIssue) return;

    if (tapDetachRef.current) {
      resetCaptureAccumulator(vid.currentTime || 0);
      setLiveStatus("listening");
      return;
    }

    try {
      batchStartSecRef.current = Math.max(0, vid.currentTime || 0);
      const tap = attachVideoAudioTap(
        vid,
        (samples, sr) => {
          if (isSeekingRef.current || vid.seeking || vid.paused || vid.ended) return;

          sampleRateRef.current = sr;
          pcmChunksRef.current.push(samples);
          pcmTotalSamplesRef.current += samples.length;

          const chunkSec = samples.length / sr;
          const peak = computePeakAmplitude(samples);
          const rms = computeRmsAmplitude(samples);
          if (rms >= SILENCE_RMS_THRESHOLD || peak >= SILENCE_PEAK_THRESHOLD) {
            speechDetectedInBufferRef.current = true;
            silenceTailSecRef.current = 0;
          } else {
            silenceTailSecRef.current += chunkSec;
          }

          const totalSec = pcmTotalSamplesRef.current / sr;

          if (!speechDetectedInBufferRef.current && totalSec >= 4.5) {
            resetCaptureAccumulator(vid.currentTime || batchStartSecRef.current + totalSec);
            return;
          }

          if (
            totalSec >= MAX_LIVE_BATCH_SEC ||
            (speechDetectedInBufferRef.current &&
              totalSec >= MIN_SILENCE_FLUSH_SEC &&
              silenceTailSecRef.current >= SILENCE_TAIL_TRIGGER_SEC) ||
            (speechDetectedInBufferRef.current &&
              totalSec >= SOFT_PAUSE_TARGET_SEC &&
              silenceTailSecRef.current >= 0.16)
          ) {
            flushPcmBuffer(false);
          }
        },
        () => {
          tapDetachRef.current = null;
          switchToHighAccuracyFallback();
          void runHighAccuracyAnalysis(true);
        }
      );

      sampleRateRef.current = tap.sampleRate;
      tapDetachRef.current = tap.detach;
      setLiveStatus("listening");
    } catch {
      switchToHighAccuracyFallback();
      void runHighAccuracyAnalysis(true);
    }
  }, [
    corsIssue,
    flushPcmBuffer,
    resetCaptureAccumulator,
    runHighAccuracyAnalysis,
    sourceMode,
    switchToHighAccuracyFallback,
    translationMode,
  ]);

  const retranslateAllSegments = useCallback(
    async (nextTarget: { key: string; promptLabel: string }, forceRefresh = false) => {
      const currentSegs = segmentsRef.current;
      if (currentSegs.length === 0) return;

      retranslateAbortRef.current?.abort();
      invalidateLiveEpoch();

      const cached = !forceRefresh
        ? translationCacheRef.current.get(nextTarget.key)
        : undefined;
      const isArabicKey =
        nextTarget.key === "preset:ar" ||
        isArabicTargetLanguage(nextTarget.promptLabel);
      const targetUsesArabic = usesArabicScriptTarget(nextTarget.promptLabel);
      const cacheIsValid =
        Boolean(cached) &&
        currentSegs.every((s) => {
          const val = cached!.get(s.id);
          if (!val || !val.trim()) return false;
          if (
            isArabicKey &&
            !containsArabicScript(val) &&
            /[A-Za-z]/.test(s.originalText)
          ) {
            return false;
          }
          if (!targetUsesArabic && containsArabicScript(val)) {
            return false;
          }
          return true;
        });

      if (cached && cacheIsValid) {
        setSegments(
          currentSegs.map((s) => ({
            ...s,
            translatedText: cached.get(s.id) ?? s.translatedText,
          }))
        );
        const vid = videoRef.current;
        if (vid && !vid.paused && !vid.ended && translationMode === "live") {
          setLiveStatus("listening");
        }
        return;
      }

      const controller = new AbortController();
      retranslateAbortRef.current = controller;
      setIsImportedSubtitles(false);
      setImportedSubtitleFileName("");
      setIsRetranslating(true);
      const prevStatus = liveStatusRef.current;
      setLiveStatus("translating");
      setErrorMessage(null);

      try {
        const result = await retranslateVideoSegmentsClient({
          segments: currentSegs.map((s) => ({
            id: s.id,
            originalText: s.originalText,
          })),
          targetLanguageLabel: nextTarget.promptLabel,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (result.detectedSourceLanguage) {
          setDetectedSourceLanguage(result.detectedSourceLanguage);
        }

        const transMap = new Map<string, { translatedText: string; originalText?: string }>();
        for (const row of result.translations) {
          transMap.set(row.id, {
            translatedText: row.translatedText,
            originalText: row.originalText,
          });
        }

        const updatedCache = new Map<string, string>();
        setSegments((prev) =>
          prev.map((seg) => {
            const match = transMap.get(seg.id);
            const nextTrans = match?.translatedText || seg.translatedText;
            const nextOrig =
              match?.originalText && match.originalText.trim()
                ? match.originalText.trim()
                : seg.originalText;
            updatedCache.set(seg.id, nextTrans);
            return {
              ...seg,
              originalText: nextOrig,
              translatedText: nextTrans,
            };
          })
        );
        translationCacheRef.current.set(nextTarget.key, updatedCache);

        const vid = videoRef.current;
        if (vid && !vid.paused && !vid.ended && translationMode === "live") {
          startLiveAudioCapture();
        } else {
          setLiveStatus(
            prevStatus === "analyzing" || prevStatus === "fallback" ? "ready" : prevStatus
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorMessage(formatApiError(err, "Failed to update translation language."));
        setLiveStatus("error");
      } finally {
        if (retranslateAbortRef.current === controller) {
          retranslateAbortRef.current = null;
          setIsRetranslating(false);
        }
      }
    },
    [formatApiError, invalidateLiveEpoch, startLiveAudioCapture, translationMode]
  );

  const handleSelectLanguage = (newId: string) => {
    setSelectedLangId(newId);
    setErrorMessage(null);

    if (newId === OTHER_LANGUAGE_ID || isImportedSubtitlesRef.current) {
      return;
    }

    const found = COMPREHENSIVE_TRANSLATION_LANGUAGES.find((l) => l.id === newId);
    if (found) {
      void retranslateAllSegments({
        key: `preset:${found.id}`,
        promptLabel: found.promptLabel,
      });
    }
  };

  useEffect(() => {
    if (selectedLangId !== OTHER_LANGUAGE_ID || isImportedSubtitlesRef.current) return;
    const trimmed = customLanguageInput.trim();
    if (!trimmed) return;

    const timer = window.setTimeout(() => {
      if (trimmed !== committedCustomLang && !isImportedSubtitlesRef.current) {
        setCommittedCustomLang(trimmed);
        void retranslateAllSegments({
          key: `custom:${trimmed.toLowerCase()}`,
          promptLabel: trimmed,
        });
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [committedCustomLang, customLanguageInput, retranslateAllSegments, selectedLangId]);

  const handleLoadLocalVideo = (file: File) => {
    tapDetachRef.current?.();
    tapDetachRef.current = null;
    invalidateLiveEpoch(0);
    accurateAbortRef.current?.abort();
    repairAbortRef.current?.abort();
    retranslateAbortRef.current?.abort();
    exportAbortRef.current?.abort();
    cachedMonoAudioRef.current = null;

    const preserveImported =
      !activeVideoSrc && isImportedSubtitlesRef.current && segmentsRef.current.length > 0;
    const objUrl = URL.createObjectURL(file);
    translationCacheRef.current.clear();
    loopAnchorIdRef.current = null;
    setEditingSegmentId(null);
    setEditingDraftText("");
    setTranscriptFilter("all");
    setRepairingSegmentId(null);
    setIsExportingVideo(false);
    setExportProgress(null);
    setExportSuccessNotice(null);
    setVerifiedSilentGaps([]);
    setRepairStatusNotice(null);
    setIsVideoMuted(false);
    setSourceMode("local");
    setVideoFile(file);
    setVideoObjectUrl(objUrl);
    setActiveRemoteUrl("");
    setCorsIssue(null);
    setFallbackNotice(null);
    setErrorMessage(null);
    if (!preserveImported) {
      setIsImportedSubtitles(false);
      setImportedSubtitleFileName("");
      setSegments([]);
      setDetectedSourceLanguage("");
      setLiveStatus("idle");
    } else {
      setLiveStatus("ready");
    }
    setCurrentTimeSec(0);
    setVideoDurationSec(0);
    setVideoResolution(null);
  };

  const importSubtitleFile = async (file: File) => {
    setErrorMessage(null);
    setFallbackNotice(null);
    try {
      const content = await file.text();
      const imported = parseSubtitleFileToSegments(content, nextSegmentId);
      if (imported.length === 0) {
        setErrorMessage(t.videoLiveImportSrtErr);
        return;
      }

      tapDetachRef.current?.();
      tapDetachRef.current = null;
      invalidateLiveEpoch(videoRef.current?.currentTime ?? 0);
      accurateAbortRef.current?.abort();
      repairAbortRef.current?.abort();
      retranslateAbortRef.current?.abort();
      translationCacheRef.current.clear();
      loopAnchorIdRef.current = null;
      setSyncOffsetSec(0);
      setEditingSegmentId(null);
      setEditingDraftText("");
      setTranscriptFilter("all");
      setRepairingSegmentId(null);
      setVerifiedSilentGaps([]);
      setRepairStatusNotice(null);
      setIsImportedSubtitles(true);
      setImportedSubtitleFileName(file.name);
      setSegments(imported);
      setDetectedSourceLanguage("");
      setLiveStatus("ready");
    } catch {
      setErrorMessage(t.videoLiveImportSrtErr);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (/\.(srt|vtt|ass|ssa)$/i.test(file.name)) {
        void importSubtitleFile(file);
      } else {
        handleLoadLocalVideo(file);
      }
    }
    e.target.value = "";
  };

  const handleDropZoneDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (/\.(srt|vtt|ass|ssa)$/i.test(file.name)) {
        void importSubtitleFile(file);
      } else {
        handleLoadLocalVideo(file);
      }
    }
  };

  const handleLoadRemoteUrl = async () => {
    const trimmed = remoteUrlDraft.trim();
    if (!trimmed) return;

    urlProbeAbortRef.current?.abort();
    const controller = new AbortController();
    urlProbeAbortRef.current = controller;

    tapDetachRef.current?.();
    tapDetachRef.current = null;
    invalidateLiveEpoch(0);
    setIsProbingUrl(true);
    setCorsIssue(null);
    setFallbackNotice(null);
    setErrorMessage(null);

    const preserveImported =
      !activeVideoSrc && isImportedSubtitlesRef.current && segmentsRef.current.length > 0;

    try {
      const probe = await probeRemoteVideoCors(trimmed, controller.signal);
      if (!probe.ok) {
        setActiveRemoteUrl("");
        if (!preserveImported) {
          setSegments([]);
          setIsImportedSubtitles(false);
          setImportedSubtitleFileName("");
          setDetectedSourceLanguage("");
        }
        setCorsIssue(probe.reason === "youtube_host" ? "youtube_host" : "cors_blocked");
        setLiveStatus("error");
        return;
      }

      translationCacheRef.current.clear();
      cachedMonoAudioRef.current = null;
      loopAnchorIdRef.current = null;
      setTranscriptFilter("all");
      setRepairingSegmentId(null);
      setVerifiedSilentGaps([]);
      setRepairStatusNotice(null);
      setIsVideoMuted(false);
      setVideoFile(null);
      setVideoObjectUrl(null);
      setActiveRemoteUrl(trimmed);
      if (!preserveImported) {
        setIsImportedSubtitles(false);
        setImportedSubtitleFileName("");
        setSegments([]);
        setDetectedSourceLanguage("");
        setLiveStatus("idle");
      } else {
        setLiveStatus("ready");
      }
      setCurrentTimeSec(0);
      setVideoDurationSec(0);
      setVideoResolution(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setCorsIssue("cors_blocked");
      setLiveStatus("error");
    } finally {
      setIsProbingUrl(false);
    }
  };

  const handleModeChange = (nextMode: TranslationMode) => {
    if (nextMode === translationMode) return;
    setTranslationMode(nextMode);
    setErrorMessage(null);

    if (isImportedSubtitlesRef.current) {
      tapDetachRef.current?.();
      tapDetachRef.current = null;
      invalidateLiveEpoch();
      setLiveStatus(segments.length > 0 ? "ready" : "idle");
      return;
    }

    if (nextMode === "high_accuracy") {
      tapDetachRef.current?.();
      tapDetachRef.current = null;
      invalidateLiveEpoch();
      setLiveStatus(segments.length > 0 ? "ready" : "idle");
    } else {
      setFallbackNotice(null);
      const vid = videoRef.current;
      if (vid && !vid.paused && !vid.ended) {
        startLiveAudioCapture();
      } else {
        setLiveStatus(segments.length > 0 ? "paused" : "idle");
      }
    }
  };

  const handleClearSegments = () => {
    invalidateLiveEpoch();
    repairAbortRef.current?.abort();
    translationCacheRef.current.clear();
    loopAnchorIdRef.current = null;
    setIsImportedSubtitles(false);
    setImportedSubtitleFileName("");
    setEditingSegmentId(null);
    setEditingDraftText("");
    setTranscriptFilter("all");
    setRepairingSegmentId(null);
    setExportSuccessNotice(null);
    setVerifiedSilentGaps([]);
    setRepairStatusNotice(null);
    setSegments([]);
    setDetectedSourceLanguage("");
    setErrorMessage(null);
    const vid = videoRef.current;
    if (vid && !vid.paused && translationMode === "live") {
      setLiveStatus("listening");
    } else {
      setLiveStatus("idle");
    }
  };

  const handleResumeAiFromImported = () => {
    setIsImportedSubtitles(false);
    setImportedSubtitleFileName("");
    setErrorMessage(null);
    const vid = videoRef.current;
    if (vid && !vid.paused && !vid.ended && translationMode === "live") {
      startLiveAudioCapture();
    } else {
      setLiveStatus(segments.length > 0 ? "ready" : "idle");
    }
  };

  const handleRepairTimelineGapsAndReview = useCallback(async () => {
    if (isImportedSubtitlesRef.current) return;
    if (!activeVideoSrc || isRepairingTimeline || isAnalyzingAccurate || repairingSegmentId) return;
    if (sourceMode === "url" && corsIssue) return;
    if (segmentsRef.current.length === 0 && videoDurationSec <= 0) return;

    tapDetachRef.current?.();
    tapDetachRef.current = null;
    invalidateLiveEpoch(videoRef.current?.currentTime ?? 0);
    videoRef.current?.pause();

    repairAbortRef.current?.abort();
    const controller = new AbortController();
    repairAbortRef.current = controller;

    const targetLang = activeTargetInfoRef.current;
    setErrorMessage(null);
    setRepairStatusNotice(null);
    setIsRepairingTimeline(true);

    let madeChanges = false;
    let localDetectedSource = detectedSourceLanguage;
    const newlySilentRanges: Array<{ startSec: number; endSec: number }> = [];

    try {
      const diag = analyzeTimelineGapsAndReviewSegments({
        segments: segmentsRef.current,
        totalDurationSec: videoDurationSec,
        isArabicTarget: targetLang.isArabic,
        usesArabicScript: targetLang.usesArabicScript,
        detectedSourceLanguage: localDetectedSource,
        targetPromptLabel: targetLang.promptLabel,
        verifiedSilentRanges: verifiedSilentGaps,
      });

      const audioReviewRanges = diag.reviewSegments
        .filter((r) => r.needsAudioReextract)
        .map((r) => ({ startSec: r.startSec, endSec: r.endSec }));

      const candidateGaps =
        segmentsRef.current.length === 0 && videoDurationSec > 0
          ? [
              {
                id: "gap-full-0",
                startSec: 0,
                endSec: Number(videoDurationSec.toFixed(3)),
                durationSec: Number(videoDurationSec.toFixed(3)),
              },
            ]
          : diag.gaps;
      const needAudioScan = candidateGaps.length > 0 || audioReviewRanges.length > 0;
      let totalChunks = 0;

      if (needAudioScan) {
        let decodedMono =
          cachedMonoAudioRef.current && cachedMonoAudioRef.current.src === activeVideoSrc
            ? cachedMonoAudioRef.current
            : null;

        if (!decodedMono) {
          setAnalyzeProgress({
            current: 0,
            total: 1,
            stage: t.videoLiveRepairStageExtracting,
          });
          let mediaFile = videoFile;
          if (!mediaFile && sourceMode === "url" && activeRemoteUrl) {
            mediaFile = await fetchRemoteVideoAsFile(activeRemoteUrl, controller.signal);
          }
          if (mediaFile) {
            const extracted = await extractEnhanced16kAudioSamples(mediaFile, true);
            if (controller.signal.aborted) return;
            decodedMono = {
              src: activeVideoSrc,
              samples: extracted.samples,
              sampleRate: extracted.sampleRate,
            };
            cachedMonoAudioRef.current = decodedMono;
          }
        }

        if (decodedMono) {
          const audibleGaps: Array<{ startSec: number; endSec: number }> = [];
          for (const g of candidateGaps) {
            const energy = measureMonoRangeEnergy(
              decodedMono.samples,
              decodedMono.sampleRate,
              g.startSec + 0.12,
              Math.max(g.startSec + 0.25, g.endSec - 0.12)
            );
            if (energy.hasSpeechEnergy) {
              audibleGaps.push({ startSec: g.startSec, endSec: g.endSec });
            } else {
              newlySilentRanges.push({ startSec: g.startSec, endSec: g.endSec });
            }
          }

          const windows = buildCoalescedAudioRepairWindows(
            [...audibleGaps, ...audioReviewRanges],
            videoDurationSec,
            0.65,
            1.6
          );

          const allWindowChunks = windows.flatMap((win) =>
            sliceMonoAudioRangeToWavChunks(
              decodedMono.samples,
              decodedMono.sampleRate,
              win.startSec,
              win.endSec,
              46
            )
          );
          totalChunks = allWindowChunks.length;

          for (let cIdx = 0; cIdx < allWindowChunks.length; cIdx++) {
            if (controller.signal.aborted) return;
            const chunk = allWindowChunks[cIdx];
            setAnalyzeProgress({
              current: cIdx + 1,
              total: Math.max(1, totalChunks),
              stage: `${t.videoLiveRepairStageWindow} ${cIdx + 1} ${t.ofWord} ${totalChunks}...`,
            });

            const priorContext = segmentsRef.current
              .filter((s) => s.endSec <= chunk.startSec + 0.4)
              .slice(-3)
              .map((s) => s.originalText.trim())
              .filter(Boolean)
              .join(" ")
              .slice(-260);

            const result = await analyzeHighAccuracyVideoClient({
              audioBase64: chunk.audioBase64,
              mimeType: chunk.mimeType,
              targetLanguageLabel: targetLang.promptLabel,
              chunkOffsetSec: chunk.startSec,
              chunkDurationSec: chunk.durationSec,
              previousContext: priorContext || undefined,
              signal: controller.signal,
            });

            if (controller.signal.aborted) return;
            if (result.detectedSourceLanguage && !localDetectedSource) {
              localDetectedSource = result.detectedSourceLanguage;
              setDetectedSourceLanguage(result.detectedSourceLanguage);
            }

            const chunkEnd = chunk.startSec + chunk.durationSec;
            if (result.segments.length > 0) {
              madeChanges = true;
              setSegments((prev) => {
                const updated = mergeTranslatedSegments(
                  prev,
                  result.segments,
                  chunk.startSec,
                  chunkEnd,
                  nextSegmentId
                );
                let langMap = translationCacheRef.current.get(targetLang.key);
                if (!langMap) {
                  langMap = new Map();
                  translationCacheRef.current.set(targetLang.key, langMap);
                }
                for (const s of updated) {
                  langMap.set(s.id, s.translatedText);
                }
                return updated;
              });
            } else {
              newlySilentRanges.push({ startSec: chunk.startSec, endSec: chunkEnd });
            }
          }
        }
      }

      if (newlySilentRanges.length > 0) {
        setVerifiedSilentGaps((prev) => [...prev, ...newlySilentRanges]);
      }

      const postDiag = analyzeTimelineGapsAndReviewSegments({
        segments: segmentsRef.current,
        totalDurationSec: videoDurationSec,
        isArabicTarget: targetLang.isArabic,
        usesArabicScript: targetLang.usesArabicScript,
        detectedSourceLanguage: localDetectedSource,
        targetPromptLabel: targetLang.promptLabel,
        verifiedSilentRanges: [...verifiedSilentGaps, ...newlySilentRanges],
      });

      const retranslateTargets = segmentsRef.current.filter((seg) => {
        const flag = postDiag.reviewById.get(seg.id);
        return Boolean(
          flag &&
            (flag.needsRetranslateOnly ||
              flag.reason === "wrong_script" ||
              flag.reason === "untranslated")
        );
      });

      if (retranslateTargets.length > 0) {
        setAnalyzeProgress({
          current: Math.max(1, totalChunks),
          total: Math.max(1, totalChunks),
          stage: t.videoLiveRepairStageRetranslate,
        });

        const retransRes = await retranslateVideoSegmentsClient({
          segments: retranslateTargets.map((s) => ({
            id: s.id,
            originalText: s.originalText || s.translatedText,
          })),
          targetLanguageLabel: targetLang.promptLabel,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;
        if (retransRes.detectedSourceLanguage && !localDetectedSource) {
          localDetectedSource = retransRes.detectedSourceLanguage;
          setDetectedSourceLanguage(retransRes.detectedSourceLanguage);
        }

        const fixMap = new Map<string, { translatedText: string; originalText?: string }>();
        for (const row of retransRes.translations) {
          if (row.translatedText && row.translatedText.trim()) {
            fixMap.set(row.id, {
              translatedText: row.translatedText.trim(),
              originalText: row.originalText,
            });
          }
        }

        if (fixMap.size > 0) {
          madeChanges = true;
          setSegments((prev) => {
            const updated = prev.map((seg) => {
              const fix = fixMap.get(seg.id);
              if (!fix) return seg;
              return {
                ...seg,
                originalText:
                  fix.originalText && fix.originalText.trim()
                    ? fix.originalText.trim()
                    : seg.originalText,
                translatedText: fix.translatedText,
              };
            });
            let langMap = translationCacheRef.current.get(targetLang.key);
            if (!langMap) {
              langMap = new Map();
              translationCacheRef.current.set(targetLang.key, langMap);
            }
            for (const s of updated) {
              langMap.set(s.id, s.translatedText);
            }
            return updated;
          });
        }
      }

      const noticeMsg = madeChanges
        ? t.videoLiveRepairDoneNotice
        : t.videoLiveRepairCleanNotice;
      setRepairStatusNotice(noticeMsg);
      window.setTimeout(() => {
        setRepairStatusNotice((cur) => (cur === noticeMsg ? null : cur));
      }, 4500);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "";
      if (msg === "EXTERNAL_HOST_UNSUPPORTED") {
        setCorsIssue("youtube_host");
      } else if (msg === "CORS_BLOCKED") {
        setCorsIssue("cors_blocked");
      } else {
        setErrorMessage(formatApiError(err, "Failed to repair timeline segments."));
      }
    } finally {
      if (repairAbortRef.current === controller) {
        repairAbortRef.current = null;
        setIsRepairingTimeline(false);
        setAnalyzeProgress(null);
      }
    }
  }, [
    activeRemoteUrl,
    activeVideoSrc,
    corsIssue,
    detectedSourceLanguage,
    formatApiError,
    invalidateLiveEpoch,
    isAnalyzingAccurate,
    isRepairingTimeline,
    nextSegmentId,
    repairingSegmentId,
    sourceMode,
    t.ofWord,
    t.videoLiveRepairCleanNotice,
    t.videoLiveRepairDoneNotice,
    t.videoLiveRepairStageExtracting,
    t.videoLiveRepairStageRetranslate,
    t.videoLiveRepairStageWindow,
    verifiedSilentGaps,
    videoDurationSec,
    videoFile,
  ]);

  const handleRepairSingleSegment = useCallback(
    async (seg: VideoTranslatedSegment) => {
      if (isImportedSubtitlesRef.current) return;
      if (
        !activeVideoSrc ||
        isRepairingTimeline ||
        isAnalyzingAccurate ||
        Boolean(repairingSegmentId)
      ) {
        return;
      }
      if (sourceMode === "url" && corsIssue) return;

      tapDetachRef.current?.();
      tapDetachRef.current = null;
      invalidateLiveEpoch(videoRef.current?.currentTime ?? 0);

      repairAbortRef.current?.abort();
      const controller = new AbortController();
      repairAbortRef.current = controller;

      const targetLang = activeTargetInfoRef.current;
      const flag = timelineDiagnostics.reviewById.get(seg.id);
      setErrorMessage(null);
      setRepairStatusNotice(null);
      setRepairingSegmentId(seg.id);

      try {
        if (flag?.needsRetranslateOnly && (seg.originalText || seg.translatedText)) {
          const retransRes = await retranslateVideoSegmentsClient({
            segments: [
              {
                id: seg.id,
                originalText: seg.originalText || seg.translatedText,
              },
            ],
            targetLanguageLabel: targetLang.promptLabel,
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          if (retransRes.detectedSourceLanguage && !detectedSourceLanguage) {
            setDetectedSourceLanguage(retransRes.detectedSourceLanguage);
          }

          const row =
            retransRes.translations.find((r) => r.id === seg.id) ??
            retransRes.translations[0];
          if (row && row.translatedText.trim()) {
            const nextTrans = row.translatedText.trim();
            const nextOrig =
              row.originalText && row.originalText.trim()
                ? row.originalText.trim()
                : seg.originalText;
            setSegments((prev) =>
              prev.map((item) =>
                item.id === seg.id
                  ? { ...item, originalText: nextOrig, translatedText: nextTrans }
                  : item
              )
            );
            let langMap = translationCacheRef.current.get(targetLang.key);
            if (!langMap) {
              langMap = new Map();
              translationCacheRef.current.set(targetLang.key, langMap);
            }
            langMap.set(seg.id, nextTrans);
            setRepairStatusNotice(t.videoLiveRepairDoneNotice);
            window.setTimeout(() => {
              setRepairStatusNotice((cur) =>
                cur === t.videoLiveRepairDoneNotice ? null : cur
              );
            }, 4000);
          }
          return;
        }

        let decodedMono =
          cachedMonoAudioRef.current && cachedMonoAudioRef.current.src === activeVideoSrc
            ? cachedMonoAudioRef.current
            : null;

        if (!decodedMono) {
          let mediaFile = videoFile;
          if (!mediaFile && sourceMode === "url" && activeRemoteUrl) {
            mediaFile = await fetchRemoteVideoAsFile(activeRemoteUrl, controller.signal);
          }
          if (mediaFile) {
            const extracted = await extractEnhanced16kAudioSamples(mediaFile, true);
            if (controller.signal.aborted) return;
            decodedMono = {
              src: activeVideoSrc,
              samples: extracted.samples,
              sampleRate: extracted.sampleRate,
            };
            cachedMonoAudioRef.current = decodedMono;
          }
        }

        if (!decodedMono) return;

        const winStart = Math.max(0, seg.startSec - 0.75);
        const winEnd =
          videoDurationSec > 0
            ? Math.min(videoDurationSec, seg.endSec + 0.75)
            : seg.endSec + 0.75;

        const energy = measureMonoRangeEnergy(
          decodedMono.samples,
          decodedMono.sampleRate,
          winStart,
          winEnd
        );
        if (!energy.hasSpeechEnergy) {
          setRepairStatusNotice(t.videoLiveRepairCleanNotice);
          window.setTimeout(() => {
            setRepairStatusNotice((cur) =>
              cur === t.videoLiveRepairCleanNotice ? null : cur
            );
          }, 4000);
          return;
        }

        const chunks = sliceMonoAudioRangeToWavChunks(
          decodedMono.samples,
          decodedMono.sampleRate,
          winStart,
          winEnd,
          46
        );

        let updatedAny = false;
        for (const chunk of chunks) {
          if (controller.signal.aborted) return;
          const priorContext = segmentsRef.current
            .filter((s) => s.endSec <= chunk.startSec + 0.4)
            .slice(-3)
            .map((s) => s.originalText.trim())
            .filter(Boolean)
            .join(" ")
            .slice(-260);

          const result = await analyzeHighAccuracyVideoClient({
            audioBase64: chunk.audioBase64,
            mimeType: chunk.mimeType,
            targetLanguageLabel: targetLang.promptLabel,
            chunkOffsetSec: chunk.startSec,
            chunkDurationSec: chunk.durationSec,
            previousContext: priorContext || undefined,
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          if (result.detectedSourceLanguage && !detectedSourceLanguage) {
            setDetectedSourceLanguage(result.detectedSourceLanguage);
          }

          if (result.segments.length > 0) {
            updatedAny = true;
            const chunkEnd = chunk.startSec + chunk.durationSec;
            setSegments((prev) => {
              const updated = mergeTranslatedSegments(
                prev,
                result.segments,
                chunk.startSec,
                chunkEnd,
                nextSegmentId
              );
              let langMap = translationCacheRef.current.get(targetLang.key);
              if (!langMap) {
                langMap = new Map();
                translationCacheRef.current.set(targetLang.key, langMap);
              }
              for (const s of updated) {
                langMap.set(s.id, s.translatedText);
              }
              return updated;
            });
          }
        }

        const msg = updatedAny ? t.videoLiveRepairDoneNotice : t.videoLiveRepairCleanNotice;
        setRepairStatusNotice(msg);
        window.setTimeout(() => {
          setRepairStatusNotice((cur) => (cur === msg ? null : cur));
        }, 4000);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "";
        if (msg === "EXTERNAL_HOST_UNSUPPORTED") {
          setCorsIssue("youtube_host");
        } else if (msg === "CORS_BLOCKED") {
          setCorsIssue("cors_blocked");
        } else {
          setErrorMessage(formatApiError(err, "Failed to repair segment."));
        }
      } finally {
        if (repairAbortRef.current === controller) {
          repairAbortRef.current = null;
          setRepairingSegmentId(null);
        }
      }
    },
    [
      activeRemoteUrl,
      activeVideoSrc,
      corsIssue,
      detectedSourceLanguage,
      formatApiError,
      invalidateLiveEpoch,
      isAnalyzingAccurate,
      isRepairingTimeline,
      nextSegmentId,
      repairingSegmentId,
      sourceMode,
      t.videoLiveRepairCleanNotice,
      t.videoLiveRepairDoneNotice,
      timelineDiagnostics.reviewById,
      videoDurationSec,
      videoFile,
    ]
  );

  // Sync-consistent cue jumping
  const handleJumpToSegment = (seg: VideoTranslatedSegment) => {
    const vid = videoRef.current;
    if (!vid) return;
    const dur =
      Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : videoDurationSec;
    const cueWin = getShiftedCueWindow(seg, syncOffsetSec, 0.1);
    const playTarget = dur > 0 ? Math.min(dur, cueWin.startSec) : cueWin.startSec;

    loopAnchorIdRef.current = loopSentence ? seg.id : null;
    beginSeekGuard(vid, playTarget);
    invalidateLiveEpoch(playTarget);
    vid.currentTime = playTarget;
    updateTimelineVisualDom(playTarget, dur);
    setCurrentTimeSec(playTarget);
    if (vid.paused || vid.ended) {
      vid.play().catch(() => undefined);
    }
  };

  const handleToggleLoopSentence = () => {
    setLoopSentence((prev) => {
      const next = !prev;
      if (next) {
        loopAnchorIdRef.current = (activeSegment || segments[0])?.id ?? null;
      } else {
        loopAnchorIdRef.current = null;
      }
      return next;
    });
  };

  const handleStartEditSegment = (seg: VideoTranslatedSegment) => {
    setEditingSegmentId(seg.id);
    if (isImportedSubtitles) {
      setEditingDraftText(seg.translatedText);
    } else {
      const cleaned = sanitizeCaptionForTargetLanguage(
        seg.translatedText,
        activeTargetInfo.usesArabicScript
      );
      setEditingDraftText(
        activeTargetInfo.usesArabicScript ? cleaned || seg.translatedText : cleaned
      );
    }
    setEditingStartSec(seg.startSec);
    setEditingEndSec(seg.endSec);
  };

  const handleSaveEditSegment = (segId: string) => {
    const rawTrimmed = editingDraftText.trim();
    const cleaned = isImportedSubtitles
      ? rawTrimmed
      : sanitizeCaptionForTargetLanguage(rawTrimmed, activeTargetInfo.usesArabicScript) ||
        rawTrimmed;
    if (!cleaned) {
      setEditingSegmentId(null);
      return;
    }
    const safeStart = Number(Math.max(0, editingStartSec).toFixed(3));
    const safeEnd = Number(Math.max(safeStart + 0.1, editingEndSec).toFixed(3));
    setSegments((prev) =>
      prev
        .map((s) =>
          s.id === segId
            ? { ...s, startSec: safeStart, endSec: safeEnd, translatedText: cleaned }
            : s
        )
        .sort((a, b) => a.startSec - b.startSec)
    );
    const langMap = translationCacheRef.current.get(activeTargetInfo.key);
    if (langMap) {
      langMap.set(segId, cleaned);
    }
    setEditingSegmentId(null);
    setEditingDraftText("");
  };

  const handleAddManualSegment = (text: string, startSec: number, endSec: number) => {
    const id = nextSegmentId();
    const newSeg: VideoTranslatedSegment = {
      id,
      startSec: Number(Math.max(0, startSec).toFixed(3)),
      endSec: Number(Math.max(startSec + 0.25, endSec).toFixed(3)),
      originalText: text,
      translatedText: text,
    };
    setSegments((prev) => [...prev, newSeg].sort((a, b) => a.startSec - b.startSec));
    const langMap = translationCacheRef.current.get(activeTargetInfo.key);
    if (langMap) {
      langMap.set(id, text);
    }
  };

  const handleDeleteSegment = (segId: string) => {
    // Auto-align: a neighbouring line takes over the deleted line's time slot.
    // Real pauses (over 1.5s) are left alone so text never drifts from speech.
    setSegments((prev) => {
      const at = prev.findIndex((s) => s.id === segId);
      if (at < 0) return prev;
      const removed = prev[at];
      const list = prev.filter((s) => s.id !== segId);
      const before = list[at - 1];
      const after = list[at];
      if (before && removed.startSec - before.endSec <= 1.5) {
        const limit = after ? after.startSec - 0.02 : removed.endSec;
        const endSec = Math.max(before.endSec, Math.min(removed.endSec, limit));
        list[at - 1] = { ...before, endSec: Number(endSec.toFixed(3)) };
      } else if (after && after.startSec - removed.endSec <= 1.5) {
        const startSec = Math.min(after.startSec, removed.startSec);
        list[at] = { ...after, startSec: Number(startSec.toFixed(3)) };
      }
      return list;
    });
    const langMap = translationCacheRef.current.get(activeTargetInfo.key);
    if (langMap) {
      langMap.delete(segId);
    }
    if (editingSegmentId === segId) {
      setEditingSegmentId(null);
      setEditingDraftText("");
    }
    if (loopAnchorIdRef.current === segId) {
      loopAnchorIdRef.current = null;
    }
  };

  const handleExportVideoWithCaptions = async () => {
    if (!activeVideoSrc || isExportingVideo) return;
    if (sourceMode === "url" && corsIssue) return;

    if (segments.length === 0) {
      setErrorMessage(t.videoLiveExportNeedsSegments);
      return;
    }

    videoRef.current?.pause();
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;

    setErrorMessage(null);
    setExportSuccessNotice(null);
    setIsExportingVideo(true);
    setExportProgress({ percent: 1, currentSec: 0, durationSec: videoDurationSec });

    try {
      const result = await exportVideoWithBurnedCaptions({
        videoSrc: activeVideoSrc,
        isRemoteUrl: sourceMode === "url",
        sourceBlob: videoFile ?? undefined,
        sourceFileSizeBytes: videoFile?.size,
        fileNameBase: videoFile?.name,
        segments,
        targetLanguageLabel: isImportedSubtitles ? "" : activeTargetInfo.promptLabel,
        detectedSourceLanguage: isImportedSubtitles ? "" : detectedSourceLanguage,
        overlayPosition,
        captionFontSize,
        captionStyle,
        wordFollow,
        showOriginalText: isImportedSubtitles ? false : showOriginalText,
        allowArabicScript: isImportedSubtitles ? true : activeTargetInfo.usesArabicScript,
        preserveExactText: isImportedSubtitles,
        syncOffsetSec,
        signal: controller.signal,
        onProgress: setExportProgress,
      });

      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);

      setExportSuccessNotice(
        `${t.videoLiveExportReadyNotice} (${result.width}×${result.height} · ${result.extension.toUpperCase()})`
      );
      window.setTimeout(() => setExportSuccessNotice(null), 5000);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const errName = err instanceof Error ? err.name : "";
      const errMsg = err instanceof Error ? err.message : "";
      if (
        sourceMode === "url" &&
        (errName === "SecurityError" || /tainted|cross-origin|cors/i.test(errMsg))
      ) {
        setCorsIssue("cors_blocked");
      } else {
        setErrorMessage(t.videoLiveExportUnsupportedErr);
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
      setIsExportingVideo(false);
      setExportProgress(null);
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
    setIsExportingVideo(false);
    setExportProgress(null);
  };

  const handleCopyAllTranslations = async () => {
    if (segments.length === 0) return;
    const text = segments
      .map((s) => {
        const lineText = isImportedSubtitles
          ? s.translatedText.trim()
          : (() => {
              const cleanTrans = sanitizeCaptionForTargetLanguage(
                s.translatedText,
                activeTargetInfo.usesArabicScript
              );
              return activeTargetInfo.usesArabicScript
                ? cleanTrans || s.translatedText
                : cleanTrans;
            })();
        if (!lineText) return "";
        return `[${formatVideoClock(s.startSec)}] ${lineText}`;
      })
      .filter(Boolean)
      .join("\n");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadTranscriptTxt = () => {
    if (segments.length === 0) return;
    const text = segments
      .map((s) => {
        const lineText = isImportedSubtitles
          ? s.translatedText.trim()
          : (() => {
              const cleanTrans = sanitizeCaptionForTargetLanguage(
                s.translatedText,
                activeTargetInfo.usesArabicScript
              );
              return activeTargetInfo.usesArabicScript
                ? cleanTrans || s.translatedText
                : cleanTrans;
            })();
        if (!lineText) return "";
        return `[${formatVideoClock(s.startSec)} - ${formatVideoClock(s.endSec)}] ${lineText}`;
      })
      .filter(Boolean)
      .join("\n");
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const baseName =
      (videoFile?.name || importedSubtitleFileName || "video-translation").replace(
        /\.[^.]+$/,
        ""
      ) || "video-translation";
    const suffix = isImportedSubtitles
      ? "subtitles"
      : activeTargetInfo.promptLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "translated";
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}-${suffix}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleDownloadTranscriptSrt = () => {
    if (segments.length === 0) return;
    const formatSrtTs = (sec: number) => {
      const safe = Math.max(0, sec);
      const hrs = Math.floor(safe / 3600);
      const mins = Math.floor((safe % 3600) / 60);
      const s = Math.floor(safe % 60);
      const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(
        s
      ).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
    };

    const cues = segments
      .map((seg) => {
        const mainText = isImportedSubtitles
          ? seg.translatedText.trim()
          : (() => {
              const cleanTrans = sanitizeCaptionForTargetLanguage(
                seg.translatedText,
                activeTargetInfo.usesArabicScript
              );
              return activeTargetInfo.usesArabicScript
                ? cleanTrans || seg.translatedText
                : cleanTrans;
            })();
        if (!mainText) return null;
        const win = getShiftedCueWindow(seg, syncOffsetSec, isImportedSubtitles ? 0.05 : 0.5);
        const includeOrig =
          !isImportedSubtitles &&
          showOriginalText &&
          Boolean(seg.originalText) &&
          seg.originalText.trim() !== mainText.trim();
        const body = includeOrig ? `${mainText}\n${seg.originalText}` : mainText;
        return { start: win.startSec, end: win.endSec, body };
      })
      .filter((c): c is { start: number; end: number; body: string } => c !== null);

    if (cues.length === 0) return;

    const srt = cues
      .map(
        (cue, idx) =>
          `${idx + 1}\n${formatSrtTs(cue.start)} --> ${formatSrtTs(cue.end)}\n${cue.body}`
      )
      .join("\n\n");

    const blob = new Blob([srt], { type: "application/x-subrip;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const baseName =
      (videoFile?.name || importedSubtitleFileName || "video-translation").replace(
        /\.[^.]+$/,
        ""
      ) || "video-translation";
    const suffix = isImportedSubtitles
      ? "subtitles"
      : activeTargetInfo.promptLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "translated";
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}-${suffix}.srt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleSendTranslationToStudio = () => {
    if (segments.length === 0) return;
    const joined = segments
      .map((s) => {
        if (isImportedSubtitles) return s.translatedText.trim();
        const clean = sanitizeCaptionForTargetLanguage(
          s.translatedText,
          activeTargetInfo.usesArabicScript
        );
        return activeTargetInfo.usesArabicScript ? clean || s.translatedText : clean;
      })
      .filter(Boolean)
      .join("\n");
    if (!joined) return;
    const targetStudioLang: LanguageId = activeTargetInfo.studioLangId ?? defaultTargetLanguage;
    onSendToVoiceStudio(targetStudioLang, joined);
  };

  const handleImportSrtFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await importSubtitleFile(file);
  };

  const handleAlignEditingToPlayhead = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const now = Math.max(0, (vid.currentTime || 0) + syncOffsetSec);
    const span = Math.max(0.6, editingEndSec - editingStartSec);
    const nextStart = Number(now.toFixed(3));
    const nextEnd = Number((nextStart + span).toFixed(3));
    setEditingStartSec(nextStart);
    setEditingEndSec(nextEnd);
  };

  // Video element lifecycle handlers
  const handleVideoPlay = () => {
    setErrorMessage(null);
    if (videoRef.current) {
      setIsVideoMuted(videoRef.current.muted || videoRef.current.volume === 0);
    }
    if (isImportedSubtitlesRef.current) {
      setLiveStatus("ready");
      return;
    }
    if (translationMode === "live") {
      startLiveAudioCapture();
    } else {
      setLiveStatus(segments.length > 0 ? "ready" : "idle");
    }
  };

  const handleVideoPause = () => {
    if (videoRef.current?.ended) return;
    if (isImportedSubtitlesRef.current) {
      tapDetachRef.current?.();
      tapDetachRef.current = null;
      setLiveStatus("ready");
      return;
    }
    if (translationMode === "live") {
      flushPcmBuffer(true);
    }
    tapDetachRef.current?.();
    tapDetachRef.current = null;
    if (translationMode === "live") {
      setLiveStatus(segments.length > 0 ? "paused" : "idle");
    }
  };

  const handleVideoVolumeChange = (e: SyntheticEvent<HTMLVideoElement>) => {
    setIsVideoMuted(e.currentTarget.muted || e.currentTarget.volume === 0);
  };

  const handleUnmuteVideo = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = false;
    if (vid.volume === 0) {
      vid.volume = 0.85;
    }
    setIsVideoMuted(false);
  };

  const handleVideoSeeking = () => {
    isSeekingRef.current = true;
    const tNow = videoRef.current?.currentTime ?? 0;
    setCurrentTimeSec(tNow);
    invalidateLiveEpoch(tNow);
  };

  const handleVideoSeeked = () => {
    if (seekGuardTimerRef.current) {
      window.clearTimeout(seekGuardTimerRef.current);
      seekGuardTimerRef.current = 0;
    }
    isSeekingRef.current = false;
    const vid = videoRef.current;
    const tNow = vid?.currentTime ?? 0;
    setCurrentTimeSec(tNow);
    batchStartSecRef.current = tNow;
    if (
      vid &&
      !vid.paused &&
      !vid.ended &&
      translationMode === "live" &&
      !isImportedSubtitlesRef.current
    ) {
      startLiveAudioCapture();
    }
  };

  const handleVideoEnded = () => {
    if (!isImportedSubtitlesRef.current && translationMode === "live") {
      flushPcmBuffer(true);
    }
    tapDetachRef.current?.();
    tapDetachRef.current = null;
    setLiveStatus(segments.length > 0 ? "ready" : "idle");
  };

  const handleVideoError = () => {
    if (sourceMode === "url" && activeRemoteUrl) {
      setCorsIssue("cors_blocked");
      setLiveStatus("error");
    }
  };

  const statusText = useMemo(() => {
    if (isImportedSubtitles && liveStatus !== "translating" && liveStatus !== "error") {
      return t.videoLiveImportedStatus;
    }
    switch (liveStatus) {
      case "listening":
        return t.videoLiveStatusListening;
      case "paused":
        return t.videoLiveStatusPaused;
      case "analyzing":
        return t.videoLiveStatusAnalyzing;
      case "translating":
        return t.videoLiveStatusTranslating;
      case "ready":
        return t.videoLiveStatusReady;
      case "fallback":
        return t.videoLiveStatusFallback;
      case "error":
        return t.videoLiveStatusError;
      default:
        return t.videoLiveStatusIdle;
    }
  }, [isImportedSubtitles, liveStatus, t]);

  const formatSegmentCaption = useCallback(
    (seg: VideoTranslatedSegment | null): string => {
      if (!seg) return "";
      if (isImportedSubtitles) {
        return seg.translatedText;
      }
      const clean = sanitizeCaptionForTargetLanguage(
        seg.translatedText,
        activeTargetInfo.usesArabicScript
      );
      return activeTargetInfo.usesArabicScript ? clean || seg.translatedText : clean;
    },
    [activeTargetInfo.usesArabicScript, isImportedSubtitles]
  );

  const canShowOriginalForSegment = useCallback(
    (seg: VideoTranslatedSegment | null): boolean => {
      if (isImportedSubtitles || !showOriginalText || !seg || !seg.originalText) return false;
      const cleanTrans = formatSegmentCaption(seg);
      if (seg.originalText.trim() === cleanTrans.trim()) return false;
      return true;
    },
    [formatSegmentCaption, isImportedSubtitles, showOriginalText]
  );

  const activeDisplayedText = useMemo(
    () => formatSegmentCaption(activeSegment),
    [activeSegment, formatSegmentCaption]
  );

  const captionDirection = activeDisplayedText
    ? detectTextDirection(
        activeDisplayedText,
        isImportedSubtitles ? "" : activeTargetInfo.promptLabel
      )
    : activeTargetInfo.isRtl
    ? "rtl"
    : "ltr";

  const sourceDirection = activeSegment
    ? detectTextDirection(activeSegment.originalText, detectedSourceLanguage)
    : isRtlLanguageName(detectedSourceLanguage)
    ? "rtl"
    : "ltr";

  const captionFontSizeClass =
    captionFontSize === "sm"
      ? "text-sm sm:text-base"
      : captionFontSize === "md"
      ? "text-base sm:text-lg"
      : "text-lg sm:text-xl";

  const activeCaptionWords = useMemo(() => {
    if (!activeDisplayedText) return [];
    return activeDisplayedText.trim().split(/\s+/).filter(Boolean);
  }, [activeDisplayedText]);

  useLayoutEffect(() => {
    const vid = videoRef.current;
    const now = vid ? vid.currentTime || 0 : currentTimeSec;
    const dur =
      vid && Number.isFinite(vid.duration) && vid.duration > 0
        ? vid.duration
        : videoDurationSec;

    if (!isScrubbingTimelineRef.current) {
      updateTimelineVisualDom(now, dur);
    }

    const track = resolveSmartTrackingState(
      segments,
      now,
      syncOffsetSec,
      isImportedSubtitles
    );
    lastWordIdxRef.current = -1;
    applyLiveWordAndProgressDom(
      track.highlightedWordCount,
      track.progressPct,
      track.isBridgedHold,
      wordFollow && !isImportedSubtitles,
      Boolean(track.displaySegment),
      true
    );
  }, [
    activeSegmentId,
    activeDisplayedText,
    wordFollow,
    isImportedSubtitles,
    smartTracking.isBridgedHold,
    currentTimeSec,
    videoDurationSec,
    segments,
    syncOffsetSec,
    showCaptionBar,
    captionDisplayMode,
    updateTimelineVisualDom,
    applyLiveWordAndProgressDom,
  ]);

  const handleSeekToTime = useCallback(
    (targetSec: number, autoPlay = false) => {
      const vid = videoRef.current;
      if (!vid) return;
      const dur =
        Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : videoDurationSec;
      const clamped = Math.max(0, dur > 0 ? Math.min(dur, targetSec) : targetSec);
      beginSeekGuard(vid, clamped);
      invalidateLiveEpoch(clamped);
      vid.currentTime = clamped;
      updateTimelineVisualDom(clamped, dur);
      setCurrentTimeSec(clamped);
      if (autoPlay && (vid.paused || vid.ended)) {
        vid.play().catch(() => undefined);
      }
    },
    [beginSeekGuard, invalidateLiveEpoch, updateTimelineVisualDom, videoDurationSec]
  );

  const resolveTimelineSecFromClientX = useCallback(
    (clientX: number): { sec: number; pct: number } => {
      const track = timelineTrackRef.current;
      const dur =
        videoDurationSec > 0 ? videoDurationSec : videoRef.current?.duration || 0;
      if (!track || dur <= 0) {
        return { sec: 0, pct: 0 };
      }
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      return {
        sec: ratio * dur,
        pct: ratio * 100,
      };
    },
    [videoDurationSec]
  );

  const handleTimelinePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    isScrubbingTimelineRef.current = true;
    const { sec, pct } = resolveTimelineSecFromClientX(e.clientX);
    setTimelineHoverTip({ sec, pct });
    updateTimelineVisualDom(sec, videoDurationSec);
    handleSeekToTime(sec, false);
  };

  const handleTimelinePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const { sec, pct } = resolveTimelineSecFromClientX(e.clientX);
    setTimelineHoverTip({ sec, pct });
    if (isScrubbingTimelineRef.current) {
      updateTimelineVisualDom(sec, videoDurationSec);
      pendingScrubTimeRef.current = sec;
      if (!scrubSeekRafRef.current) {
        scrubSeekRafRef.current = requestAnimationFrame(() => {
          scrubSeekRafRef.current = 0;
          if (pendingScrubTimeRef.current !== null) {
            handleSeekToTime(pendingScrubTimeRef.current, false);
            pendingScrubTimeRef.current = null;
          }
        });
      }
    }
  };

  const handleTimelinePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (isScrubbingTimelineRef.current) {
      isScrubbingTimelineRef.current = false;
      if (scrubSeekRafRef.current) {
        cancelAnimationFrame(scrubSeekRafRef.current);
        scrubSeekRafRef.current = 0;
      }
      const { sec } = resolveTimelineSecFromClientX(e.clientX);
      pendingScrubTimeRef.current = null;
      handleSeekToTime(sec, false);
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      setTimelineHoverTip(null);
    }
  };

  const handleTimelinePointerCancel = () => {
    isScrubbingTimelineRef.current = false;
    if (scrubSeekRafRef.current) {
      cancelAnimationFrame(scrubSeekRafRef.current);
      scrubSeekRafRef.current = 0;
    }
    pendingScrubTimeRef.current = null;
    setTimelineHoverTip(null);
  };

  const handleTimelinePointerLeave = () => {
    if (!isScrubbingTimelineRef.current) {
      setTimelineHoverTip(null);
    }
  };

  const handleTimelineKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      handleSeekToTime((videoRef.current?.currentTime ?? currentTimeSec) + 5, false);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      handleSeekToTime((videoRef.current?.currentTime ?? currentTimeSec) - 5, false);
    }
  };

  const handleStepSentence = (direction: -1 | 0 | 1) => {
    if (segments.length === 0) return;
    if (direction === 0 && activeSegment) {
      handleJumpToSegment(activeSegment);
      return;
    }
    if (direction === -1) {
      if (smartTracking.previousSegment) {
        handleJumpToSegment(smartTracking.previousSegment);
      } else if (activeSegment) {
        handleJumpToSegment(activeSegment);
      } else {
        handleJumpToSegment(segments[0]);
      }
      return;
    }
    if (direction === 1) {
      if (smartTracking.nextSegment) {
        handleJumpToSegment(smartTracking.nextSegment);
      } else if (segments.length > 0) {
        handleJumpToSegment(segments[segments.length - 1]);
      }
    }
  };

  const handlePlayerStageKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)
    ) {
      return;
    }

    const vid = videoRef.current;
    if (!vid) return;

    if (e.code === "Space" || e.key.toLowerCase() === "k") {
      if (target?.tagName === "VIDEO" && e.code === "Space") return;
      e.preventDefault();
      if (vid.paused || vid.ended) {
        vid.play().catch(() => undefined);
      } else {
        vid.pause();
      }
    } else if (e.key === "ArrowRight") {
      if (target?.tagName === "VIDEO") return;
      e.preventDefault();
      handleSeekToTime((vid.currentTime || 0) + 5);
    } else if (e.key === "ArrowLeft") {
      if (target?.tagName === "VIDEO") return;
      e.preventDefault();
      handleSeekToTime((vid.currentTime || 0) - 5);
    } else if (e.key === "[" && segments.length > 0) {
      e.preventDefault();
      handleStepSentence(-1);
    } else if (e.key === "]" && segments.length > 0) {
      e.preventDefault();
      handleStepSentence(1);
    } else if (e.key.toLowerCase() === "r" && segments.length > 0) {
      e.preventDefault();
      handleToggleLoopSentence();
    } else if (e.key.toLowerCase() === "o") {
      e.preventDefault();
      setShowOriginalText((prev) => !prev);
    } else if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      void toggleStageFullscreen();
    }
  };

  return (
    <section
      id="video-live-translate"
      className="max-w-[1200px] mx-auto px-6 py-10 border-t border-slate-200 dark:border-zinc-800"
    >
      {/* Section Header & Translation Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-emerald-400 mb-1.5">
            <Radio className="w-4 h-4" />
            <span>{t.navVideoTranslate}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            {t.videoLiveTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            {t.videoLiveSubtitle}
          </p>
        </div>

        <div className="flex flex-col items-start lg:items-end gap-1.5 shrink-0">
          <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
            {t.videoLiveModeLabel}
          </span>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => handleModeChange("live")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                translationMode === "live"
                  ? "bg-white dark:bg-zinc-800 text-teal-800 dark:text-emerald-300 shadow-xs"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{t.videoLiveModeLive}</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("high_accuracy")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                translationMode === "high_accuracy"
                  ? "bg-white dark:bg-zinc-800 text-teal-800 dark:text-emerald-300 shadow-xs"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.videoLiveModeAccurate}</span>
            </button>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
            {translationMode === "live"
              ? t.videoLiveModeLiveHint
              : t.videoLiveModeAccurateHint}
          </span>
        </div>
      </div>

      <label className="block mb-4">
        <span className="block mb-1 text-xs font-semibold text-slate-600 dark:text-zinc-400">
          قاموس الأسماء والمصطلحات (اختياري) · Glossary
        </span>
        <textarea
          dir="auto"
          rows={2}
          maxLength={1500}
          value={glossary}
          onChange={(e) => {
            setGlossary(e.target.value);
            try {
              localStorage.setItem(GLOSSARY_STORAGE_KEY, e.target.value);
            } catch {
              // Storage unavailable: the glossary is simply not remembered
            }
          }}
          placeholder="Ahmed Al-Rashid = أحمد الراشد، Kubernetes، موضوع الفيديو ولهجة المتحدث..."
          className="w-full rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 text-sm text-slate-800 dark:text-zinc-200"
        />
      </label>

      {/* Organized 1-Elevation Studio Control Bar */}
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl mb-6 overflow-hidden">
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Zone 1: Media Source & Subtitle Import (6 cols) */}
          <div className="lg:col-span-6 flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode("local");
                    setCorsIssue(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sourceMode === "local"
                      ? "bg-white dark:bg-zinc-800 text-teal-800 dark:text-emerald-300 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.videoLiveSourceLocalBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSourceMode("url")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sourceMode === "url"
                      ? "bg-white dark:bg-zinc-800 text-teal-800 dark:text-emerald-300 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{t.videoLiveSourceUrlBtn}</span>
                </button>
              </div>

              {activeVideoSrc && (
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{t.videoLiveChangeVideoBtn}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => srtInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isImportedSubtitles
                    ? "bg-teal-50 dark:bg-emerald-950/60 text-teal-800 dark:text-emerald-300 border-teal-200 dark:border-emerald-800"
                    : "bg-slate-50 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800"
                }`}
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>{t.videoLiveImportSrtBtn}</span>
              </button>
            </div>

            {sourceMode === "url" && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={remoteUrlDraft}
                  onChange={(e) => setRemoteUrlDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleLoadRemoteUrl();
                    }
                  }}
                  placeholder={t.videoLiveUrlPlaceholder}
                  className="flex-1 px-3.5 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => void handleLoadRemoteUrl()}
                  disabled={isProbingUrl || !remoteUrlDraft.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isProbingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isProbingUrl ? t.videoLiveLoadingUrlBtn : t.videoLiveLoadUrlBtn}</span>
                </button>
              </div>
            )}
          </div>

          {/* Zone 2: Target Language & Mode Action (6 cols) */}
          <div className="lg:col-span-6 flex flex-col gap-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="video-live-target-lang"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200"
              >
                <Globe className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                <span>{t.videoLiveTargetLangLabel}</span>
              </label>

              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                {detectedSourceLanguage
                  ? `${t.videoLiveDetectedSource}: ${detectedSourceLanguage}`
                  : t.videoLiveAutoDetectNote}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                id="video-live-target-lang"
                value={selectedLangId}
                onChange={(e) => handleSelectLanguage(e.target.value)}
                className="flex-1 px-3 py-2 text-xs sm:text-sm font-medium bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 cursor-pointer"
              >
                {COMPREHENSIVE_TRANSLATION_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.nativeName} · {uiLang === "ar" ? lang.arName : lang.enName}
                  </option>
                ))}
                <option value={OTHER_LANGUAGE_ID}>{t.videoLiveOtherLangOption}</option>
              </select>

              {translationMode === "high_accuracy" ? (
                <button
                  type="button"
                  onClick={() => void runHighAccuracyAnalysis(false)}
                  disabled={!activeVideoSrc || isAnalyzingAccurate || Boolean(corsIssue)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isAnalyzingAccurate ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isAnalyzingAccurate ? t.videoLiveAnalyzingBtn : t.videoLiveAnalyzeBtn}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsImportedSubtitles(false);
                    setImportedSubtitleFileName("");
                    invalidateLiveEpoch(videoRef.current?.currentTime ?? 0);
                    const vid = videoRef.current;
                    if (vid && !vid.paused && !vid.ended) {
                      startLiveAudioCapture();
                    }
                  }}
                  disabled={!activeVideoSrc || Boolean(corsIssue)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 disabled:opacity-50 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t.videoLiveRestartLiveBtn}</span>
                </button>
              )}
            </div>

            {selectedLangId === OTHER_LANGUAGE_ID && (
              <input
                type="text"
                dir={isRtlLanguageName(customLanguageInput) ? "rtl" : "auto"}
                value={customLanguageInput}
                onChange={(e) => setCustomLanguageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const trimmed = customLanguageInput.trim();
                    if (trimmed) {
                      setCommittedCustomLang(trimmed);
                      if (!isImportedSubtitlesRef.current) {
                        void retranslateAllSegments({
                          key: `custom:${trimmed.toLowerCase()}`,
                          promptLabel: trimmed,
                        });
                      }
                    }
                  }
                }}
                placeholder={t.videoLiveCustomLangPlaceholder}
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-zinc-950 border border-teal-500/40 dark:border-emerald-500/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              />
            )}
          </div>
        </div>

        {/* Zone 3: Integrated Status Strip & Primary Video Export */}
        <div className="px-5 py-3 bg-slate-50/70 dark:bg-zinc-950/60 border-t border-slate-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-600 dark:text-zinc-300 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-zinc-200">
              {(isAnalyzingAccurate || isRetranslating || inFlightLiveBatches > 0) && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-emerald-400" />
              )}
              <span>{statusText}</span>
            </span>

            {videoFile && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
                <span className="text-slate-500 dark:text-zinc-400 truncate max-w-[220px]">
                  {videoFile.name}
                </span>
              </>
            )}

            {videoDurationSec > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
                <span
                  ref={statusClockRef}
                  className="font-mono tabular-nums text-slate-500 dark:text-zinc-400"
                >
                  {formatVideoClock(currentTimeSec)} / {formatVideoClock(videoDurationSec)}
                </span>
              </>
            )}

            {videoResolution && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                  {videoResolution.width}×{videoResolution.height}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
                <span className="text-slate-500 dark:text-zinc-400">
                  {t.videoLiveOriginalQualityBadge}
                </span>
              </>
            )}
          </div>

          {activeVideoSrc && !corsIssue && (
            <button
              type="button"
              onClick={() => void handleExportVideoWithCaptions()}
              disabled={isExportingVideo || segments.length === 0}
              title={
                segments.length === 0
                  ? t.videoLiveExportNeedsSegments
                  : t.videoLiveDownloadVideoBtn
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isExportingVideo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>
                {isExportingVideo ? t.videoLiveExportingBtn : t.videoLiveDownloadVideoBtn}
              </span>
            </button>
          )}
        </div>

        {/* Conditional Contextual Banners */}
        {(analyzeProgress ||
          exportProgress ||
          exportSuccessNotice ||
          repairStatusNotice ||
          fallbackNotice ||
          corsIssue ||
          (activeVideoSrc &&
            translationMode === "live" &&
            !isImportedSubtitles &&
            isVideoMuted) ||
          rateLimitWaitSec > 0 ||
          errorMessage) && (
          <div className="px-5 py-3 border-t border-slate-200 dark:border-zinc-800 flex flex-col gap-2.5">
            {analyzeProgress && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-300">
                  <span>{analyzeProgress.stage}</span>
                  <span className="font-mono tabular-nums font-medium">
                    {Math.round(
                      (analyzeProgress.current / Math.max(1, analyzeProgress.total)) * 100
                    )}
                    %
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-700 dark:bg-emerald-500 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (analyzeProgress.current / Math.max(1, analyzeProgress.total)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {exportProgress && (
              <div className="p-3 bg-teal-50/70 dark:bg-emerald-950/35 border border-teal-200 dark:border-emerald-800/70 rounded-lg flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-teal-900 dark:text-emerald-200">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-emerald-400" />
                    <span>
                      {t.videoLiveExportProgressHint}
                      {videoResolution
                        ? ` (${videoResolution.width}×${videoResolution.height})`
                        : ""}
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums font-semibold">
                      {exportProgress.durationSec > 0
                        ? `${formatVideoClock(exportProgress.currentSec)} / ${formatVideoClock(
                            exportProgress.durationSec
                          )} · `
                        : ""}
                      {exportProgress.percent}%
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelExport}
                      className="px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900 rounded hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                    >
                      {t.videoLiveCancelExportBtn}
                    </button>
                  </div>
                </div>
                <div className="h-1.5 w-full bg-teal-100 dark:bg-emerald-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-700 dark:bg-emerald-400 transition-all duration-200"
                    style={{ width: `${Math.min(100, exportProgress.percent)}%` }}
                  />
                </div>
              </div>
            )}

            {activeVideoSrc &&
              translationMode === "live" &&
              !isImportedSubtitles &&
              isVideoMuted && (
                <div className="px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>{t.videoLiveMutedWarning}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleUnmuteVideo}
                    className="px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200 bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-700 rounded-md hover:bg-amber-100 dark:hover:bg-amber-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.videoLiveUnmuteBtn}
                  </button>
                </div>
              )}

            {exportSuccessNotice && (
              <div className="px-3.5 py-2.5 text-xs text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/40 border border-teal-200 dark:border-emerald-800/70 rounded-lg flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{exportSuccessNotice}</span>
              </div>
            )}

            {repairStatusNotice && (
              <div className="px-3.5 py-2.5 text-xs text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/40 border border-teal-200 dark:border-emerald-800/70 rounded-lg flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{repairStatusNotice}</span>
              </div>
            )}

            {fallbackNotice && (
              <div className="px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg">
                {fallbackNotice}
              </div>
            )}

            {corsIssue && (
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                      {t.videoLiveCorsAlertTitle}
                    </h3>
                    <p className="mt-1 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                      {corsIssue === "youtube_host"
                        ? t.videoLiveCorsYouTubeBody
                        : t.videoLiveCorsBlockedBody}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSourceMode("local");
                    videoInputRef.current?.click();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.videoLiveUploadLocalCta}</span>
                </button>
              </div>
            )}

            {rateLimitWaitSec > 0 ? (
              <div className="px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg">
                <span className="tabular-nums">
                  {uiLang === "ar"
                    ? `تم بلوغ حد سرعة الطلبات مؤقتاً — ستُستأنف الترجمة تلقائياً بعد ${rateLimitWaitSec} ثانية.`
                    : `Temporary rate limit reached — live translation will auto-resume in ${rateLimitWaitSec}s.`}
                </span>
              </div>
            ) : (
              errorMessage && (
                <div className="px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg">
                  {errorMessage}
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Hidden file inputs */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.mkv,.m4v"
        onChange={handleFileInputChange}
        className="hidden"
      />
      <input
        ref={srtInputRef}
        type="file"
        accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip"
        onChange={(e) => void handleImportSrtFile(e)}
        className="hidden"
      />

      {/* Main 12-Col Synchronized Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col gap-3">
          <VideoStagePlayer
            uiLang={uiLang}
            activeVideoSrc={activeVideoSrc}
            sourceMode={sourceMode}
            isDragOver={isDragOver}
            isStageFullscreen={isStageFullscreen}
            playerStageStyle={playerStageStyle}
            videoDurationSec={videoDurationSec}
            currentTimeSec={currentTimeSec}
            playbackRate={playbackRate}
            loopSentence={loopSentence}
            showCaptionBar={showCaptionBar}
            showOriginalText={showOriginalText}
            captionDisplayMode={captionDisplayMode}
            overlayPosition={overlayPosition}
            captionStyle={captionStyle}
            captionFontSize={captionFontSize}
            wordFollow={wordFollow}
            syncOffsetSec={syncOffsetSec}
            isImportedSubtitles={isImportedSubtitles}
            importedSubtitleFileName={importedSubtitleFileName}
            targetCaptionLabel={activeTargetInfo.captionLabel}
            isArabicTarget={activeTargetInfo.isArabic}
            liveStatus={liveStatus}
            hasSegments={segments.length > 0}
            segments={segments}
            smartTracking={smartTracking}
            activeSegment={activeSegment}
            activeDisplayedText={activeDisplayedText}
            activeCaptionWords={activeCaptionWords}
            captionDirection={captionDirection}
            sourceDirection={sourceDirection}
            captionFontSizeClass={captionFontSizeClass}
            timelineDiagnostics={timelineDiagnostics}
            timelineHoverTip={timelineHoverTip}
            isRepairingTimeline={isRepairingTimeline}
            isAnalyzingAccurate={isAnalyzingAccurate}
            hasCorsIssue={Boolean(corsIssue)}
            labels={{
              dropPrompt: t.videoLiveDropPrompt,
              dropActivePrompt: t.videoLiveDropActivePrompt,
              orDropSubtitles: t.videoLiveOrDropSubtitles,
              importSrtBtn: t.videoLiveImportSrtBtn,
              fullscreenBtn: t.videoLiveFullscreenBtn,
              exitFullscreenBtn: t.videoLiveExitFullscreenBtn,
              timelineLabel: t.videoLiveTimelineLabel,
              gapTooltipPrefix: t.videoLiveGapTooltipPrefix,
              repairTimelineHint: t.videoLiveRepairTimelineHint,
              repairTimelineBtn: t.videoLiveRepairTimelineBtn,
              repairingBtn: t.videoLiveRepairingBtn,
              prevBtn: t.videoLivePrevBtn,
              replayBtn: t.videoLiveReplayBtn,
              nextBtn: t.videoLiveNextBtn,
              loopSentenceBtn: t.videoLiveLoopSentenceBtn,
              showOriginalLabel: t.videoLiveShowOriginalLabel,
              toggleBarShow: t.videoLiveToggleBarShow,
              toggleBarHide: t.videoLiveToggleBarHide,
              appearanceSettingsBtn: t.videoLiveAppearanceSettingsBtn,
              displayModeLabel: t.videoLiveDisplayModeLabel,
              displayOnVideo: t.videoLiveDisplayOnVideo,
              displayBelow: t.videoLiveDisplayBelow,
              displayBoth: t.videoLiveDisplayBoth,
              captionPositionLabel: t.videoLiveCaptionPositionLabel,
              posBottom: t.videoLivePosBottom,
              posTop: t.videoLivePosTop,
              captionStyleLabel: t.videoLiveCaptionStyleLabel,
              styleBox: t.videoLiveCaptionStyleBox,
              styleCinema: t.videoLiveCaptionStyleCinema,
              styleOutline: t.videoLiveCaptionStyleOutline,
              captionSizeLabel: t.videoLiveCaptionSizeLabel,
              sizeSmall: t.videoLiveTextSizeSmall,
              sizeMedium: t.videoLiveTextSizeMedium,
              sizeLarge: t.videoLiveTextSizeLarge,
              wordFollowLabel: t.videoLiveWordFollowLabel,
              syncLabel: t.videoLiveSyncLabel,
              importedStatus: t.videoLiveImportedStatus,
              captionSilent: t.videoLiveCaptionSilent,
              captionWaiting: t.videoLiveCaptionWaiting,
              nextCueLabel: t.videoLiveNextCueLabel,
              shortcutsHint: t.videoLiveShortcutsHint,
            }}
            playerStageRef={playerStageRef}
            videoRef={videoRef}
            timelineTrackRef={timelineTrackRef}
            timelineNeedleRef={timelineNeedleRef}
            timelineClockRef={timelineClockRef}
            overlayWordsWrapRef={overlayWordsWrapRef}
            belowWordsWrapRef={belowWordsWrapRef}
            overlayProgressBarRef={overlayProgressBarRef}
            belowProgressBarRef={belowProgressBarRef}
            canShowOriginalForSegment={canShowOriginalForSegment}
            formatSegmentCaption={formatSegmentCaption}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDropZoneDrop}
            onPickVideoFile={() => videoInputRef.current?.click()}
            onPickSubtitleFile={() => srtInputRef.current?.click()}
            onStageKeyDown={handlePlayerStageKeyDown}
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = playbackRate;
              setIsVideoMuted(e.currentTarget.muted || e.currentTarget.volume === 0);
              const dur = e.currentTarget.duration || 0;
              setVideoDurationSec(dur);
              updateTimelineVisualDom(e.currentTarget.currentTime || 0, dur);
              const vw = e.currentTarget.videoWidth || 0;
              const vh = e.currentTarget.videoHeight || 0;
              if (vw > 0 && vh > 0) {
                setVideoResolution({ width: vw, height: vh });
              }
            }}
            onTimeUpdate={(e) => {
              if (!e.currentTarget.paused && !e.currentTarget.ended) return;
              const now = e.currentTarget.currentTime || 0;
              const dur =
                Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
                  ? e.currentTarget.duration
                  : videoDurationSec;
              updateTimelineVisualDom(now, dur);
              setCurrentTimeSec(now);
            }}
            onPlay={handleVideoPlay}
            onPause={handleVideoPause}
            onVolumeChange={handleVideoVolumeChange}
            onSeeking={handleVideoSeeking}
            onSeeked={handleVideoSeeked}
            onEnded={handleVideoEnded}
            onError={handleVideoError}
            onToggleFullscreen={() => void toggleStageFullscreen()}
            onTimelinePointerDown={handleTimelinePointerDown}
            onTimelinePointerMove={handleTimelinePointerMove}
            onTimelinePointerUp={handleTimelinePointerUp}
            onTimelinePointerCancel={handleTimelinePointerCancel}
            onTimelinePointerLeave={handleTimelinePointerLeave}
            onTimelineKeyDown={handleTimelineKeyDown}
            onRepairAll={() => void handleRepairTimelineGapsAndReview()}
            onStepSentence={handleStepSentence}
            onToggleLoopSentence={handleToggleLoopSentence}
            onChangePlaybackRate={setPlaybackRate}
            onToggleShowOriginal={() => setShowOriginalText((prev) => !prev)}
            onToggleShowCaptionBar={() => setShowCaptionBar((prev) => !prev)}
            onChangeCaptionDisplayMode={setCaptionDisplayMode}
            onChangeOverlayPosition={setOverlayPosition}
            onChangeCaptionStyle={setCaptionStyle}
            onChangeCaptionFontSize={setCaptionFontSize}
            onToggleWordFollow={() => setWordFollow((prev) => !prev)}
            onNudgeSyncOffset={(delta) =>
              setSyncOffsetSec((s) =>
                delta === null ? 0 : Number(Math.max(-5, Math.min(5, s + delta)).toFixed(1))
              )
            }
          />
        </div>

        <TranscriptPanel
          segments={segments}
          filteredSegments={filteredTranscriptSegments}
          activeSegment={activeSegment}
          smartTracking={smartTracking}
          timelineDiagnostics={timelineDiagnostics}
          currentTimeSec={currentTimeSec}
          autoFollow={autoFollow}
          transcriptSearch={transcriptSearch}
          transcriptFilter={transcriptFilter}
          isImportedSubtitles={isImportedSubtitles}
          importedSubtitleFileName={importedSubtitleFileName}
          detectedSourceLanguage={detectedSourceLanguage}
          targetPromptLabel={activeTargetInfo.promptLabel}
          isRtlTarget={activeTargetInfo.isRtl}
          isRetranslating={isRetranslating}
          copiedTranscript={copiedTranscript}
          activeVideoSrc={activeVideoSrc}
          hasCorsIssue={Boolean(corsIssue)}
          isRepairingTimeline={isRepairingTimeline}
          isAnalyzingAccurate={isAnalyzingAccurate}
          repairingSegmentId={repairingSegmentId}
          isExportingVideo={isExportingVideo}
          editingSegmentId={editingSegmentId}
          editingDraftText={editingDraftText}
          editingStartSec={editingStartSec}
          editingEndSec={editingEndSec}
          labels={{
            transcriptTitle: t.videoLiveTranscriptTitle,
            transcriptHint: t.videoLiveTranscriptHint,
            transcriptEmpty: t.videoLiveTranscriptEmpty,
            noSearchMatch: t.videoLiveNoSearchMatch,
            jumpActiveBtn: t.videoLiveJumpActiveBtn,
            autoFollowBtn: t.videoLiveAutoFollow,
            importSrtBtn: t.videoLiveImportSrtBtn,
            addCueBtn: t.videoLiveAddCueBtn,
            addCuePlaceholder: t.videoLiveAddCuePlaceholder,
            retranslateBtn: t.videoLiveRetranslateBtn,
            copyBtn: t.videoLiveCopyBtn,
            copied: t.copied,
            downloadTxtBtn: t.videoLiveDownloadTxtBtn,
            downloadSrtBtn: t.videoLiveDownloadSrtBtn,
            clearBtn: t.videoLiveClearBtn,
            searchPlaceholder: t.videoLiveSearchPlaceholder,
            clearSearchBtn: t.videoLiveClearSearchBtn,
            filterAllBtn: t.videoLiveFilterAllBtn,
            filterReviewBtn: t.videoLiveFilterReviewBtn,
            importedBadge: t.videoLiveImportedBadge,
            importedResumeAiBtn: t.videoLiveImportedResumeAiBtn,
            needsReviewLabel: t.videoLiveNeedsReviewLabel,
            repairSegmentBtn: t.videoLiveRepairSegmentBtn,
            editSegmentBtn: t.videoLiveEditSegmentBtn,
            deleteSegmentBtn: t.videoLiveDeleteSegmentBtn,
            timingStartLabel: t.videoLiveTimingStartLabel,
            timingEndLabel: t.videoLiveTimingEndLabel,
            alignNowBtn: t.videoLiveAlignNowBtn,
            saveSegmentBtn: t.videoLiveSaveSegmentBtn,
            cancelEditBtn: t.videoLiveCancelEditBtn,
            segmentsCountLabel: t.videoLiveSegmentsCountLabel,
            exportingBtn: t.videoLiveExportingBtn,
            downloadVideoBtn: t.videoLiveDownloadVideoBtn,
            sendToStudioBtn: t.videoLiveSendToStudioBtn,
          }}
          transcriptContainerRef={transcriptContainerRef}
          segmentRowRefs={segmentRowRefs}
          activeRowProgressBarRef={activeRowProgressBarRef}
          activeRowPctRef={activeRowPctRef}
          formatSegmentCaption={formatSegmentCaption}
          canShowOriginalForSegment={canShowOriginalForSegment}
          onScrollToActive={scrollRowIntoTranscriptView}
          onToggleAutoFollow={() => setAutoFollow((prev) => !prev)}
          onPickSubtitleFile={() => srtInputRef.current?.click()}
          onRetranslateAll={() =>
            void retranslateAllSegments(
              {
                key: activeTargetInfo.key,
                promptLabel: activeTargetInfo.promptLabel,
              },
              true
            )
          }
          onCopyAll={() => void handleCopyAllTranslations()}
          onDownloadTxt={handleDownloadTranscriptTxt}
          onDownloadSrt={handleDownloadTranscriptSrt}
          onClearAll={handleClearSegments}
          onSearchChange={setTranscriptSearch}
          onFilterChange={setTranscriptFilter}
          onResumeAiFromImported={handleResumeAiFromImported}
          onJumpToSegment={handleJumpToSegment}
          onRepairSingleSegment={(seg) => void handleRepairSingleSegment(seg)}
          onStartEditSegment={handleStartEditSegment}
          onEditingDraftChange={setEditingDraftText}
          onEditingStartChange={setEditingStartSec}
          onEditingEndChange={setEditingEndSec}
          onAlignEditingToPlayhead={handleAlignEditingToPlayhead}
          onSaveEditSegment={handleSaveEditSegment}
          onCancelEditSegment={() => setEditingSegmentId(null)}
          onDeleteSegment={handleDeleteSegment}
          onAddManualSegment={handleAddManualSegment}
          onExportVideo={() => void handleExportVideoWithCaptions()}
          onSendToStudio={handleSendTranslationToStudio}
        />
      </div>
    </section>
  );
}
