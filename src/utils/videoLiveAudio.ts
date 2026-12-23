import type { LanguageId } from "../data/studioPresets";
import type { VideoTranslatedSegment } from "../services/geminiService";
import { uint8ArrayToBase64 } from "./wavUtils";

export interface TranslationLanguageOption {
  id: string;
  nativeName: string;
  arName: string;
  enName: string;
  promptLabel: string;
  dir: "rtl" | "ltr";
  studioLangId?: LanguageId;
}

export const COMPREHENSIVE_TRANSLATION_LANGUAGES: TranslationLanguageOption[] = [
  {
    id: "ar",
    nativeName: "العربية",
    arName: "العربية",
    enName: "Arabic",
    promptLabel: "Arabic",
    dir: "rtl",
    studioLangId: "arabic",
  },
  {
    id: "en",
    nativeName: "English",
    arName: "الإنجليزية",
    enName: "English",
    promptLabel: "English",
    dir: "ltr",
    studioLangId: "english",
  },
  {
    id: "fr",
    nativeName: "Français",
    arName: "الفرنسية",
    enName: "French",
    promptLabel: "French",
    dir: "ltr",
    studioLangId: "french",
  },
  {
    id: "es",
    nativeName: "Español",
    arName: "الإسبانية",
    enName: "Spanish",
    promptLabel: "Spanish",
    dir: "ltr",
    studioLangId: "spanish",
  },
  {
    id: "tr",
    nativeName: "Türkçe",
    arName: "التركية",
    enName: "Turkish",
    promptLabel: "Turkish",
    dir: "ltr",
    studioLangId: "turkish",
  },
  {
    id: "de",
    nativeName: "Deutsch",
    arName: "الألمانية",
    enName: "German",
    promptLabel: "German",
    dir: "ltr",
    studioLangId: "german",
  },
  {
    id: "it",
    nativeName: "Italiano",
    arName: "الإيطالية",
    enName: "Italian",
    promptLabel: "Italian",
    dir: "ltr",
    studioLangId: "italian",
  },
  {
    id: "pt",
    nativeName: "Português",
    arName: "البرتغالية",
    enName: "Portuguese",
    promptLabel: "Portuguese",
    dir: "ltr",
    studioLangId: "portuguese",
  },
  {
    id: "ru",
    nativeName: "Русский",
    arName: "الروسية",
    enName: "Russian",
    promptLabel: "Russian",
    dir: "ltr",
    studioLangId: "russian",
  },
  {
    id: "zh",
    nativeName: "中文",
    arName: "الصينية",
    enName: "Chinese (Mandarin)",
    promptLabel: "Chinese (Simplified Mandarin)",
    dir: "ltr",
  },
  {
    id: "ja",
    nativeName: "日本語",
    arName: "اليابانية",
    enName: "Japanese",
    promptLabel: "Japanese",
    dir: "ltr",
    studioLangId: "japanese",
  },
  {
    id: "ko",
    nativeName: "한국어",
    arName: "الكورية",
    enName: "Korean",
    promptLabel: "Korean",
    dir: "ltr",
    studioLangId: "korean",
  },
  {
    id: "hi",
    nativeName: "हिन्दी",
    arName: "الهندية",
    enName: "Hindi",
    promptLabel: "Hindi",
    dir: "ltr",
  },
  {
    id: "ur",
    nativeName: "اردو",
    arName: "الأردية",
    enName: "Urdu",
    promptLabel: "Urdu",
    dir: "rtl",
    studioLangId: "urdu",
  },
  {
    id: "fa",
    nativeName: "فارسی",
    arName: "الفارسية",
    enName: "Persian (Farsi)",
    promptLabel: "Persian (Farsi)",
    dir: "rtl",
  },
  {
    id: "ku",
    nativeName: "کوردی / Kurdî",
    arName: "الكردية (السورانية)",
    enName: "Kurdish (Sorani)",
    promptLabel: "Kurdish (Sorani)",
    dir: "rtl",
  },
  {
    id: "ps",
    nativeName: "پښتو",
    arName: "البشتوية",
    enName: "Pashto",
    promptLabel: "Pashto",
    dir: "rtl",
  },
  {
    id: "he",
    nativeName: "עברית",
    arName: "العبرية",
    enName: "Hebrew",
    promptLabel: "Hebrew",
    dir: "rtl",
  },
  {
    id: "id",
    nativeName: "Bahasa Indonesia",
    arName: "الإندونيسية",
    enName: "Indonesian",
    promptLabel: "Indonesian",
    dir: "ltr",
  },
  {
    id: "ms",
    nativeName: "Bahasa Melayu",
    arName: "الملايوية",
    enName: "Malay",
    promptLabel: "Malay",
    dir: "ltr",
  },
  {
    id: "bn",
    nativeName: "বাংলা",
    arName: "البنغالية",
    enName: "Bengali",
    promptLabel: "Bengali",
    dir: "ltr",
  },
  {
    id: "nl",
    nativeName: "Nederlands",
    arName: "الهولندية",
    enName: "Dutch",
    promptLabel: "Dutch",
    dir: "ltr",
  },
  {
    id: "pl",
    nativeName: "Polski",
    arName: "البولندية",
    enName: "Polish",
    promptLabel: "Polish",
    dir: "ltr",
  },
  {
    id: "sv",
    nativeName: "Svenska",
    arName: "السويدية",
    enName: "Swedish",
    promptLabel: "Swedish",
    dir: "ltr",
  },
  {
    id: "el",
    nativeName: "Ελληνικά",
    arName: "اليونانية",
    enName: "Greek",
    promptLabel: "Greek",
    dir: "ltr",
  },
  {
    id: "uk",
    nativeName: "Українська",
    arName: "الأوكرانية",
    enName: "Ukrainian",
    promptLabel: "Ukrainian",
    dir: "ltr",
  },
  {
    id: "sw",
    nativeName: "Kiswahili",
    arName: "السواحلية",
    enName: "Swahili",
    promptLabel: "Swahili",
    dir: "ltr",
  },
];

const RTL_LANGUAGE_KEYWORDS = [
  "arabic",
  "arab",
  "urdu",
  "persian",
  "farsi",
  "hebrew",
  "kurdish",
  "sorani",
  "pashto",
  "sindhi",
  "uyghur",
  "yiddish",
  "syriac",
  "aramaic",
  "divehi",
  "عرب",
  "عربية",
  "أردو",
  "اردو",
  "فارس",
  "عبر",
  "كرد",
  "پشتو",
  "سند",
  "سريان",
];

const RTL_CHAR_REGEX = /[\u0590-\u07FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const STRONG_LTR_CHAR_REGEX = /[A-Za-z\u00C0-\u024F\u0370-\u052F\u1100-\u11FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;
const ARABIC_SCRIPT_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const ARABIC_SCRIPT_GLOBAL_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+)*/g;

export function containsArabicScript(text?: string): boolean {
  if (!text) return false;
  return ARABIC_SCRIPT_CHAR_REGEX.test(text);
}

export function isArabicTargetLanguage(languageInput?: string, langId?: string): boolean {
  if (langId === "ar" || langId === "arabic") return true;
  const trimmed = (languageInput || "").trim().toLowerCase();
  if (!trimmed) return false;
  return (
    trimmed === "arabic" ||
    trimmed === "arab" ||
    trimmed.includes("arabic") ||
    trimmed === "عربي" ||
    trimmed === "العربية" ||
    trimmed.includes("العربية") ||
    trimmed.includes("عربي")
  );
}

export function usesArabicScriptTarget(languageInput?: string, langId?: string): boolean {
  if (isArabicTargetLanguage(languageInput, langId)) return true;
  if (langId && ["ur", "fa", "ku", "ps"].includes(langId)) return true;
  const trimmed = (languageInput || "").trim().toLowerCase();
  if (!trimmed) return false;
  if (ARABIC_SCRIPT_CHAR_REGEX.test(trimmed)) return true;
  return [
    "urdu",
    "persian",
    "farsi",
    "kurdish",
    "sorani",
    "pashto",
    "sindhi",
    "uyghur",
    "divehi",
  ].some((kw) => trimmed.includes(kw));
}

export function sanitizeCaptionForTargetLanguage(
  text: string,
  allowArabicScript: boolean
): string {
  const clean = (text || "").trim();
  if (!clean || allowArabicScript) return clean;
  if (!ARABIC_SCRIPT_CHAR_REGEX.test(clean)) return clean;

  const withoutParens = clean.replace(/\s*\([^)]*[\u0600-\u06FF][^)]*\)/g, "");
  const withoutArabic = withoutParens
    .replace(ARABIC_SCRIPT_GLOBAL_REGEX, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return withoutArabic;
}

export function isRtlLanguageName(languageInput?: string): boolean {
  if (!languageInput) return false;
  const trimmed = languageInput.trim();
  if (!trimmed) return false;
  if (RTL_CHAR_REGEX.test(trimmed)) return true;

  const normalized = trimmed.toLowerCase();
  const preset = COMPREHENSIVE_TRANSLATION_LANGUAGES.find(
    (lang) =>
      lang.id === normalized ||
      lang.promptLabel.toLowerCase() === normalized ||
      lang.enName.toLowerCase() === normalized ||
      lang.arName.toLowerCase() === normalized
  );
  if (preset) return preset.dir === "rtl";

  return RTL_LANGUAGE_KEYWORDS.some((kw) => normalized.includes(kw));
}

export function detectTextDirection(text: string, fallbackLanguage?: string): "rtl" | "ltr" {
  if (text) {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (RTL_CHAR_REGEX.test(ch)) return "rtl";
      if (STRONG_LTR_CHAR_REGEX.test(ch)) return "ltr";
    }
  }
  if (fallbackLanguage && isRtlLanguageName(fallbackLanguage)) {
    return "rtl";
  }
  return "ltr";
}

export function formatVideoClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function computePeakAmplitude(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 4) {
    const abs = Math.abs(samples[i] ?? 0);
    if (abs > peak) peak = abs;
  }
  return peak;
}

export function computeRmsAmplitude(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  let count = 0;
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i] ?? 0;
    sumSq += s * s;
    count += 1;
  }
  return count > 0 ? Math.sqrt(sumSq / count) : 0;
}

export function downsampleFloatBufferTo16kWavBase64(
  samples: Float32Array,
  inputSampleRate: number
): string {
  const targetRate = 16000;
  const safeInputRate =
    Number.isFinite(inputSampleRate) && inputSampleRate >= 8000 ? inputSampleRate : 48000;

  // 1. Remove DC offset and sub-85Hz rumble/thuds with a lightweight 1st-order high-pass filter
  const filtered = new Float32Array(samples.length);
  const rc = 1 / (2 * Math.PI * 85);
  const dt = 1 / safeInputRate;
  const alpha = rc / (rc + dt);
  let prevIn = 0;
  let prevOut = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i] ?? 0;
    const y = alpha * (prevOut + x - prevIn);
    prevIn = x;
    prevOut = y;
    filtered[i] = y;
  }

  // 2. Anti-aliased windowed downsampling to 16kHz so speech sibilants and consonants stay crisp
  const ratio = safeInputRate / targetRate;
  const targetLength = Math.max(1, Math.floor(filtered.length / ratio));
  const resampled = new Float32Array(targetLength);

  if (Math.abs(ratio - 1) < 0.01) {
    resampled.set(filtered.subarray(0, targetLength));
  } else if (ratio > 1.05) {
    for (let i = 0; i < targetLength; i++) {
      const start = i * ratio;
      const end = Math.min(filtered.length, (i + 1) * ratio);
      const firstIdx = Math.floor(start);
      const lastIdx = Math.min(filtered.length - 1, Math.ceil(end) - 1);
      let weightedSum = 0;
      let totalWeight = 0;
      for (let idx = firstIdx; idx <= lastIdx; idx++) {
        const segStart = Math.max(start, idx);
        const segEnd = Math.min(end, idx + 1);
        const weight = Math.max(0, segEnd - segStart);
        if (weight > 0) {
          weightedSum += filtered[idx] * weight;
          totalWeight += weight;
        }
      }
      resampled[i] = totalWeight > 0 ? weightedSum / totalWeight : filtered[firstIdx] ?? 0;
    }
  } else {
    for (let i = 0; i < targetLength; i++) {
      const srcPos = i * ratio;
      const idx0 = Math.floor(srcPos);
      const idx1 = Math.min(filtered.length - 1, idx0 + 1);
      const frac = srcPos - idx0;
      resampled[i] = filtered[idx0] + (filtered[idx1] - filtered[idx0]) * frac;
    }
  }

  // 3. Soft speech-level peak normalization so quiet dialogue is clearly audible to ASR
  let peak = 0;
  for (let i = 0; i < resampled.length; i++) {
    const a = Math.abs(resampled[i]);
    if (a > peak) peak = a;
  }
  const gain = peak >= 0.004 ? Math.min(8, 0.88 / peak) : 1;

  const totalPcmLength = resampled.length * 2;
  const output = new Uint8Array(44 + totalPcmLength);
  const view = new DataView(output.buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      output[offset + i] = str.charCodeAt(i);
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + totalPcmLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, totalPcmLength, true);

  let offset = 44;
  for (let i = 0; i < resampled.length; i++) {
    const scaled = resampled[i] * gain;
    const clamped = Math.max(-1, Math.min(1, scaled));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(offset, Math.round(int16), true);
    offset += 2;
  }

  return uint8ArrayToBase64(output);
}

const WAV_WORKER_CODE = `
function encode16kWavBase64(samples, inputSampleRate) {
  var targetRate = 16000;
  var safeInputRate = Number.isFinite(inputSampleRate) && inputSampleRate >= 8000 ? inputSampleRate : 48000;
  var filtered = new Float32Array(samples.length);
  var rc = 1 / (2 * Math.PI * 85);
  var dt = 1 / safeInputRate;
  var alpha = rc / (rc + dt);
  var prevIn = 0;
  var prevOut = 0;
  for (var i = 0; i < samples.length; i++) {
    var x = samples[i] || 0;
    var y = alpha * (prevOut + x - prevIn);
    prevIn = x;
    prevOut = y;
    filtered[i] = y;
  }

  var ratio = safeInputRate / targetRate;
  var targetLength = Math.max(1, Math.floor(filtered.length / ratio));
  var resampled = new Float32Array(targetLength);

  if (Math.abs(ratio - 1) < 0.01) {
    resampled.set(filtered.subarray(0, targetLength));
  } else if (ratio > 1.05) {
    for (var j = 0; j < targetLength; j++) {
      var start = j * ratio;
      var end = Math.min(filtered.length, (j + 1) * ratio);
      var firstIdx = Math.floor(start);
      var lastIdx = Math.min(filtered.length - 1, Math.ceil(end) - 1);
      var weightedSum = 0;
      var totalWeight = 0;
      for (var idx = firstIdx; idx <= lastIdx; idx++) {
        var segStart = Math.max(start, idx);
        var segEnd = Math.min(end, idx + 1);
        var weight = Math.max(0, segEnd - segStart);
        if (weight > 0) {
          weightedSum += filtered[idx] * weight;
          totalWeight += weight;
        }
      }
      resampled[j] = totalWeight > 0 ? weightedSum / totalWeight : (filtered[firstIdx] || 0);
    }
  } else {
    for (var k = 0; k < targetLength; k++) {
      var srcPos = k * ratio;
      var idx0 = Math.floor(srcPos);
      var idx1 = Math.min(filtered.length - 1, idx0 + 1);
      var frac = srcPos - idx0;
      resampled[k] = filtered[idx0] + (filtered[idx1] - filtered[idx0]) * frac;
    }
  }

  var peak = 0;
  for (var p = 0; p < resampled.length; p++) {
    var a = Math.abs(resampled[p]);
    if (a > peak) peak = a;
  }
  var gain = peak >= 0.004 ? Math.min(8, 0.88 / peak) : 1;

  var totalPcmLength = resampled.length * 2;
  var output = new Uint8Array(44 + totalPcmLength);
  var view = new DataView(output.buffer);
  var writeAscii = function(offset, str) {
    for (var c = 0; c < str.length; c++) output[offset + c] = str.charCodeAt(c);
  };
  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + totalPcmLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, totalPcmLength, true);

  var offset = 44;
  for (var m = 0; m < resampled.length; m++) {
    var scaled = resampled[m] * gain;
    var clamped = Math.max(-1, Math.min(1, scaled));
    var int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(offset, Math.round(int16), true);
    offset += 2;
  }

  var sliceSize = 0x4000;
  var parts = [];
  for (var b = 0; b < output.length; b += sliceSize) {
    var sub = output.subarray(b, Math.min(b + sliceSize, output.length));
    parts.push(String.fromCharCode.apply(null, sub));
  }
  return btoa(parts.join(""));
}

self.onmessage = function(e) {
  var d = e.data;
  try {
    var samples = new Float32Array(d.buffer);
    var base64 = encode16kWavBase64(samples, d.sampleRate);
    self.postMessage({ id: d.id, base64: base64 });
  } catch (err) {
    self.postMessage({ id: d.id, error: String(err) });
  }
};
`;

let sharedWavWorker: Worker | null = null;
let wavWorkerUnavailable = false;
let wavWorkerReqSeq = 1;
const wavWorkerPending = new Map<
  number,
  { resolve: (b64: string) => void; reject: (err: unknown) => void }
>();

function getSharedWavWorker(): Worker | null {
  if (wavWorkerUnavailable || typeof Worker === "undefined") return null;
  if (sharedWavWorker) return sharedWavWorker;
  let blobUrl = "";
  try {
    const blob = new Blob([WAV_WORKER_CODE], { type: "application/javascript" });
    blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);
    URL.revokeObjectURL(blobUrl);
    worker.onmessage = (event: MessageEvent<{ id: number; base64?: string; error?: string }>) => {
      const pending = wavWorkerPending.get(event.data.id);
      if (!pending) return;
      wavWorkerPending.delete(event.data.id);
      if (event.data.base64 !== undefined) {
        pending.resolve(event.data.base64);
      } else {
        pending.reject(new Error(event.data.error || "WAV_WORKER_FAILED"));
      }
    };
    worker.onerror = () => {
      wavWorkerUnavailable = true;
      sharedWavWorker = null;
      for (const [, p] of wavWorkerPending) {
        p.reject(new Error("WAV_WORKER_ERROR"));
      }
      wavWorkerPending.clear();
    };
    sharedWavWorker = worker;
    return worker;
  } catch {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    wavWorkerUnavailable = true;
    return null;
  }
}

export async function downsampleFloatBufferTo16kWavBase64Async(
  samples: Float32Array,
  inputSampleRate: number
): Promise<string> {
  const worker = getSharedWavWorker();
  if (!worker) {
    return downsampleFloatBufferTo16kWavBase64(samples, inputSampleRate);
  }
  const id = wavWorkerReqSeq++;
  const copy = new Float32Array(samples);
  try {
    return await new Promise<string>((resolve, reject) => {
      wavWorkerPending.set(id, { resolve, reject });
      worker.postMessage({ id, buffer: copy.buffer, sampleRate: inputSampleRate }, [
        copy.buffer,
      ]);
    });
  } catch {
    return downsampleFloatBufferTo16kWavBase64(samples, inputSampleRate);
  }
}

export function isExternalStreamingPlatformUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return (
      host.includes("youtube.com") ||
      host.includes("youtu.be") ||
      host.includes("vimeo.com") ||
      host.includes("dailymotion.com") ||
      host.includes("tiktok.com") ||
      host.includes("instagram.com") ||
      host.includes("facebook.com") ||
      host.includes("fb.watch") ||
      host.includes("twitch.tv") ||
      host.includes("x.com") ||
      host.includes("twitter.com")
    );
  } catch {
    return false;
  }
}

export async function probeRemoteVideoCors(
  rawUrl: string,
  signal?: AbortSignal
): Promise<
  | { ok: true }
  | { ok: false; reason: "invalid_url" | "youtube_host" | "cors_blocked" }
> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
    if (!/^https?:$/i.test(parsed.protocol)) {
      return { ok: false, reason: "invalid_url" };
    }
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  if (isExternalStreamingPlatformUrl(trimmed)) {
    return { ok: false, reason: "youtube_host" };
  }

  try {
    const response = await fetch(trimmed, {
      method: "GET",
      mode: "cors",
      headers: { Range: "bytes=0-2047" },
      signal,
    });
    if (!response.ok) {
      return { ok: false, reason: "cors_blocked" };
    }
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) {
      return { ok: false, reason: "youtube_host" };
    }
    return { ok: true };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    return { ok: false, reason: "cors_blocked" };
  }
}

export async function fetchRemoteVideoAsFile(
  rawUrl: string,
  signal?: AbortSignal
): Promise<File> {
  const probe = await probeRemoteVideoCors(rawUrl, signal);
  if (!probe.ok) {
    throw new Error(
      probe.reason === "youtube_host"
        ? "EXTERNAL_HOST_UNSUPPORTED"
        : probe.reason === "invalid_url"
        ? "INVALID_URL"
        : "CORS_BLOCKED"
    );
  }

  try {
    const response = await fetch(rawUrl.trim(), { mode: "cors", signal });
    if (!response.ok) {
      throw new Error("CORS_BLOCKED");
    }
    const blob = await response.blob();
    const mime =
      blob.type && (blob.type.startsWith("video/") || blob.type.startsWith("audio/"))
        ? blob.type
        : "video/mp4";
    const pathParts = new URL(rawUrl.trim()).pathname.split("/");
    const lastName = pathParts[pathParts.length - 1] || "remote-video.mp4";
    return new File([blob], lastName, { type: mime });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new Error("CORS_BLOCKED");
  }
}

interface AttachedVideoAudioPipeline {
  ctx: AudioContext;
  source: AudioNode | null;
  workletNode: AudioWorkletNode | null;
  legacyProcessor: ScriptProcessorNode | null;
  gainSink: GainNode;
  onSamples: ((samples: Float32Array, sampleRate: number) => void) | null;
  onError: ((err: unknown) => void) | null;
  initStarted: boolean;
  destroyed: boolean;
  routedToDestination: boolean;
  captureTracks: MediaStreamTrack[];
}

const LIVE_PCM_WORKLET_CODE = `
class LivePcmTapProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(4096);
    this._offset = 0;
    this._active = true;
    this.port.onmessage = (event) => {
      if (event.data && typeof event.data.active === "boolean") {
        this._active = event.data.active;
        if (!this._active) {
          this._offset = 0;
        }
      }
    };
  }

  process(inputs) {
    if (!this._active) return true;
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const ch0 = input[0];
    if (!ch0 || ch0.length === 0) return true;

    let i = 0;
    while (i < ch0.length) {
      const space = 4096 - this._offset;
      const copyLen = Math.min(space, ch0.length - i);
      this._buf.set(ch0.subarray(i, i + copyLen), this._offset);
      this._offset += copyLen;
      i += copyLen;

      if (this._offset >= 4096) {
        const out = this._buf;
        this.port.postMessage(out, [out.buffer]);
        this._buf = new Float32Array(4096);
        this._offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("live-pcm-tap", LivePcmTapProcessor);
`;

const videoPipelineMap = new WeakMap<HTMLVideoElement, AttachedVideoAudioPipeline>();

function tryAcquireCaptureAudioSource(
  ctx: AudioContext,
  videoEl: HTMLVideoElement
): { source: MediaStreamAudioSourceNode; tracks: MediaStreamTrack[] } | null {
  try {
    // Only use captureStream when unmuted so native <video> audio plays undisturbed via hardware A/V sync
    if (videoEl.muted || videoEl.volume === 0) {
      return null;
    }
    const captureFn =
      (
        videoEl as HTMLVideoElement & {
          captureStream?: () => MediaStream;
          mozCaptureStream?: () => MediaStream;
        }
      ).captureStream ||
      (
        videoEl as HTMLVideoElement & {
          mozCaptureStream?: () => MediaStream;
        }
      ).mozCaptureStream;
    if (typeof captureFn !== "function") {
      return null;
    }
    const stream = captureFn.call(videoEl);
    // Stop unused video tracks immediately so Chromium doesn't copy decoded video frames for captureStream
    for (const vTrack of stream.getVideoTracks()) {
      try {
        vTrack.stop();
      } catch {
        // Ignore
      }
    }
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks || audioTracks.length === 0) {
      return null;
    }
    const audioOnlyStream = new MediaStream(audioTracks);
    const source = ctx.createMediaStreamSource(audioOnlyStream);
    return { source, tracks: audioTracks };
  } catch {
    return null;
  }
}

async function initAudioPipelineAsync(
  videoEl: HTMLVideoElement,
  pipeline: AttachedVideoAudioPipeline
): Promise<void> {
  const { ctx, gainSink } = pipeline;
  if (pipeline.destroyed) return;

  try {
    // Prefer non-invasive captureStream so hardware A/V sync on <video> is never disturbed;
    // fall back cleanly to createMediaElementSource when needed.
    const captured = tryAcquireCaptureAudioSource(ctx, videoEl);
    let source: AudioNode;
    if (captured) {
      source = captured.source;
      pipeline.captureTracks = captured.tracks;
      pipeline.routedToDestination = false;
    } else {
      const mediaSource = ctx.createMediaElementSource(videoEl);
      // Keep original audio flowing cleanly to speakers when Web Audio owns the element
      mediaSource.connect(ctx.destination);
      source = mediaSource;
      pipeline.routedToDestination = true;
    }
    pipeline.source = source;

  // Prefer off-main-thread AudioWorkletNode so React/UI renders never stall audio or video frames
  if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
    let blobUrl = "";
    try {
      const blob = new Blob([LIVE_PCM_WORKLET_CODE], {
        type: "application/javascript",
      });
      blobUrl = URL.createObjectURL(blob);
      await ctx.audioWorklet.addModule(blobUrl);
      if (pipeline.destroyed) return;

      const workletNode = new AudioWorkletNode(ctx, "live-pcm-tap", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
      });
      workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (pipeline.destroyed || !pipeline.onSamples) return;
        if (videoEl.paused || videoEl.ended) return;
        const samples = event.data;
        if (samples && samples.length > 0) {
          pipeline.onSamples(samples, ctx.sampleRate);
        }
      };
      workletNode.port.postMessage({ active: Boolean(pipeline.onSamples) });

      source.connect(workletNode);
      workletNode.connect(gainSink);
      gainSink.connect(ctx.destination);
      pipeline.workletNode = workletNode;
      return;
    } catch {
      // Fall back to ScriptProcessorNode below if worklets are unavailable/blocked
    } finally {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    }
  }

  if (pipeline.destroyed) return;

  const processor = ctx.createScriptProcessor(4096, 1, 1);
  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    if (pipeline.destroyed || !pipeline.onSamples) return;
    if (videoEl.paused || videoEl.ended) return;
    const ch0 = event.inputBuffer.getChannelData(0);
    const copy = new Float32Array(ch0.length);
    copy.set(ch0);
    pipeline.onSamples(copy, ctx.sampleRate);
  };

    source.connect(processor);
    processor.connect(gainSink);
    gainSink.connect(ctx.destination);
    pipeline.legacyProcessor = processor;
  } catch (err) {
    if (!pipeline.destroyed) {
      pipeline.initStarted = false;
      pipeline.onError?.(err);
    }
  }
}

export function attachVideoAudioTap(
  videoEl: HTMLVideoElement,
  onSamples: (samples: Float32Array, sampleRate: number) => void,
  onError?: (err: unknown) => void
): { detach: () => void; sampleRate: number } {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error("WEBAUDIO_UNSUPPORTED");
  }

  let pipeline = videoPipelineMap.get(videoEl);
  if (!pipeline || pipeline.destroyed) {
    let ctx: AudioContext;
    try {
      ctx = new AudioCtx({ latencyHint: "playback" });
    } catch {
      ctx = new AudioCtx();
    }
    const gainSink = ctx.createGain();
    gainSink.gain.value = 0;

    pipeline = {
      ctx,
      source: null,
      workletNode: null,
      legacyProcessor: null,
      gainSink,
      onSamples: null,
      onError: null,
      initStarted: false,
      destroyed: false,
      routedToDestination: false,
      captureTracks: [],
    };
    videoPipelineMap.set(videoEl, pipeline);
  }

  if (pipeline.ctx.state === "suspended") {
    pipeline.ctx.resume().catch(() => undefined);
  }

  const currentPipeline = pipeline;
  currentPipeline.onSamples = onSamples;
  currentPipeline.onError = onError ?? null;
  if (currentPipeline.workletNode) {
    currentPipeline.workletNode.port.postMessage({ active: true });
  }

  if (!currentPipeline.initStarted) {
    currentPipeline.initStarted = true;
    void initAudioPipelineAsync(videoEl, currentPipeline);
  }

  return {
    sampleRate: currentPipeline.ctx.sampleRate,
    detach: () => {
      if (currentPipeline.onSamples === onSamples) {
        currentPipeline.onSamples = null;
      }
      if (currentPipeline.onError === onError) {
        currentPipeline.onError = null;
      }
      if (currentPipeline.workletNode) {
        try {
          currentPipeline.workletNode.port.postMessage({ active: false });
        } catch {
          // Ignore closed port
        }
      }
    },
  };
}

export function destroyVideoAudioTap(videoEl: HTMLVideoElement | null | undefined): void {
  if (!videoEl) return;
  const pipeline = videoPipelineMap.get(videoEl);
  if (!pipeline) return;
  videoPipelineMap.delete(videoEl);

  pipeline.destroyed = true;
  pipeline.onSamples = null;

  if (pipeline.workletNode) {
    try {
      pipeline.workletNode.port.postMessage({ active: false });
      pipeline.workletNode.port.onmessage = null;
      pipeline.workletNode.disconnect();
    } catch {
      // Ignore
    }
    pipeline.workletNode = null;
  }

  if (pipeline.legacyProcessor) {
    try {
      pipeline.legacyProcessor.onaudioprocess = null;
      pipeline.legacyProcessor.disconnect();
    } catch {
      // Ignore
    }
    pipeline.legacyProcessor = null;
  }

  if (pipeline.source) {
    try {
      pipeline.source.disconnect();
    } catch {
      // Ignore
    }
    pipeline.source = null;
  }

  try {
    pipeline.gainSink.disconnect();
  } catch {
    // Ignore
  }

  // Only stop tracks if we spawned a captureStream copy (not native media)
  for (const track of pipeline.captureTracks) {
    try {
      track.stop();
    } catch {
      // Ignore
    }
  }
  pipeline.captureTracks = [];

  if (pipeline.ctx.state !== "closed") {
    pipeline.ctx.close().catch(() => undefined);
  }
}

function normalizeSegmentCompareText(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[.,!?؟،؛:"'()[\]{}…\-–—]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when two lines say (almost) the same thing: at least 85% shared words. */
function isRepeatedText(a: string, b: string, overlapping: boolean): boolean {
  if (!a || !b) return false;
  const wa = a.split(" ");
  const wb = b.split(" ");
  const shortest = Math.min(wa.length, wb.length);
  // Short replies ("no, no") are often really said twice
  if (a === b) return overlapping || shortest >= 3;
  if (shortest < 4) return false;
  const pool = [...wb];
  let shared = 0;
  for (const word of wa) {
    const at = pool.indexOf(word);
    if (at >= 0) {
      pool.splice(at, 1);
      shared += 1;
    }
  }
  return (2 * shared) / (wa.length + wb.length) >= 0.85;
}

/** Removes newly added lines that repeat a close neighbour. Edits `list` in place. */
function dropRepeatedSegments(
  list: VideoTranslatedSegment[],
  added: Set<VideoTranslatedSegment>
): void {
  for (let i = 1; i < list.length; i++) {
    const cur = list[i];
    if (!added.has(cur)) continue;
    for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
      const prev = list[j];
      if (cur.startSec - prev.endSec > 2) continue;
      const overlapping = Math.min(prev.endSec, cur.endSec) - cur.startSec > 0.25;
      if (
        isRepeatedText(
          normalizeSegmentCompareText(prev.originalText),
          normalizeSegmentCompareText(cur.originalText),
          overlapping
        )
      ) {
        prev.endSec = Math.max(prev.endSec, cur.endSec);
        list.splice(i, 1);
        i -= 1;
        break;
      }
    }
  }
}

export function mergeTranslatedSegments(
  existing: VideoTranslatedSegment[],
  incoming: Array<{
    startSec: number;
    endSec: number;
    originalText: string;
    translatedText: string;
  }>,
  windowStartSec: number,
  windowEndSec: number,
  makeId: () => string
): VideoTranslatedSegment[] {
  const winStart = Math.max(0, windowStartSec - 0.15);
  const winEnd = windowEndSec + 0.15;

  const filteredExisting =
    incoming.length > 0
      ? existing.filter((seg) => {
          const mid = (seg.startSec + seg.endSec) / 2;
          if (mid >= winStart && mid <= winEnd) {
            return false;
          }
          const overlap = Math.max(
            0,
            Math.min(seg.endSec, winEnd) - Math.max(seg.startSec, winStart)
          );
          const span = Math.max(0.25, seg.endSec - seg.startSec);
          return overlap / span < 0.45;
        })
      : [...existing];

  const additions: VideoTranslatedSegment[] = [];
  for (const item of incoming) {
    const orig = item.originalText.trim();
    const trans = item.translatedText.trim();
    if (!orig && !trans) continue;

    const itemStart = Math.max(0, item.startSec);
    const itemEnd = Math.max(itemStart + 0.45, item.endSec);
    const normOrig = normalizeSegmentCompareText(orig);
    const normTrans = normalizeSegmentCompareText(trans);

    const duplicateNearby = [...filteredExisting, ...additions].some((prev) => {
      const timeOverlap =
        Math.min(prev.endSec, itemEnd) - Math.max(prev.startSec, itemStart);
      if (Math.abs(prev.startSec - itemStart) >= 2.2 && timeOverlap <= 0.25) {
        return false;
      }
      const prevOrig = normalizeSegmentCompareText(prev.originalText);
      const prevTrans = normalizeSegmentCompareText(prev.translatedText);
      return (
        (normOrig &&
          prevOrig &&
          (prevOrig === normOrig ||
            (timeOverlap > 0.25 &&
              normOrig.length >= 6 &&
              (prevOrig.includes(normOrig) || normOrig.includes(prevOrig))))) ||
        (normTrans &&
          prevTrans &&
          (prevTrans === normTrans ||
            (timeOverlap > 0.25 &&
              normTrans.length >= 6 &&
              (prevTrans.includes(normTrans) || normTrans.includes(prevTrans)))))
      );
    });
    if (duplicateNearby) continue;

    additions.push({
      id: makeId(),
      startSec: Number(itemStart.toFixed(3)),
      endSec: Number(itemEnd.toFixed(3)),
      originalText: orig || trans,
      translatedText: trans || orig,
    });
  }

  const sorted = [...filteredExisting, ...additions].sort(
    (a, b) => a.startSec - b.startSec || a.endSec - b.endSec
  );

  dropRepeatedSegments(sorted, new Set(additions));

  // Prevent adjacent segment timestamp overlaps so timeline blocks & cues stay crisp
  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i];
    const next = sorted[i + 1];
    if (cur.endSec > next.startSec && next.startSec > cur.startSec + 0.35) {
      cur.endSec = Number(
        Math.max(cur.startSec + 0.35, next.startSec - 0.02).toFixed(3)
      );
    }
  }

  return sorted;
}

export function getShiftedCueWindow(
  seg: Pick<VideoTranslatedSegment, "startSec" | "endSec">,
  syncOffsetSec = 0,
  minSpanSec = 0.1
): { startSec: number; endSec: number } {
  const startSec = Math.max(0, seg.startSec - syncOffsetSec);
  const endSec = Math.max(startSec + minSpanSec, seg.endSec - syncOffsetSec);
  return { startSec, endSec };
}

export function findHoveredSegmentAtPlayhead(
  segments: VideoTranslatedSegment[],
  playheadSec: number,
  syncOffsetSec = 0
): VideoTranslatedSegment | null {
  if (segments.length === 0) return null;
  const adjustedSec = Math.max(0, playheadSec + syncOffsetSec);
  let matched: VideoTranslatedSegment | null = null;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (adjustedSec >= seg.startSec && adjustedSec <= seg.endSec) {
      matched = seg;
    } else if (seg.startSec > adjustedSec) {
      break;
    }
  }
  return matched;
}

export function findActiveSegmentAtTime(
  segments: VideoTranslatedSegment[],
  currentTimeSec: number
): VideoTranslatedSegment | null {
  if (segments.length === 0) return null;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (currentTimeSec >= seg.startSec - 0.15 && currentTimeSec <= seg.endSec + 0.3) {
      return seg;
    }
  }
  return null;
}

export interface SmartTrackingState {
  adjustedTimeSec: number;
  activeSegment: VideoTranslatedSegment | null;
  displaySegment: VideoTranslatedSegment | null;
  isBridgedHold: boolean;
  activeIndex: number;
  previousSegment: VideoTranslatedSegment | null;
  nextSegment: VideoTranslatedSegment | null;
  progressPct: number;
  highlightedWordCount: number;
}

export function resolveSmartTrackingState(
  segments: VideoTranslatedSegment[],
  currentTimeSec: number,
  syncOffsetSec = 0,
  exactTiming = false
): SmartTrackingState {
  const adjustedTimeSec = Math.max(0, currentTimeSec + syncOffsetSec);

  if (segments.length === 0) {
    return {
      adjustedTimeSec,
      activeSegment: null,
      displaySegment: null,
      isBridgedHold: false,
      activeIndex: -1,
      previousSegment: null,
      nextSegment: null,
      progressPct: 0,
      highlightedWordCount: 0,
    };
  }

  let activeIdx = -1;
  if (exactTiming) {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (adjustedTimeSec >= seg.startSec && adjustedTimeSec <= seg.endSec) {
        activeIdx = i;
      } else if (seg.startSec > adjustedTimeSec) {
        break;
      }
    }
  } else {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (adjustedTimeSec >= seg.startSec - 0.18 && adjustedTimeSec <= seg.endSec + 0.35) {
        activeIdx = i;
        break;
      }
      if (seg.startSec - 0.18 > adjustedTimeSec) {
        break;
      }
    }
  }

  if (activeIdx !== -1) {
    const active = segments[activeIdx];
    const span = Math.max(0.2, active.endSec - active.startSec);
    const ratio = Math.max(0, Math.min(1, (adjustedTimeSec - active.startSec) / span));
    const words = active.translatedText.trim().split(/\s+/).filter(Boolean);
    const highlightedWordCount =
      words.length > 0 ? Math.max(1, Math.min(words.length, Math.ceil(ratio * words.length))) : 0;

    return {
      adjustedTimeSec,
      activeSegment: active,
      displaySegment: active,
      isBridgedHold: false,
      activeIndex: activeIdx,
      previousSegment: activeIdx > 0 ? segments[activeIdx - 1] : null,
      nextSegment: activeIdx < segments.length - 1 ? segments[activeIdx + 1] : null,
      progressPct: Math.round(ratio * 100),
      highlightedWordCount,
    };
  }

  // Anti-flicker smart bridge (disabled for exact imported subtitle timing)
  let lastEndedIdx = -1;
  let upcomingIdx = -1;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].endSec < adjustedTimeSec) {
      lastEndedIdx = i;
    } else if (upcomingIdx === -1 && segments[i].startSec > adjustedTimeSec) {
      upcomingIdx = i;
    }
  }

  const recentEnded = lastEndedIdx !== -1 ? segments[lastEndedIdx] : null;
  const upcoming = upcomingIdx !== -1 ? segments[upcomingIdx] : null;
  const gapSinceEnded = recentEnded ? adjustedTimeSec - recentEnded.endSec : Number.POSITIVE_INFINITY;
  const shouldBridge =
    !exactTiming && Boolean(recentEnded && gapSinceEnded >= 0 && gapSinceEnded <= 1.8);

  return {
    adjustedTimeSec,
    activeSegment: null,
    displaySegment: shouldBridge ? recentEnded : null,
    isBridgedHold: shouldBridge,
    activeIndex: shouldBridge ? lastEndedIdx : -1,
    previousSegment: recentEnded,
    nextSegment: upcoming,
    progressPct: shouldBridge ? 100 : 0,
    highlightedWordCount:
      shouldBridge && recentEnded
        ? recentEnded.translatedText.trim().split(/\s+/).filter(Boolean).length
        : 0,
  };
}

function parseSubtitleTimestampToSec(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const parts = cleaned.split(":");
  if (parts.length === 3) {
    const h = Number.parseFloat(parts[0]);
    const m = Number.parseFloat(parts[1]);
    const s = Number.parseFloat(parts[2]);
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      return Math.max(0, h * 3600 + m * 60 + s);
    }
  } else if (parts.length === 2) {
    const m = Number.parseFloat(parts[0]);
    const s = Number.parseFloat(parts[1]);
    if (Number.isFinite(m) && Number.isFinite(s)) {
      return Math.max(0, m * 60 + s);
    }
  }
  return null;
}

function decodeSubtitleEntitiesAndTags(line: string): string {
  return line
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/<\/?(?:i|b|u|s|em|strong|font|c|v|ruby|rt|span|lang)\b[^>]*>/gi, "")
    .replace(/<(\d{1,2}:)?\d{2}:\d{2}(?:[.,]\d{1,3})?>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .split("\n")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
}

function parseAssSubtitleContent(
  normalized: string,
  makeId: () => string
): VideoTranslatedSegment[] {
  const lines = normalized.split("\n");
  let startIdx = 1;
  let endIdx = 2;
  let textIdx = 9;
  let totalCols = 10;
  let inEvents = false;
  const parsed: VideoTranslatedSegment[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\[events\]$/i.test(line)) {
      inEvents = true;
      continue;
    }
    if (/^\[[^\]]+\]$/.test(line)) {
      inEvents = false;
      continue;
    }
    if ((inEvents || !/^\[/i.test(line)) && /^Format:/i.test(line) && /start/i.test(line) && /text/i.test(line)) {
      const cols = line
        .slice("Format:".length)
        .split(",")
        .map((c) => c.trim().toLowerCase());
      const sI = cols.indexOf("start");
      const eI = cols.indexOf("end");
      const tI = cols.indexOf("text");
      if (sI >= 0 && eI >= 0 && tI >= 0) {
        startIdx = sI;
        endIdx = eI;
        textIdx = tI;
        totalCols = cols.length;
      }
      continue;
    }
    if (!/^Dialogue:/i.test(line)) continue;

    const payload = line.slice("Dialogue:".length).trimStart();
    const parts: string[] = [];
    let cursor = 0;
    for (let c = 0; c < Math.max(textIdx, totalCols - 1); c++) {
      const comma = payload.indexOf(",", cursor);
      if (comma === -1) break;
      parts.push(payload.slice(cursor, comma).trim());
      cursor = comma + 1;
    }
    parts.push(payload.slice(cursor));

    const startSec = parseSubtitleTimestampToSec(parts[startIdx] || "");
    const endSecRaw = parseSubtitleTimestampToSec(parts[endIdx] || "");
    const rawText = parts[textIdx] || "";
    if (startSec === null || endSecRaw === null || !rawText) continue;

    const cleanLines = rawText
      .replace(/\\h/g, " ")
      .replace(/\\N/g, "\n")
      .replace(/\\n/g, "\n")
      .split("\n")
      .map((l) => decodeSubtitleEntitiesAndTags(l))
      .filter(Boolean);

    const joinedText = cleanLines.join("\n").trim();
    if (!joinedText) continue;

    parsed.push({
      id: makeId(),
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(Math.max(startSec + 0.05, endSecRaw).toFixed(3)),
      originalText: joinedText,
      translatedText: joinedText,
    });
  }

  return parsed.sort((a, b) => a.startSec - b.startSec);
}

export function parseSubtitleFileToSegments(
  rawContent: string,
  makeId: () => string
): VideoTranslatedSegment[] {
  const normalized = rawContent
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  if (/^\s*Dialogue:/im.test(normalized)) {
    return parseAssSubtitleContent(normalized, makeId);
  }

  const lines = normalized.split("\n");
  const parsed: VideoTranslatedSegment[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (
      !trimmed ||
      /^(WEBVTT|KIND:|LANGUAGE:)/i.test(trimmed) ||
      /^(NOTE|STYLE|REGION)\b/i.test(trimmed)
    ) {
      if (/^(NOTE|STYLE|REGION)\b/i.test(trimmed)) {
        while (i < lines.length && lines[i].trim() !== "") {
          i += 1;
        }
      }
      i += 1;
      continue;
    }

    if (!trimmed.includes("-->")) {
      i += 1;
      continue;
    }

    const [rawStart, rawEndPart] = trimmed.split("-->");
    if (!rawStart || !rawEndPart) {
      i += 1;
      continue;
    }

    const rawEnd = rawEndPart.trim().split(/\s+/)[0] || "";
    const startSec = parseSubtitleTimestampToSec(rawStart);
    const endSecRaw = parseSubtitleTimestampToSec(rawEnd);
    if (startSec === null || endSecRaw === null) {
      i += 1;
      continue;
    }

    i += 1;
    const textLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (!cur) {
        i += 1;
        break;
      }
      if (cur.includes("-->")) {
        // Single-newline malformed SRT where cue number preceded next timestamp
        if (
          textLines.length > 0 &&
          /^\d+$/.test(textLines[textLines.length - 1])
        ) {
          textLines.pop();
        }
        break;
      }
      textLines.push(cur);
      i += 1;
    }

    const cleanedLines = textLines
      .map((l) => decodeSubtitleEntitiesAndTags(l))
      .filter(Boolean);

    const joinedText = cleanedLines.join("\n").trim();
    if (!joinedText) continue;

    parsed.push({
      id: makeId(),
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(Math.max(startSec + 0.05, endSecRaw).toFixed(3)),
      originalText: joinedText,
      translatedText: joinedText,
    });
  }

  return parsed.sort((a, b) => a.startSec - b.startSec);
}

export interface TimelineEmptyGap {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export type TimelineReviewReason =
  | "untranslated"
  | "wrong_script"
  | "incomplete"
  | "fragmented"
  | "overlap";

export interface TimelineSegmentReviewFlag {
  segmentId: string;
  startSec: number;
  endSec: number;
  reason: TimelineReviewReason;
  needsAudioReextract: boolean;
  needsRetranslateOnly: boolean;
}

export interface TimelineDiagnosticsResult {
  gaps: TimelineEmptyGap[];
  reviewSegments: TimelineSegmentReviewFlag[];
  reviewById: Map<string, TimelineSegmentReviewFlag>;
  gapsCount: number;
  reviewCount: number;
  totalIssuesCount: number;
}

function isRangeVerifiedSilent(
  startSec: number,
  endSec: number,
  silentRanges: Array<{ startSec: number; endSec: number }>
): boolean {
  if (!silentRanges.length) return false;
  const span = Math.max(0.1, endSec - startSec);
  let covered = 0;
  for (const s of silentRanges) {
    const overlap = Math.max(0, Math.min(endSec, s.endSec) - Math.max(startSec, s.startSec));
    covered += overlap;
  }
  return covered / span >= 0.72;
}

export function analyzeTimelineGapsAndReviewSegments(params: {
  segments: VideoTranslatedSegment[];
  totalDurationSec: number;
  isArabicTarget: boolean;
  usesArabicScript: boolean;
  detectedSourceLanguage?: string;
  targetPromptLabel?: string;
  verifiedSilentRanges?: Array<{ startSec: number; endSec: number }>;
  isImportedTrack?: boolean;
}): TimelineDiagnosticsResult {
  const {
    segments,
    totalDurationSec,
    isArabicTarget,
    usesArabicScript,
    detectedSourceLanguage = "",
    targetPromptLabel = "",
    verifiedSilentRanges = [],
    isImportedTrack = false,
  } = params;

  if (isImportedTrack) {
    return {
      gaps: [],
      reviewSegments: [],
      reviewById: new Map(),
      gapsCount: 0,
      reviewCount: 0,
      totalIssuesCount: 0,
    };
  }

  const sorted = [...segments].sort((a, b) => a.startSec - b.startSec);
  const gaps: TimelineEmptyGap[] = [];
  const reviewSegments: TimelineSegmentReviewFlag[] = [];
  const reviewById = new Map<string, TimelineSegmentReviewFlag>();

  if (totalDurationSec > 0 && sorted.length > 0) {
    const first = sorted[0];
    if (
      first.startSec >= 2.2 &&
      !isRangeVerifiedSilent(0, first.startSec, verifiedSilentRanges)
    ) {
      gaps.push({
        id: `gap-lead-0`,
        startSec: 0,
        endSec: Number(first.startSec.toFixed(3)),
        durationSec: Number(first.startSec.toFixed(3)),
      });
    }

    let coveredMaxEnd = first.endSec;
    for (let i = 0; i < sorted.length - 1; i++) {
      const next = sorted[i + 1];
      if (next.startSec - coveredMaxEnd >= 1.8) {
        const gStart = Number(coveredMaxEnd.toFixed(3));
        const gEnd = Number(next.startSec.toFixed(3));
        if (!isRangeVerifiedSilent(gStart, gEnd, verifiedSilentRanges)) {
          gaps.push({
            id: `gap-${i}-${gStart}`,
            startSec: gStart,
            endSec: gEnd,
            durationSec: Number((gEnd - gStart).toFixed(3)),
          });
        }
      }
      coveredMaxEnd = Math.max(coveredMaxEnd, next.endSec);
    }

    if (
      totalDurationSec - coveredMaxEnd >= 2.2 &&
      !isRangeVerifiedSilent(coveredMaxEnd, totalDurationSec, verifiedSilentRanges)
    ) {
      const gStart = Number(coveredMaxEnd.toFixed(3));
      const gEnd = Number(totalDurationSec.toFixed(3));
      gaps.push({
        id: `gap-tail-${gStart}`,
        startSec: gStart,
        endSec: gEnd,
        durationSec: Number((gEnd - gStart).toFixed(3)),
      });
    }
  }

  const srcLower = detectedSourceLanguage.trim().toLowerCase();
  const tgtLower = targetPromptLabel.trim().toLowerCase();
  const sourceDiffersFromTarget = Boolean(
    srcLower && tgtLower && !tgtLower.includes(srcLower) && !srcLower.includes(tgtLower)
  );

  for (let i = 0; i < sorted.length; i++) {
    const seg = sorted[i];
    const nextSeg = sorted[i + 1];
    const orig = (seg.originalText || "").trim();
    const trans = (seg.translatedText || "").trim();
    const span = Math.max(0.05, seg.endSec - seg.startSec);

    let flag: TimelineSegmentReviewFlag | null = null;

    if (!trans || trans.length < 2) {
      flag = {
        segmentId: seg.id,
        startSec: seg.startSec,
        endSec: seg.endSec,
        reason: "incomplete",
        needsAudioReextract: !orig || orig.length < 2,
        needsRetranslateOnly: Boolean(orig && orig.length >= 2),
      };
    } else if (isArabicTarget) {
      const arabicMatches =
        trans.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/g) || [];
      const latinMatches = trans.match(/[A-Za-z]/g) || [];
      if (
        (arabicMatches.length === 0 && /[A-Za-z]/.test(orig || trans)) ||
        (latinMatches.length >= 10 && latinMatches.length > arabicMatches.length * 1.25)
      ) {
        flag = {
          segmentId: seg.id,
          startSec: seg.startSec,
          endSec: seg.endSec,
          reason: "wrong_script",
          needsAudioReextract: false,
          needsRetranslateOnly: true,
        };
      }
    } else if (!usesArabicScript && ARABIC_SCRIPT_CHAR_REGEX.test(trans)) {
      flag = {
        segmentId: seg.id,
        startSec: seg.startSec,
        endSec: seg.endSec,
        reason: "wrong_script",
        needsAudioReextract: false,
        needsRetranslateOnly: true,
      };
    }

    if (
      !flag &&
      sourceDiffersFromTarget &&
      orig.length >= 10 &&
      orig.toLowerCase() === trans.toLowerCase()
    ) {
      flag = {
        segmentId: seg.id,
        startSec: seg.startSec,
        endSec: seg.endSec,
        reason: "untranslated",
        needsAudioReextract: false,
        needsRetranslateOnly: true,
      };
    }

    if (
      !flag &&
      (/(\?\?\?|\[inaudible\]|\[unclear\]|\[غير واضح\]|\[غير مفهوم\])/i.test(orig) ||
        /(\?\?\?|\[inaudible\]|\[unclear\]|\[غير واضح\]|\[غير مفهوم\])/i.test(trans) ||
        ((/(\.{3}|…)$/.test(orig) || /^(\.{3}|…)/.test(orig)) && orig.length < 24))
    ) {
      flag = {
        segmentId: seg.id,
        startSec: seg.startSec,
        endSec: seg.endSec,
        reason: "incomplete",
        needsAudioReextract: true,
        needsRetranslateOnly: false,
      };
    }

    if (
      !flag &&
      nextSeg &&
      seg.endSec > nextSeg.startSec + 0.18
    ) {
      flag = {
        segmentId: seg.id,
        startSec: seg.startSec,
        endSec: seg.endSec,
        reason: "overlap",
        needsAudioReextract: true,
        needsRetranslateOnly: false,
      };
    }

    const origWordCount = orig.split(/\s+/).filter(Boolean).length;
    if (
      !flag &&
      ((span < 0.6 && origWordCount <= 2 && orig.length <= 12) ||
        (span > 8 && orig.length / span < 2.8))
    ) {
      flag = {
        segmentId: seg.id,
        startSec: seg.startSec,
        endSec: seg.endSec,
        reason: "fragmented",
        needsAudioReextract: true,
        needsRetranslateOnly: false,
      };
    }

    if (flag) {
      reviewSegments.push(flag);
      reviewById.set(seg.id, flag);
    }
  }

  return {
    gaps,
    reviewSegments,
    reviewById,
    gapsCount: gaps.length,
    reviewCount: reviewSegments.length,
    totalIssuesCount: gaps.length + reviewSegments.length,
  };
}

export function buildCoalescedAudioRepairWindows(
  ranges: Array<{ startSec: number; endSec: number }>,
  totalDurationSec: number,
  padSec = 0.65,
  mergeGapSec = 1.6
): Array<{ startSec: number; endSec: number }> {
  if (!ranges.length) return [];
  const padded = ranges
    .map((r) => ({
      startSec: Math.max(0, r.startSec - padSec),
      endSec:
        totalDurationSec > 0
          ? Math.min(totalDurationSec, r.endSec + padSec)
          : r.endSec + padSec,
    }))
    .filter((r) => r.endSec > r.startSec + 0.2)
    .sort((a, b) => a.startSec - b.startSec);

  if (!padded.length) return [];
  const merged: Array<{ startSec: number; endSec: number }> = [padded[0]];
  for (let i = 1; i < padded.length; i++) {
    const cur = padded[i];
    const last = merged[merged.length - 1];
    if (cur.startSec <= last.endSec + mergeGapSec) {
      last.endSec = Math.max(last.endSec, cur.endSec);
    } else {
      merged.push(cur);
    }
  }
  return merged;
}
