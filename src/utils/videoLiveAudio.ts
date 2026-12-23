import { encodePcm16MonoWavBase64 } from "./audioExtractor";

export interface TranslationLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  dir: "rtl" | "ltr";
}

export interface TimelineSegmentLike {
  id: string;
  startSec: number;
  endSec: number;
  originalText: string;
  translatedText: string;
  isImported?: boolean;
  needsReview?: boolean;
  reviewReason?: "missing_translation" | "wrong_language" | "short_fragment" | "duplicate" | "gap_adjacent";
}

export interface TimelineGapRegion {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface TimelineDiagnostics {
  gaps: TimelineGapRegion[];
  reviewSegmentIds: string[];
  reviewReasonsById: Record<string, string>;
  totalGapSec: number;
  missingCount: number;
}

export interface RepairWindow {
  startSec: number;
  endSec: number;
  kind: "gap" | "review" | "mixed";
  targetSegmentIds: string[];
}

export interface VideoAudioTap {
  audioCtx: AudioContext;
  source: MediaElementAudioSourceNode;
  processor: ScriptProcessorNode;
  gain: GainNode;
}

const elementTapMap = new WeakMap<HTMLMediaElement, { audioCtx: AudioContext; source: MediaElementAudioSourceNode }>();

export const COMPREHENSIVE_TRANSLATION_LANGUAGES: TranslationLanguageOption[] = [
  { code: "ar", label: "العربية (Arabic)", nativeLabel: "العربية", dir: "rtl" },
  { code: "en", label: "English (الإنجليزية)", nativeLabel: "English", dir: "ltr" },
  { code: "fr", label: "Français (الفرنسية)", nativeLabel: "Français", dir: "ltr" },
  { code: "es", label: "Español (الإسبانية)", nativeLabel: "Español", dir: "ltr" },
  { code: "de", label: "Deutsch (الألمانية)", nativeLabel: "Deutsch", dir: "ltr" },
  { code: "tr", label: "Türkçe (التركية)", nativeLabel: "Türkçe", dir: "ltr" },
  { code: "ur", label: "اردو (الأردية)", nativeLabel: "اردو", dir: "rtl" },
  { code: "fa", label: "فارسی (الفارسية)", nativeLabel: "فارسی", dir: "rtl" },
  { code: "hi", label: "हिन्दी (الهندية)", nativeLabel: "हिन्दी", dir: "ltr" },
  { code: "ru", label: "Русский (الروسية)", nativeLabel: "Русский", dir: "ltr" },
  { code: "zh", label: "中文 (الصينية)", nativeLabel: "中文", dir: "ltr" },
  { code: "ja", label: "日本語 (اليابانية)", nativeLabel: "日本語", dir: "ltr" },
  { code: "ko", label: "한국어 (الكورية)", nativeLabel: "한국어", dir: "ltr" },
  { code: "it", label: "Italiano (الإيطالية)", nativeLabel: "Italiano", dir: "ltr" },
  { code: "pt", label: "Português (البرتغالية)", nativeLabel: "Português", dir: "ltr" },
  { code: "nl", label: "Nederlands (الهولندية)", nativeLabel: "Nederlands", dir: "ltr" },
  { code: "id", label: "Bahasa Indonesia (الإندونيسية)", nativeLabel: "Bahasa Indonesia", dir: "ltr" },
  { code: "ms", label: "Bahasa Melayu (الماليزية)", nativeLabel: "Bahasa Melayu", dir: "ltr" },
];

const RTL_STRONG_CHAR = /[\u0590-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const LTR_STRONG_CHAR = /[A-Za-z\u00C0-\u02B8\u0370-\u052F\u0900-\u0D7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;
const ARABIC_SCRIPT_CHAR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** First-strong Unicode directional character check for mixed Arabic/English text. */
export function detectTextDirection(text: string): "rtl" | "ltr" {
  const value = String(text || "");
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (RTL_STRONG_CHAR.test(ch)) return "rtl";
    if (LTR_STRONG_CHAR.test(ch)) return "ltr";
  }
  return "ltr";
}

export function isRtlLanguageName(name: string): boolean {
  const lower = String(name || "").toLowerCase();
  return /\b(ar|arabic|urdu|ur|farsi|persian|fa|hebrew|he|pashto|kurdish)\b|عرب|أرد|اردو|فارس|عبر|كرد/.test(lower);
}

export function isArabicTargetLanguage(name: string): boolean {
  const lower = String(name || "").toLowerCase();
  return /\b(ar|arabic)\b|عرب/.test(lower);
}

export function usesArabicScriptTarget(name: string): boolean {
  const lower = String(name || "").toLowerCase();
  return /\b(ar|arabic|urdu|ur|persian|farsi|fa|pashto|sorani|sindhi)\b|عرب|أرد|اردو|فارس|كرد/.test(lower);
}

export function containsArabicScript(text: string): boolean {
  return ARABIC_SCRIPT_CHAR.test(String(text || ""));
}

export function sanitizeCaptionForTargetLanguage(text: string, targetLanguage: string): string {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "";
  if (usesArabicScriptTarget(targetLanguage)) {
    // Keep newlines intact for verbatim/multi-line subtitles while stripping stray RTL marker artifacts
    return trimmed.replace(/[\u200B-\u200D\uFEFF]/g, "");
  }
  return trimmed.replace(/[\u200B-\u200D\uFEFF]/g, "");
}

export function formatVideoClock(seconds: number, includeMs = false): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);

  const base =
    hrs > 0
      ? `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  return includeMs ? `${base}.${String(ms).padStart(3, "0")}` : base;
}

export function computePeakAmplitude(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  return peak;
}

export function computeRmsAmplitude(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / samples.length);
}

export async function downsampleFloatBufferTo16kWavBase64Async(
  chunks: Float32Array[],
  inputSampleRate: number
): Promise<string> {
  let totalLen = 0;
  for (const chunk of chunks) totalLen += chunk.length;
  if (totalLen === 0) return "";

  const merged = new Float32Array(totalLen);
  let cursor = 0;
  for (const chunk of chunks) {
    merged.set(chunk, cursor);
    cursor += chunk.length;
  }

  const targetRate = 16000;
  let resampled: Float32Array;
  if (Math.abs(inputSampleRate - targetRate) < 1) {
    resampled = merged;
  } else {
    const ratio = inputSampleRate / targetRate;
    const outLen = Math.max(1, Math.round(merged.length / ratio));
    resampled = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = merged[idx] ?? 0;
      const s1 = merged[Math.min(idx + 1, merged.length - 1)] ?? s0;
      resampled[i] = s0 + (s1 - s0) * frac;
    }
  }

  return encodePcm16MonoWavBase64(resampled, targetRate);
}

export function attachVideoAudioTap(
  videoEl: HTMLVideoElement,
  onSamples: (samples: Float32Array, sampleRate: number) => void
): VideoAudioTap | null {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let entry = elementTapMap.get(videoEl);
  if (!entry) {
    const audioCtx = new AudioCtx();
    const source = audioCtx.createMediaElementSource(videoEl);
    // Keep audio playing cleanly through speakers even before capture begins
    source.connect(audioCtx.destination);
    entry = { audioCtx, source };
    elementTapMap.set(videoEl, entry);
  }

  if (entry.audioCtx.state === "suspended") {
    void entry.audioCtx.resume().catch(() => undefined);
  }

  const processor = entry.audioCtx.createScriptProcessor(4096, 1, 1);
  const gain = entry.audioCtx.createGain();
  gain.gain.value = 0; // Mute duplicate path through ScriptProcessor

  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    const input = event.inputBuffer.getChannelData(0);
    onSamples(new Float32Array(input), entry!.audioCtx.sampleRate);
  };

  entry.source.connect(processor);
  processor.connect(gain);
  gain.connect(entry.audioCtx.destination);

  return {
    audioCtx: entry.audioCtx,
    source: entry.source,
    processor,
    gain,
  };
}

export function destroyVideoAudioTap(tap: VideoAudioTap | null): void {
  if (!tap) return;
  try {
    tap.processor.onaudioprocess = null;
    tap.source.disconnect(tap.processor);
    tap.processor.disconnect(tap.gain);
    tap.gain.disconnect();
  } catch {
    // Ignore already disconnected nodes
  }
}

export async function probeRemoteVideoCors(url: string): Promise<{ ok: boolean; corsReady: boolean; reason?: string }> {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/i.test(parsed.protocol)) {
      return { ok: false, corsReady: false, reason: "Invalid URL protocol" };
    }
  } catch {
    return { ok: false, corsReady: false, reason: "Malformed URL" };
  }

  try {
    const res = await fetch(url, { method: "HEAD", mode: "cors" });
    return { ok: res.ok, corsReady: true, reason: res.ok ? undefined : `HTTP ${res.status}` };
  } catch {
    return { ok: true, corsReady: false, reason: "CORS blocked for direct audio capture" };
  }
}

export async function fetchRemoteVideoAsFile(url: string): Promise<File> {
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const blob = await res.blob();
  const contentType = blob.type || "video/mp4";
  const fileName = url.split("/").pop()?.split("?")[0] || "remote-video.mp4";
  return new File([blob], fileName, { type: contentType });
}

export function getShiftedCueWindow(
  seg: Pick<TimelineSegmentLike, "startSec" | "endSec">,
  syncOffsetSec: number,
  durationSec?: number
): { startSec: number; endSec: number } {
  const start = Math.max(0, seg.startSec + syncOffsetSec);
  const rawEnd = Math.max(start + 0.08, seg.endSec + syncOffsetSec);
  const end =
    typeof durationSec === "number" && durationSec > 0
      ? Math.min(durationSec, Math.max(start + 0.08, rawEnd))
      : rawEnd;
  return { startSec: start, endSec: end };
}

export function findHoveredSegmentAtPlayhead<T extends TimelineSegmentLike>(
  segments: T[],
  timeSec: number,
  syncOffsetSec = 0,
  durationSec?: number
): T | null {
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const win = getShiftedCueWindow(seg, syncOffsetSec, durationSec);
    if (timeSec >= win.startSec && timeSec <= win.endSec) {
      return seg;
    }
  }
  return null;
}

export function resolveSmartTrackingState<T extends TimelineSegmentLike>(
  segments: T[],
  currentTimeSec: number,
  syncOffsetSec = 0,
  durationSec?: number
): {
  activeSegment: T | null;
  upcomingSegment: T | null;
  wordProgress: number;
} {
  if (!segments.length) {
    return { activeSegment: null, upcomingSegment: null, wordProgress: 0 };
  }

  let activeSegment: T | null = null;
  let upcomingSegment: T | null = null;
  let wordProgress = 0;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const win = getShiftedCueWindow(seg, syncOffsetSec, durationSec);
    if (currentTimeSec >= win.startSec && currentTimeSec <= win.endSec) {
      activeSegment = seg;
      const span = Math.max(0.1, win.endSec - win.startSec);
      wordProgress = Math.max(0, Math.min(1, (currentTimeSec - win.startSec) / span));
      upcomingSegment = segments[i + 1] ?? null;
      break;
    }
    if (win.startSec > currentTimeSec) {
      upcomingSegment = seg;
      break;
    }
  }

  return { activeSegment, upcomingSegment, wordProgress };
}

export function mergeTranslatedSegments<T extends TimelineSegmentLike>(
  existing: T[],
  incoming: T[],
  toleranceSec = 0.85
): T[] {
  const result = [...existing];
  for (const item of incoming) {
    const normStart = Math.max(0, Number(item.startSec) || 0);
    const normEnd = Math.max(normStart + 0.2, Number(item.endSec) || normStart + 1.5);
    const cleanOrig = String(item.originalText || "").trim();
    const cleanTrans = String(item.translatedText || "").trim();
    if (!cleanOrig && !cleanTrans) continue;

    const dupIndex = result.findIndex((seg) => {
      const sameWindow = Math.abs(seg.startSec - normStart) <= toleranceSec;
      const sameText =
        cleanTrans &&
        seg.translatedText &&
        seg.translatedText.trim().toLowerCase() === cleanTrans.toLowerCase() &&
        Math.abs(seg.startSec - normStart) <= 3;
      return sameWindow || sameText;
    });

    const normalized: T = {
      ...item,
      startSec: normStart,
      endSec: normEnd,
      originalText: cleanOrig,
      translatedText: cleanTrans,
    };

    if (dupIndex >= 0) {
      const prev = result[dupIndex];
      result[dupIndex] = {
        ...prev,
        ...normalized,
        id: prev.id,
        endSec: Math.max(prev.endSec, normalized.endSec),
        originalText: normalized.originalText || prev.originalText,
        translatedText: normalized.translatedText || prev.translatedText,
      };
    } else {
      result.push(normalized);
    }
  }

  return result.sort((a, b) => a.startSec - b.startSec);
}

function parseClockToSec(raw: string): number {
  const cleaned = raw.trim().replace(",", ".");
  const parts = cleaned.split(":");
  if (parts.length === 3) {
    return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
  }
  if (parts.length === 2) {
    return Number(parts[0]) * 60 + Number(parts[1]);
  }
  return Number(cleaned) || 0;
}

function stripAssOverrideTags(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, "")
    .replace(/\\N/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\h/g, " ");
}

function normalizeSubtitleTextVerbatim(text: string): string {
  // Preserve author's exact wording & line breaks; convert HTML <br> tags to newlines
  return String(text || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:i|b|u|font|c|v|lang)[^>]*>/gi, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .trim();
}

export function parseSubtitleFileToSegments(
  rawContent: string,
  fileName = ""
): TimelineSegmentLike[] {
  const text = String(rawContent || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lowerName = fileName.toLowerCase();
  const isAss =
    lowerName.endsWith(".ass") ||
    lowerName.endsWith(".ssa") ||
    /^\[Script Info\]/im.test(text) ||
    /^Dialogue:\s*\d+,/im.test(text);

  if (isAss) {
    const lines = text.split("\n");
    const segments: TimelineSegmentLike[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!/^Dialogue:/i.test(line)) continue;
      const body = line.replace(/^Dialogue:\s*/i, "");
      const cols = body.split(",");
      if (cols.length < 10) continue;
      const startSec = parseClockToSec(cols[1]);
      const endSec = parseClockToSec(cols[2]);
      const rawText = cols.slice(9).join(",");
      const cleaned = normalizeSubtitleTextVerbatim(stripAssOverrideTags(rawText));
      if (!cleaned) continue;
      segments.push({
        id: `imp-ass-${i}-${Math.round(startSec * 1000)}`,
        startSec: Math.max(0, startSec),
        endSec: Math.max(startSec + 0.1, endSec),
        originalText: "",
        translatedText: cleaned,
        isImported: true,
      });
    }
    return segments.sort((a, b) => a.startSec - b.startSec);
  }

  // SRT / WebVTT parser
  const normalized = text.replace(/^WEBVTT[^\n]*\n(?:[^\n]+\n)*/i, (match) =>
    match.includes("-->") ? match : ""
  );
  const blocks = normalized.split(/\n{2,}/);
  const segments: TimelineSegmentLike[] = [];

  for (let b = 0; b < blocks.length; b += 1) {
    const lines = blocks[b]
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (!lines.length) continue;

    const timingIdx = lines.findIndex((l) => l.includes("-->"));
    if (timingIdx < 0) continue;

    const timingLine = lines[timingIdx];
    const [rawStart, rawEndPart] = timingLine.split("-->");
    const rawEnd = (rawEndPart || "").trim().split(/\s+/)[0] || "";
    const startSec = parseClockToSec(rawStart);
    const endSec = parseClockToSec(rawEnd);
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec)) continue;

    const cueLines = lines.slice(timingIdx + 1).join("\n");
    const verbatim = normalizeSubtitleTextVerbatim(cueLines);
    if (!verbatim) continue;

    segments.push({
      id: `imp-sub-${b}-${Math.round(startSec * 1000)}`,
      startSec: Math.max(0, startSec),
      endSec: Math.max(startSec + 0.1, endSec),
      originalText: "",
      translatedText: verbatim,
      isImported: true,
    });
  }

  return segments.sort((a, b) => a.startSec - b.startSec);
}

export function formatSegmentsToSrt(
  segments: TimelineSegmentLike[],
  syncOffsetSec = 0,
  durationSec?: number
): string {
  const fmt = (sec: number): string => {
    const safe = Math.max(0, sec);
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = Math.floor(safe % 60);
    const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };

  return segments
    .map((seg, idx) => {
      const win = getShiftedCueWindow(seg, syncOffsetSec, durationSec);
      const body = seg.translatedText.trim() || seg.originalText.trim();
      return `${idx + 1}\n${fmt(win.startSec)} --> ${fmt(win.endSec)}\n${body}\n`;
    })
    .join("\n");
}

export function formatSegmentsToVtt(
  segments: TimelineSegmentLike[],
  syncOffsetSec = 0,
  durationSec?: number
): string {
  const fmt = (sec: number): string => {
    const safe = Math.max(0, sec);
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = Math.floor(safe % 60);
    const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
  };

  const cues = segments
    .map((seg, idx) => {
      const win = getShiftedCueWindow(seg, syncOffsetSec, durationSec);
      const body = seg.translatedText.trim() || seg.originalText.trim();
      return `${idx + 1}\n${fmt(win.startSec)} --> ${fmt(win.endSec)}\n${body}\n`;
    })
    .join("\n");
  return `WEBVTT\n\n${cues}`;
}

export function findNextIssueTimeSec(
  diagnostics: TimelineDiagnostics,
  segments: TimelineSegmentLike[],
  currentTimeSec: number,
  syncOffsetSec = 0,
  durationSec?: number
): number | null {
  const times: number[] = [];
  for (const gap of diagnostics.gaps) {
    times.push(gap.startSec);
  }
  const reviewSet = new Set(diagnostics.reviewSegmentIds);
  for (const seg of segments) {
    if (reviewSet.has(seg.id)) {
      times.push(getShiftedCueWindow(seg, syncOffsetSec, durationSec).startSec);
    }
  }
  if (!times.length) return null;
  times.sort((a, b) => a - b);
  const next = times.find((t) => t > currentTimeSec + 0.35);
  return next !== undefined ? next : times[0];
}

export function analyzeTimelineGapsAndReviewSegments(
  segments: TimelineSegmentLike[],
  durationSec: number,
  targetLanguage: string,
  syncOffsetSec = 0,
  minGapSec = 3.2
): TimelineDiagnostics {
  const sorted = [...segments].sort((a, b) => a.startSec - b.startSec);
  const gaps: TimelineGapRegion[] = [];
  const reviewSegmentIds: string[] = [];
  const reviewReasonsById: Record<string, string> = {};
  let totalGapSec = 0;
  let missingCount = 0;

  const expectArabic = usesArabicScriptTarget(targetLanguage);

  if (durationSec > 0 && sorted.length > 0) {
    const firstWin = getShiftedCueWindow(sorted[0], syncOffsetSec, durationSec);
    if (firstWin.startSec >= minGapSec) {
      gaps.push({
        id: "gap-start",
        startSec: 0,
        endSec: firstWin.startSec,
        durationSec: firstWin.startSec,
      });
      totalGapSec += firstWin.startSec;
    }

    for (let i = 0; i < sorted.length - 1; i += 1) {
      const curr = getShiftedCueWindow(sorted[i], syncOffsetSec, durationSec);
      const next = getShiftedCueWindow(sorted[i + 1], syncOffsetSec, durationSec);
      const gap = next.startSec - curr.endSec;
      if (gap >= minGapSec) {
        gaps.push({
          id: `gap-${i}`,
          startSec: curr.endSec,
          endSec: next.startSec,
          durationSec: gap,
        });
        totalGapSec += gap;
      }
    }

    const lastWin = getShiftedCueWindow(sorted[sorted.length - 1], syncOffsetSec, durationSec);
    const tailGap = durationSec - lastWin.endSec;
    if (tailGap >= minGapSec) {
      gaps.push({
        id: "gap-end",
        startSec: lastWin.endSec,
        endSec: durationSec,
        durationSec: tailGap,
      });
      totalGapSec += tailGap;
    }
  }

  for (let i = 0; i < sorted.length; i += 1) {
    const seg = sorted[i];
    if (seg.isImported) continue; // Imported subtitles are verbatim and never flagged as wrong language
    const trans = seg.translatedText.trim();
    const orig = seg.originalText.trim();

    if (!trans) {
      reviewSegmentIds.push(seg.id);
      reviewReasonsById[seg.id] = "missing_translation";
      missingCount += 1;
      continue;
    }

    if (expectArabic && !containsArabicScript(trans) && /[A-Za-z]{4,}/.test(trans)) {
      reviewSegmentIds.push(seg.id);
      reviewReasonsById[seg.id] = "wrong_language";
      continue;
    }

    if (orig && trans.length < Math.max(2, Math.floor(orig.length * 0.2)) && orig.length > 25) {
      reviewSegmentIds.push(seg.id);
      reviewReasonsById[seg.id] = "short_fragment";
    }
  }

  return {
    gaps,
    reviewSegmentIds,
    reviewReasonsById,
    totalGapSec,
    missingCount,
  };
}

export function buildCoalescedAudioRepairWindows(
  gaps: TimelineGapRegion[],
  reviewSegments: TimelineSegmentLike[],
  durationSec: number,
  maxMergeDistanceSec = 2.0
): RepairWindow[] {
  const raw: RepairWindow[] = [];
  for (const gap of gaps) {
    if (gap.durationSec < 1.2) continue;
    raw.push({
      startSec: Math.max(0, gap.startSec - 0.35),
      endSec: Math.min(durationSec || gap.endSec + 0.35, gap.endSec + 0.35),
      kind: "gap",
      targetSegmentIds: [],
    });
  }

  for (const seg of reviewSegments) {
    raw.push({
      startSec: Math.max(0, seg.startSec - 0.35),
      endSec: Math.min(durationSec || seg.endSec + 0.35, seg.endSec + 0.35),
      kind: "review",
      targetSegmentIds: [seg.id],
    });
  }

  raw.sort((a, b) => a.startSec - b.startSec);
  const merged: RepairWindow[] = [];
  for (const win of raw) {
    const prev = merged[merged.length - 1];
    if (prev && win.startSec <= prev.endSec + maxMergeDistanceSec && prev.endSec - prev.startSec < 32) {
      prev.endSec = Math.max(prev.endSec, win.endSec);
      prev.kind = prev.kind === win.kind ? prev.kind : "mixed";
      prev.targetSegmentIds = Array.from(new Set([...prev.targetSegmentIds, ...win.targetSegmentIds]));
    } else {
      merged.push({ ...win, targetSegmentIds: [...win.targetSegmentIds] });
    }
  }
  return merged;
}
