import { GoogleGenAI } from "@google/genai";

const USER_AGENT_HEADERS = { "User-Agent": "aistudio-build" };

let _ai = null;
let _audioAi = null;

function getClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiServerError({
      message: "GEMINI_API_KEY is not configured on the server. Please configure it in Settings > Secrets.",
      status: 500,
      code: "MISSING_API_KEY",
    });
  }
  if (!_ai) {
    _ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: USER_AGENT_HEADERS },
    });
  }
  if (!_audioAi) {
    _audioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: USER_AGENT_HEADERS },
    });
  }
  return { ai: _ai, audioAi: _audioAi };
}

export class GeminiServerError extends Error {
  constructor({ message, status = 500, code = "API_ERROR", retryAfter = undefined, retryAfterSec = undefined }) {
    super(message);
    this.name = "GeminiServerError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
    this.retryAfterSec = retryAfterSec;
  }
}

export function createRequestAbortController(res) {
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on("close", onClose);
  res.on("finish", () => {
    res.off("close", onClose);
  });
  return controller;
}

export function readOptionalString(value, maxLen = 1000) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

const LANGUAGE_MAP = {
  ar: { id: "ar", label: "Arabic (العربية الفصحى)", bcp47: "ar-XA" },
  ur: { id: "ur", label: "Pakistani Urdu (اردو)", bcp47: "ur-PK" },
  en: { id: "en", label: "English", bcp47: "en-US" },
  pa: { id: "pa", label: "Punjabi (پنجابی)", bcp47: "pa-PK" },
  ps: { id: "ps", label: "Pashto (پښتو)", bcp47: "ps-AF" },
  sd: { id: "sd", label: "Sindhi (سنڌي)", bcp47: "sd-PK" },
  fa: { id: "fa", label: "Persian (فارسی)", bcp47: "fa-IR" },
  tr: { id: "tr", label: "Turkish (Türkçe)", bcp47: "tr-TR" },
  fr: { id: "fr", label: "French (Français)", bcp47: "fr-FR" },
  es: { id: "es", label: "Spanish (Español)", bcp47: "es-ES" },
  de: { id: "de", label: "German (Deutsch)", bcp47: "de-DE" },
  hi: { id: "hi", label: "Hindi (हिन्दी)", bcp47: "hi-IN" },
  zh: { id: "zh", label: "Chinese (中文)", bcp47: "cmn-CN" },
  ja: { id: "ja", label: "Japanese (日本語)", bcp47: "ja-JP" },
  ko: { id: "ko", label: "Korean (한국어)", bcp47: "ko-KR" },
  ru: { id: "ru", label: "Russian (Русский)", bcp47: "ru-RU" },
  pt: { id: "pt", label: "Portuguese (Português)", bcp47: "pt-BR" },
  it: { id: "it", label: "Italian (Italiano)", bcp47: "it-IT" },
  id: { id: "id", label: "Indonesian (Bahasa Indonesia)", bcp47: "id-ID" },
  ms: { id: "ms", label: "Malay (Bahasa Melayu)", bcp47: "ms-MY" },
  bn: { id: "bn", label: "Bengali (বাংলা)", bcp47: "bn-BD" },
  nl: { id: "nl", label: "Dutch (Nederlands)", bcp47: "nl-NL" },
  pl: { id: "pl", label: "Polish (Polski)", bcp47: "pl-PL" },
  sv: { id: "sv", label: "Swedish (Svenska)", bcp47: "sv-SE" },
  el: { id: "el", label: "Greek (Ελληνικά)", bcp47: "el-GR" },
  uk: { id: "uk", label: "Ukrainian (Українська)", bcp47: "uk-UA" },
  sw: { id: "sw", label: "Swahili (Kiswahili)", bcp47: "sw-KE" },
};

const VALID_EMOTIONS = new Set([
  "neutral",
  "warm",
  "cheerful",
  "excited",
  "calm",
  "serious",
  "sad",
  "dramatic",
  "documentary",
  "storyteller",
  "news",
  "whisper",
]);

const VALID_PACES = new Set(["very_slow", "slow", "normal", "fast", "very_fast"]);
const VALID_POLISH_GOALS = new Set(["natural", "formal", "concise", "expressive", "pauses"]);
const VALID_TRANSCRIBE_MODES = new Set(["verbatim", "clean", "subtitles", "summary"]);
const ALLOWED_VOICES = new Set([
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
  "Aoede",
  "Leda",
  "Orus",
  "Callirrhoe",
  "Autonoe",
  "Enceladus",
  "Iapetus",
  "Umbriel",
  "Algieba",
  "Despina",
  "Erinome",
  "Algenib",
  "Rasalgethi",
  "Laomedeia",
  "Achernar",
  "Alnilam",
  "Schedar",
  "Gacrux",
  "Pulcherrima",
  "Achird",
  "Zubenelgenubi",
  "Vindemiatrix",
  "Sadachbia",
  "Sadaltager",
  "Sulafat",
]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp3",
  "audio/mpeg",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/m4a",
  "audio/aac",
  "audio/flac",
  "video/mp4",
  "video/webm",
]);

const MAX_AUDIO_BASE64_CHARS = 14_000_000;

export function normalizeLanguageId(value) {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "ar";
  return LANGUAGE_MAP[key] ? key : "ar";
}

export function normalizeEmotionId(value) {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "neutral";
  return VALID_EMOTIONS.has(key) ? key : "neutral";
}

export function normalizePaceId(value) {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "normal";
  return VALID_PACES.has(key) ? key : "normal";
}

export function normalizePolishGoal(value) {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "natural";
  return VALID_POLISH_GOALS.has(key) ? key : "natural";
}

export function normalizeTranscribeMode(value) {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "subtitles";
  return VALID_TRANSCRIBE_MODES.has(key) ? key : "subtitles";
}

function sanitizeVoiceName(name) {
  const clean = typeof name === "string" ? name.trim() : "Kore";
  return ALLOWED_VOICES.has(clean) ? clean : "Kore";
}

function sanitizeTargetLanguageLabel(label) {
  const clean = typeof label === "string" ? label.replace(/[\r\n\t]+/g, " ").trim() : "";
  return (clean || "Arabic").slice(0, 80);
}

function isArabicTarget(label) {
  const s = (label || "").toLowerCase();
  return s === "ar" || s.includes("arabic") || s.includes("عرب");
}

function usesArabicScript(label) {
  if (isArabicTarget(label)) return true;
  const s = (label || "").toLowerCase();
  return (
    /[\u0600-\u06FF]/.test(s) ||
    ["urdu", "persian", "farsi", "pashto", "sindhi", "kurdish", "sorani", "uyghur", "divehi"].some(
      (kw) => s.includes(kw)
    )
  );
}

function stripStrayArabicWhenNonArabic(text, targetLabel) {
  const clean = (text || "").trim();
  if (!clean || usesArabicScript(targetLabel)) return clean;
  if (!/[\u0600-\u06FF]/.test(clean)) return clean;
  const withoutParens = clean.replace(/\s*\([^)]*[\u0600-\u06FF][^)]*\)/g, "");
  return withoutParens
    .replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanSubtitleText(text) {
  if (typeof text !== "string") return "";
  return text
    .replace(/^\s*\[(music|applause|laughter|silence|noise|موسيقى|تصفيق|ضحك|صمت)\]\s*$/gi, "")
    .replace(/^\s*\((music|applause|laughter|silence|noise|موسيقى|تصفيق|ضحك|صمت)\)\s*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isNonSpeechHallucination(text) {
  const s = (text || "").trim();
  if (!s) return true;
  return /^(?:\[|\()?(?:music|instrumental|silence|applause|cheering|laughter|noise|sound effects?|موسيقى|صمت|تصفيق|ضحك|ضوضاء)(?:\]|\))?[.!…]*$/i.test(
    s
  );
}

function parseJsonSafe(rawText, fallback) {
  if (typeof rawText !== "string") return fallback;
  const trimmed = rawText.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed);
  } catch {
    const startObj = trimmed.indexOf("{");
    const endObj = trimmed.lastIndexOf("}");
    if (startObj >= 0 && endObj > startObj) {
      try {
        return JSON.parse(trimmed.slice(startObj, endObj + 1));
      } catch {
        // Ignore
      }
    }
    const startArr = trimmed.indexOf("[");
    const endArr = trimmed.lastIndexOf("]");
    if (startArr >= 0 && endArr > startArr) {
      try {
        return JSON.parse(trimmed.slice(startArr, endArr + 1));
      } catch {
        // Ignore
      }
    }
    return fallback;
  }
}

function extractRetryAfterSec(err) {
  const msg = String(err?.message || "");
  const m = msg.match(/retry(?:\s+in|\s+after)?\s*(\d+(?:\.\d+)?)\s*s/i);
  if (m) return Math.max(1, Math.min(120, Math.ceil(Number.parseFloat(m[1]))));
  const msMatch = msg.match(/retry(?:\s+in|\s+after)?\s*(\d+(?:\.\d+)?)\s*ms/i);
  if (msMatch) return Math.max(1, Math.min(120, Math.ceil(Number.parseFloat(msMatch[1]) / 1000)));
  const hdr = err?.headers?.get?.("retry-after") || err?.response?.headers?.get?.("retry-after");
  if (hdr) {
    const parsed = Number.parseFloat(String(hdr));
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.max(1, Math.min(120, Math.ceil(parsed)));
    }
  }
  return undefined;
}

function normalizeGeminiError(err) {
  if (err instanceof GeminiServerError) return err;
  if (err?.name === "AbortError") {
    return new GeminiServerError({
      message: "Request aborted by client.",
      status: 499,
      code: "ABORTED",
    });
  }
  const msg = err instanceof Error ? err.message : String(err || "Unknown error");
  const rawStatus = Number(err?.status || err?.statusCode || err?.code);

  if (rawStatus === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg)) {
    const retryAfterSec = extractRetryAfterSec(err);
    return new GeminiServerError({
      message:
        "Rate limit or quota reached. Please wait briefly or select a billing-enabled API key in Settings > Secrets.",
      status: 429,
      code: "QUOTA_EXCEEDED",
      retryAfter: retryAfterSec ? `${retryAfterSec}s` : undefined,
      retryAfterSec,
    });
  }
  if (rawStatus === 403 || /PERMISSION_DENIED|API_KEY_INVALID|invalid api key/i.test(msg)) {
    return new GeminiServerError({
      message:
        "API key permission denied or invalid. Please check your key in Settings > Secrets.",
      status: 400,
      code: "INVALID_KEY",
    });
  }
  if (rawStatus === 404 || /NOT_FOUND/i.test(msg)) {
    return new GeminiServerError({
      message: msg,
      status: 404,
      code: "NOT_FOUND",
    });
  }
  if (rawStatus === 400 || /INVALID_ARGUMENT/i.test(msg)) {
    return new GeminiServerError({
      message: msg,
      status: 400,
      code: "INVALID_ARGUMENT",
    });
  }
  return new GeminiServerError({
    message: msg || "An unexpected error occurred while contacting Gemini.",
    status: rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500,
    code: "API_ERROR",
  });
}

export function sendRouteError(res, err) {
  const norm = normalizeGeminiError(err);
  if (norm.code === "ABORTED" || res.writableEnded) return;
  if (norm.retryAfter) {
    res.setHeader("Retry-After", norm.retryAfter);
  }
  res.status(norm.status).json({
    error: norm.message,
    code: norm.code,
    ...(norm.retryAfter ? { retryAfter: norm.retryAfter } : {}),
    ...(typeof norm.retryAfterSec === "number" ? { retryAfterSec: norm.retryAfterSec } : {}),
  });
}

function abortableSleep(ms, signal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new GeminiServerError({ message: "Request aborted.", status: 499, code: "ABORTED" }));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new GeminiServerError({ message: "Request aborted.", status: 499, code: "ABORTED" }));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isHardDailyQuotaMessage(err) {
  const raw = String(err?.message || "").toLowerCase();
  return raw.includes("per day") || raw.includes("perday") || raw.includes("daily quota");
}

async function withRetry(fn, signal, maxAttempts = 2) {
  let lastErr;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new GeminiServerError({
        message: "Request aborted.",
        status: 499,
        code: "ABORTED",
      });
    }
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const norm = normalizeGeminiError(err);
      if (
        norm.code === "ABORTED" ||
        norm.code === "INVALID_KEY" ||
        norm.status === 400 ||
        norm.status === 404
      ) {
        throw norm;
      }
      if (norm.code === "QUOTA_EXCEEDED" && isHardDailyQuotaMessage(err)) {
        throw norm;
      }
      if (attempt < maxAttempts - 1) {
        const baseDelay =
          norm.code === "QUOTA_EXCEEDED"
            ? Math.min(8000, Math.max(1500, (norm.retryAfterSec || 2) * 1000))
            : 700 * Math.pow(2, attempt);
        const jitter = Math.floor(Math.random() * 450);
        await abortableSleep(baseDelay + jitter, signal);
      }
    }
  }
  throw normalizeGeminiError(lastErr);
}

// Simple model failover: try primary model, fall back to high-throughput gemini-3.5-flash-lite on 429/5xx.
async function runWithModelFallback(modelSequence, buildCall, signal) {
  let lastErr;
  for (let i = 0; i < modelSequence.length; i++) {
    const model = modelSequence[i];
    const isLast = i === modelSequence.length - 1;
    try {
      return await withRetry(() => buildCall(model), signal, isLast ? 2 : 1);
    } catch (err) {
      lastErr = err;
      const norm = normalizeGeminiError(err);
      if (
        norm.code === "ABORTED" ||
        norm.code === "INVALID_KEY" ||
        norm.status === 400 ||
        isLast
      ) {
        throw norm;
      }
      // On rate limit or model-specific failure, pause briefly then fail over to next model
      if (norm.code === "QUOTA_EXCEEDED" && !isHardDailyQuotaMessage(err)) {
        await abortableSleep(600, signal);
      }
    }
  }
  throw normalizeGeminiError(lastErr);
}

function buildSpeechStylePrompt(emotion, pace, voicePersonaHint, customStyle) {
  const emotionDescriptions = {
    neutral: "clear, balanced, natural delivery",
    warm: "warm, friendly, approachable tone",
    cheerful: "bright, upbeat, cheerful tone",
    excited: "energetic, enthusiastic, lively delivery",
    calm: "calm, soothing, composed tone",
    serious: "authoritative, serious, measured tone",
    sad: "somber, empathetic, gentle tone",
    dramatic: "expressive, dramatic, cinematic delivery",
    documentary: "refined, informative documentary narrator",
    storyteller: "engaging, expressive storyteller voice",
    news: "crisp, professional news broadcast anchor",
    whisper: "soft, intimate, hushed whisper",
  };
  const paceDescriptions = {
    very_slow: "very slow and deliberate pacing",
    slow: "unhurried, slightly slower pacing",
    normal: "natural conversational pacing",
    fast: "brisk, energetic pacing",
    very_fast: "rapid, dynamic pacing",
  };
  const parts = [
    emotionDescriptions[emotion] || emotionDescriptions.neutral,
    paceDescriptions[pace] || paceDescriptions.normal,
  ];
  if (voicePersonaHint) parts.push(voicePersonaHint);
  if (customStyle) parts.push(customStyle);
  return parts.join(", ");
}

function splitLongTextForTts(text, maxChars = 1600) {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) return [cleaned];
  const paragraphs = cleaned.split(/\n+/);
  const chunks = [];
  let current = "";
  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;
    if ((current ? `${current}\n${p}` : p).length <= maxChars) {
      current = current ? `${current}\n${p}` : p;
      continue;
    }
    if (current) {
      chunks.push(current);
      current = "";
    }
    if (p.length <= maxChars) {
      current = p;
    } else {
      const sentences = p.split(/(?<=[.!?؟۔؛])\s+/);
      for (const s of sentences) {
        if ((current ? `${current} ${s}` : s).length <= maxChars) {
          current = current ? `${current} ${s}` : s;
        } else {
          if (current) chunks.push(current);
          current = s.slice(0, maxChars);
        }
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [cleaned.slice(0, maxChars)];
}

function concatWavBuffers(wavBuffers) {
  if (wavBuffers.length === 0) return null;
  if (wavBuffers.length === 1) return wavBuffers[0];

  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  const pcmChunks = [];

  for (const buf of wavBuffers) {
    if (buf.length > 44 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") {
      numChannels = buf.readUInt16LE(22) || 1;
      sampleRate = buf.readUInt32LE(24) || 24000;
      bitsPerSample = buf.readUInt16LE(34) || 16;
      let offset = 12;
      let foundData = false;
      while (offset + 8 <= buf.length) {
        const chunkId = buf.toString("ascii", offset, offset + 4);
        const chunkSize = buf.readUInt32LE(offset + 4);
        offset += 8;
        if (chunkId === "data") {
          pcmChunks.push(buf.subarray(offset, Math.min(buf.length, offset + chunkSize)));
          foundData = true;
          break;
        }
        offset += chunkSize;
      }
      if (!foundData) {
        pcmChunks.push(buf.subarray(44));
      }
    } else {
      pcmChunks.push(buf);
    }
  }

  const pcmData = Buffer.concat(pcmChunks);
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]);
}

function estimateWavDurationSec(wavBuffer) {
  if (!wavBuffer || wavBuffer.length < 44) return 0;
  const byteRate = wavBuffer.readUInt32LE(28);
  const dataLen = wavBuffer.length - 44;
  if (byteRate <= 0 || dataLen <= 0) return 0;
  return Number((dataLen / byteRate).toFixed(2));
}

function parseTimestampLine(raw) {
  const cleaned = String(raw || "").trim().replace(",", ".");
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

function parseTimedTranscriptLines(rawText, offsetSec = 0) {
  const lines = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const segments = [];
  const pattern = /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*(?:-->|-|–)\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]?\s*(.+)$/;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(pattern);
    if (!match) continue;
    const s0 = parseTimestampLine(match[1]);
    const s1 = parseTimestampLine(match[2]);
    const txt = cleanSubtitleText(match[3]);
    if (s0 === null || s1 === null || !txt || isNonSpeechHallucination(txt)) continue;
    segments.push({
      startSec: Number((offsetSec + s0).toFixed(3)),
      endSec: Number((offsetSec + Math.max(s0 + 0.4, s1)).toFixed(3)),
      text: txt,
    });
  }
  return segments;
}

export async function translateTextServer(params) {
  try {
    const { ai } = getClients();
    const target = LANGUAGE_MAP[params.targetLanguage] || LANGUAGE_MAP.ar;
    const text = String(params.text || "").trim().slice(0, 12000);
    if (!text) {
      throw new GeminiServerError({
        message: "Please enter text to translate.",
        status: 400,
        code: "API_ERROR",
      });
    }

    const interaction = await runWithModelFallback(
      ["gemini-helium", "gemini-3.5-flash-lite"],
      (model) =>
        ai.interactions.create({
          model,
          system_instruction: `You are a professional literary and voiceover translator. Translate the user's text naturally and accurately into ${target.label} so it sounds great when read aloud. Preserve line breaks and pause tags like [pause 1s] or <breath> verbatim. Return ONLY the translated text with no commentary or quotes.`,
          input: text,
          generation_config: { thinking_level: "minimal" },
          store: false,
        }),
      params.signal
    );

    const translatedText = (interaction.output_text || "").trim();
    return { translatedText, targetLanguage: target.id };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function polishScriptServer(params) {
  try {
    const { ai } = getClients();
    const lang = LANGUAGE_MAP[params.language] || LANGUAGE_MAP.ar;
    const text = String(params.text || "").trim().slice(0, 12000);
    const goalMap = {
      natural: "Make the phrasing flow smoothly and naturally for spoken voiceover.",
      formal: "Refine into polished, formal, broadcast-ready prose.",
      concise: "Tighten wording while keeping the exact meaning and key details.",
      expressive: "Enhance emotional rhythm and cadence for dramatic spoken delivery.",
      pauses: "Add subtle natural pacing pauses (using commas, periods, and [pause 0.6s] where effective).",
    };

    const interaction = await runWithModelFallback(
      ["gemini-helium", "gemini-3.5-flash-lite"],
      (model) =>
        ai.interactions.create({
          model,
          system_instruction: `You are a senior voiceover script editor working in ${lang.label}. ${goalMap[params.goal] || goalMap.natural} Intended emotion: ${params.emotion}. Keep the original language (${lang.label}) and exact factual meaning. Return ONLY the polished script with no extra explanations.`,
          input: text,
          generation_config: { thinking_level: "minimal" },
          store: false,
        }),
      params.signal
    );

    return { polishedText: (interaction.output_text || text).trim() };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function previewVoiceServer(params) {
  try {
    const { audioAi } = getClients();
    const lang = LANGUAGE_MAP[params.language] || LANGUAGE_MAP.ar;
    const voice = sanitizeVoiceName(params.voiceName);
    const samplePhrases = {
      ar: "أهلاً بك في استوديو الصوت العالمي. هذا نموذج حي لجودة النطق والأداء الصوتي.",
      ur: "عالمی وائس اسٹوڈیو میں خوش آمدید۔ یہ آواز کے معیار اور تلفظ کا ایک براہِ راست نمونہ ہے۔",
      en: "Welcome to the Global Voice Studio. This is a live preview of clarity and expressive delivery.",
      pa: "ورلڈ وائس اسٹوڈیو وچ جی آیاں نوں۔ ایہہ آواز دا اک لائیو نمونہ اے۔",
      ps: "نړیوال غږ سټوډیو ته ښه راغلاست. دا د غږ د کیفیت یوه ژوندۍ بېلګه ده.",
      sd: "عالمي وائس اسٽوڊيو ۾ ڀليڪار. هي آواز جي معيار جو زنده نمونو آهي.",
      fa: "به استودیو صدای جهانی خوش آمدید. این یک نمونه زنده از کیفیت و بیان صدا است.",
      tr: "Küresel Ses Stüdyosuna hoş geldiniz. Bu, ses kalitesi ve telaffuzun canlı bir önizlemesidir.",
      fr: "Bienvenue dans le studio vocal mondial. Voici un aperçu en direct de cette voix.",
      es: "Bienvenido al estudio de voz global. Esta es una vista previa en vivo de esta voz.",
      de: "Willkommen im Global Voice Studio. Dies ist eine Live-Vorschau dieser Stimme.",
      hi: "ग्लोबल वॉइस स्टूडियो में आपका स्वागत है। यह इस आवाज़ का एक लाइव नमूना है।",
    };

    const previewText = samplePhrases[lang.id] || samplePhrases.en;
    const style = buildSpeechStylePrompt(
      params.emotion,
      params.pace,
      params.voicePersonaHint,
      params.customStyle
    );
    const model = params.isCustomVoice ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";

    const interaction = await withRetry(
      () =>
        audioAi.interactions.create({
          model,
          input: [
            {
              type: "text",
              text: previewText,
              annotations: [{ type: "speech_metadata", style }],
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [{ language: lang.bcp47, voice }],
          },
          store: false,
        }),
      params.signal
    );

    const data = interaction.output_audio?.data;
    if (!data) {
      throw new GeminiServerError({
        message: "Voice preview audio was not returned by the model.",
        status: 500,
        code: "API_ERROR",
      });
    }

    const buf = Buffer.from(data, "base64");
    return {
      audioBase64: data,
      mimeType: interaction.output_audio?.mime_type || "audio/wav",
      durationSec: estimateWavDurationSec(buf),
    };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function synthesizeSpeechServer(params) {
  try {
    const { audioAi } = getClients();
    const lang = LANGUAGE_MAP[params.language] || LANGUAGE_MAP.ar;
    const voice1 = sanitizeVoiceName(params.voiceName);
    const style1 = buildSpeechStylePrompt(
      params.emotion,
      params.pace,
      params.voicePersonaHint,
      params.style
    );

    if (params.mode === "dialogue" && params.speaker2Text?.trim()) {
      const s1Name = (params.speaker1Name || "Speaker 1").trim();
      const s2Name = (params.speaker2Name || "Speaker 2").trim();
      const voice2 = sanitizeVoiceName(params.speaker2VoiceName || "Puck");
      const style2 = buildSpeechStylePrompt(
        params.emotion,
        params.pace,
        params.speaker2VoicePersonaHint,
        params.style
      );

      const interaction = await withRetry(
        () =>
          audioAi.interactions.create({
            model: "gemini-3.8-flash-tts",
            input: [
              {
                type: "text",
                text: `${s1Name}: ${params.text.trim().slice(0, 4500)}`,
                annotations: [{ type: "speech_metadata", speaker: s1Name, style: style1 }],
              },
              {
                type: "text",
                text: `${s2Name}: ${params.speaker2Text.trim().slice(0, 4500)}`,
                annotations: [{ type: "speech_metadata", speaker: s2Name, style: style2 }],
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: {
                speakers: [
                  { speaker: s1Name, voice: voice1 },
                  { speaker: s2Name, voice: voice2 },
                ],
              },
            },
            store: false,
          }),
        params.signal
      );

      const data = interaction.output_audio?.data;
      if (!data) {
        throw new GeminiServerError({
          message: "Dialogue speech synthesis did not return audio.",
          status: 500,
          code: "API_ERROR",
        });
      }
      const buf = Buffer.from(data, "base64");
      return {
        audioBase64: data,
        mimeType: interaction.output_audio?.mime_type || "audio/wav",
        durationSec: estimateWavDurationSec(buf),
        chunksUsed: 1,
      };
    }

    const chunks = splitLongTextForTts(params.text, 1600);
    const model = params.isCustomVoice ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";
    const wavBuffers = [];

    for (const chunkText of chunks) {
      const interaction = await withRetry(
        () =>
          audioAi.interactions.create({
            model,
            input: [
              {
                type: "text",
                text: chunkText,
                annotations: [{ type: "speech_metadata", style: style1 }],
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [{ language: lang.bcp47, voice: voice1 }],
            },
            store: false,
          }),
        params.signal
      );

      const data = interaction.output_audio?.data;
      if (!data) {
        throw new GeminiServerError({
          message: "Speech synthesis did not return audio data.",
          status: 500,
          code: "API_ERROR",
        });
      }
      wavBuffers.push(Buffer.from(data, "base64"));
    }

    const combined = concatWavBuffers(wavBuffers);
    return {
      audioBase64: combined.toString("base64"),
      mimeType: "audio/wav",
      durationSec: estimateWavDurationSec(combined),
      chunksUsed: chunks.length,
    };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function transcribeMediaServer(params) {
  try {
    const { audioAi } = getClients();
    const cleanBase64 = typeof params.audioBase64 === "string" ? params.audioBase64.trim() : "";
    if (!cleanBase64) {
      throw new GeminiServerError({
        message: "Media audio data is required for transcription.",
        status: 400,
        code: "API_ERROR",
      });
    }
    if (cleanBase64.length > MAX_AUDIO_BASE64_CHARS) {
      throw new GeminiServerError({
        message: "Audio chunk exceeds maximum supported size.",
        status: 413,
        code: "API_ERROR",
      });
    }

    const rawMime = (params.mimeType || "audio/wav").toLowerCase().split(";")[0].trim();
    const mimeType = ALLOWED_AUDIO_MIMES.has(rawMime) ? rawMime : "audio/wav";
    const langHint =
      params.languageHint && params.languageHint !== "auto"
        ? LANGUAGE_MAP[params.languageHint]?.label || params.languageHint
        : "auto-detect";
    const offsetSec = Number.isFinite(params.chunkOffsetSec) ? Math.max(0, params.chunkOffsetSec) : 0;
    const mode = params.mode || "subtitles";
    const continuity = params.previousContext
      ? `\nPreceding context (do NOT repeat it): "${params.previousContext.slice(-260)}"`
      : "";
    const terms = params.customTerms
      ? `\nEnsure accurate spelling for these names/terms: ${params.customTerms}`
      : "";

    const prompt =
      mode === "subtitles"
        ? `Transcribe every spoken sentence verbatim (${langHint}) with accurate spelling, hamzas/punctuation, and clip-relative timestamps. Omit non-speech tags like [Music].${continuity}${terms}\nFormat EVERY line as:\n[MM:SS.mmm --> MM:SS.mmm] spoken sentence`
        : mode === "summary"
        ? `Transcribe the key points and summarize clearly in the spoken language (${langHint}).${terms}`
        : `Transcribe all spoken words verbatim (${langHint}) with accurate orthography and natural punctuation. Omit non-speech tags.${continuity}${terms}`;

    const interaction = await withRetry(
      () =>
        audioAi.interactions.create({
          model: "gemini-3.5-transcribe",
          input: [
            { type: "audio", data: cleanBase64, mime_type: mimeType },
            { type: "text", text: prompt },
          ],
          store: false,
        }),
      params.signal
    );

    const text = (interaction.output_text || "").trim();
    const segments = mode === "subtitles" ? parseTimedTranscriptLines(text, offsetSec) : [];
    return {
      text,
      segments,
      detectedLanguage: params.languageHint === "auto" ? "" : params.languageHint,
    };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

async function ensureTranslatedSegmentsMatchTargetLanguage({
  ai,
  segments,
  safeTarget,
  detectedSourceLanguage,
  signal,
}) {
  if (!Array.isArray(segments) || segments.length === 0) return [];
  const wantsArabic = isArabicTarget(safeTarget);
  const targetAllowsArabic = usesArabicScript(safeTarget);

  const mismatched = [];
  segments.forEach((seg, idx) => {
    const tr = (seg.translatedText || "").trim();
    const orig = (seg.originalText || "").trim();
    const hasArabic = /[\u0600-\u06FF]/.test(tr);
    const hasLatin = /[A-Za-z]{2,}/.test(orig || tr);
    if (wantsArabic && !hasArabic && hasLatin) {
      mismatched.push({ idx, text: orig || tr });
    } else if (!targetAllowsArabic && hasArabic) {
      mismatched.push({ idx, text: orig || tr });
    }
  });

  if (mismatched.length === 0) return segments;

  try {
    const interaction = await runWithModelFallback(
      ["gemini-3.5-flash-lite", "gemini-helium"],
      (model) =>
        ai.interactions.create({
          model,
          system_instruction: `Translate EVERY provided segment strictly into "${safeTarget}". ${
            wantsArabic
              ? "Output 100% in Arabic script (العربية الفصحى). Never return English sentences."
              : targetAllowsArabic
              ? `Output in standard "${safeTarget}" script.`
              : `Output EXCLUSIVELY in "${safeTarget}" with zero Arabic letters.`
          } Source language hint: ${detectedSourceLanguage || "auto"}.`,
          input: JSON.stringify(mismatched.map((m) => ({ id: String(m.idx), text: m.text }))),
          generation_config: { thinking_level: "minimal" },
          response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            translations: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  translatedText: { type: "string" },
                },
                required: ["id", "translatedText"],
              },
            },
          },
          required: ["translations"],
        },
      },
          store: false,
        }),
      signal
    );
    const parsed = parseJsonSafe(interaction.output_text, {});
    if (Array.isArray(parsed.translations)) {
      const next = segments.map((s) => ({ ...s }));
      for (const row of parsed.translations) {
        const idx = Number.parseInt(row.id, 10);
        if (Number.isInteger(idx) && next[idx] && typeof row.translatedText === "string" && row.translatedText.trim()) {
          next[idx].translatedText = stripStrayArabicWhenNonArabic(row.translatedText.trim(), safeTarget);
        }
      }
      return next;
    }
  } catch {
    // Keep original segments if post-check fails
  }
  return segments;
}

export async function retranslateVideoSegmentsServer(params) {
  try {
    const { ai } = getClients();
    const safeTarget = sanitizeTargetLanguageLabel(params.targetLanguageLabel);
    const inputSegs = (Array.isArray(params.segments) ? params.segments : [])
      .filter((s) => s && typeof s.id === "string" && typeof s.originalText === "string" && s.originalText.trim())
      .slice(0, 120)
      .map((s) => ({ id: s.id, originalText: s.originalText.trim().slice(0, 500) }));

    if (inputSegs.length === 0) {
      return { detectedSourceLanguage: "", translations: [] };
    }

    const interaction = await runWithModelFallback(
      ["gemini-3.5-flash-lite", "gemini-helium"],
      (model) =>
        ai.interactions.create({
          model,
          system_instruction: `You are an expert subtitle translator. Detect the spoken language, correct minor transcription typos in originalText if obvious, and translate EVERY item accurately and naturally into "${safeTarget}". ${
            isArabicTarget(safeTarget)
              ? "Output translatedText 100% in Arabic script (العربية الفصحى). Never leave English sentences untranslated."
              : usesArabicScript(safeTarget)
              ? `Output translatedText in accurate native "${safeTarget}" script.`
              : `Output translatedText EXCLUSIVELY in "${safeTarget}". Never include Arabic characters.`
          } Preserve every item's exact id.`,
          input: JSON.stringify(inputSegs),
          generation_config: { thinking_level: "minimal" },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                detectedSourceLanguage: { type: "string" },
                translations: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      originalText: { type: "string" },
                      translatedText: { type: "string" },
                    },
                    required: ["id", "translatedText"],
                  },
                },
              },
              required: ["detectedSourceLanguage", "translations"],
            },
          },
          store: false,
        }),
      params.signal
    );

    const parsed = parseJsonSafe(interaction.output_text, {});
    const translations = Array.isArray(parsed.translations)
      ? parsed.translations
          .filter((r) => r && typeof r.id === "string" && typeof r.translatedText === "string")
          .map((r) => ({
            id: r.id,
            originalText: typeof r.originalText === "string" ? cleanSubtitleText(r.originalText) : undefined,
            translatedText: stripStrayArabicWhenNonArabic(cleanSubtitleText(r.translatedText), safeTarget),
          }))
      : [];

    return {
      detectedSourceLanguage:
        typeof parsed.detectedSourceLanguage === "string" ? parsed.detectedSourceLanguage.trim() : "",
      translations,
    };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function translateLiveVideoAudioServer(params) {
  try {
    const { ai } = getClients();
    const cleanBase64 = typeof params.audioBase64 === "string" ? params.audioBase64.trim() : "";
    if (!cleanBase64) {
      throw new GeminiServerError({
        message: "Video audio data is required for live translation.",
        status: 400,
        code: "API_ERROR",
      });
    }
    if (cleanBase64.length > MAX_AUDIO_BASE64_CHARS) {
      throw new GeminiServerError({
        message: "Audio batch exceeds the maximum supported size.",
        status: 413,
        code: "API_ERROR",
      });
    }

    const rawMime = (params.mimeType || "audio/wav").toLowerCase().split(";")[0].trim();
    const mimeType = ALLOWED_AUDIO_MIMES.has(rawMime) ? rawMime : "audio/wav";
    const batchStartSec =
      typeof params.batchStartSec === "number" && Number.isFinite(params.batchStartSec)
        ? Math.max(0, params.batchStartSec)
        : 0;
    const rawBatchEnd =
      typeof params.batchEndSec === "number" && Number.isFinite(params.batchEndSec)
        ? params.batchEndSec
        : batchStartSec + 4;
    const batchDuration = Math.max(0.5, Math.min(120, rawBatchEnd - batchStartSec));
    const wavDurationSec =
      typeof params.wavDurationSec === "number" &&
      Number.isFinite(params.wavDurationSec) &&
      params.wavDurationSec > 0.4
        ? Math.max(0.4, Math.min(115, params.wavDurationSec))
        : batchDuration;
    const timelineScale =
      Math.abs(batchDuration - wavDurationSec) > 0.25
        ? Math.max(0.4, Math.min(2.5, batchDuration / wavDurationSec))
        : 1;
    const safeTarget = sanitizeTargetLanguageLabel(params.targetLanguageLabel);
    const previousContext =
      typeof params.previousContext === "string"
        ? params.previousContext.replace(/\s+/g, " ").trim().slice(-280)
        : "";

    const continuityRule = previousContext
      ? `4. CONTINUITY CONTEXT (DO NOT repeat this prior text; use it only for spelling consistency and grammar): "${previousContext}"`
      : "4. Capture complete spoken words cleanly without truncating.";

    const interaction = await runWithModelFallback(
      ["gemini-3.5-flash-lite", "gemini-helium"],
      (model) =>
        ai.interactions.create({
          model,
          input: [
            { type: "audio", data: cleanBase64, mime_type: mimeType },
            {
              type: "text",
              text: `Listen closely to this ${wavDurationSec.toFixed(1)}-second audio clip and perform high-precision verbatim speech extraction + translation.
1. Automatically detect the spoken language (return concisely, e.g., "English", "Arabic", "Turkish").
2. Transcribe ONLY actual human speech verbatim into sequential timed segments in "originalText" with audio-relative startOffsetSec and endOffsetSec (0 to ${wavDurationSec.toFixed(1)} seconds). Apply accurate standard orthography (Arabic hamzas أ/إ/آ, ة/ه, ى/ي; exact punctuation and proper nouns).
3. Translate each segment 100% accurately into natural "${safeTarget}" in "translatedText".
${
  isArabicTarget(safeTarget)
    ? '   - MANDATORY ARABIC TARGET RULE: Output "translatedText" 100% in Arabic script (العربية الفصحى). NEVER copy English/source sentences into "translatedText".'
    : usesArabicScript(safeTarget)
    ? `   - Ensure natural grammar and native orthography in "${safeTarget}".`
    : `   - STRICT LANGUAGE PURITY: Output translatedText EXCLUSIVELY in "${safeTarget}". NEVER include Arabic letters or bilingual notes.`
}
${continuityRule}
5. If this clip contains only silence, music, or noise with no human speech, return detectedSourceLanguage="" and segments=[]. Never emit [Music] or (موسيقى).`,
            },
          ],
          generation_config: { thinking_level: "minimal" },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                detectedSourceLanguage: { type: "string" },
                segments: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      startOffsetSec: { type: "number" },
                      endOffsetSec: { type: "number" },
                      originalText: { type: "string" },
                      translatedText: { type: "string" },
                    },
                    required: ["startOffsetSec", "endOffsetSec", "originalText", "translatedText"],
                  },
                },
              },
              required: ["detectedSourceLanguage", "segments"],
            },
          },
          store: false,
        }),
      params.signal
    );

    const parsed = parseJsonSafe(interaction.output_text, {});
    const detectedSourceLanguage =
      typeof parsed.detectedSourceLanguage === "string" ? parsed.detectedSourceLanguage.trim() : "";

    const outSegments = [];
    if (Array.isArray(parsed.segments)) {
      for (const seg of parsed.segments) {
        if (!seg || typeof seg !== "object") continue;
        const orig = typeof seg.originalText === "string" ? cleanSubtitleText(seg.originalText) : "";
        const rawTrans = typeof seg.translatedText === "string" ? cleanSubtitleText(seg.translatedText) : orig;
        if (isNonSpeechHallucination(orig) && isNonSpeechHallucination(rawTrans)) continue;
        const trans = stripStrayArabicWhenNonArabic(rawTrans || orig, safeTarget);
        if (!orig && !trans) continue;

        const rawRelStart =
          typeof seg.startOffsetSec === "number" && Number.isFinite(seg.startOffsetSec)
            ? Math.max(0, Math.min(wavDurationSec - 0.1, seg.startOffsetSec))
            : 0;
        const rawRelEnd =
          typeof seg.endOffsetSec === "number" && Number.isFinite(seg.endOffsetSec)
            ? Math.max(rawRelStart + 0.35, Math.min(wavDurationSec + 0.35, seg.endOffsetSec))
            : Math.min(wavDurationSec, rawRelStart + 2.5);

        const scaledStart = Math.max(0, Math.min(Math.max(0, batchDuration - 0.15), rawRelStart * timelineScale));
        const scaledEnd = Math.max(scaledStart + 0.4, Math.min(batchDuration + 0.4, rawRelEnd * timelineScale));

        outSegments.push({
          startSec: Number((batchStartSec + scaledStart).toFixed(3)),
          endSec: Number((batchStartSec + scaledEnd).toFixed(3)),
          originalText: orig || trans,
          translatedText: trans || orig,
        });
      }
    }

    const verifiedSegments = await ensureTranslatedSegmentsMatchTargetLanguage({
      ai,
      segments: outSegments,
      safeTarget,
      detectedSourceLanguage,
      signal: params.signal,
    });

    return { detectedSourceLanguage, segments: verifiedSegments };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function analyzeHighAccuracyVideoServer(params) {
  try {
    const { ai } = getClients();
    const cleanBase64 = typeof params.audioBase64 === "string" ? params.audioBase64.trim() : "";
    if (!cleanBase64) {
      throw new GeminiServerError({
        message: "Video audio data is required for high-accuracy analysis.",
        status: 400,
        code: "API_ERROR",
      });
    }
    if (cleanBase64.length > MAX_AUDIO_BASE64_CHARS) {
      throw new GeminiServerError({
        message: "Media chunk exceeds the maximum supported size.",
        status: 413,
        code: "API_ERROR",
      });
    }

    const rawMime = (params.mimeType || "audio/wav").toLowerCase().split(";")[0].trim();
    const mimeType = ALLOWED_AUDIO_MIMES.has(rawMime) ? rawMime : "audio/wav";
    const offsetSec =
      typeof params.chunkOffsetSec === "number" && Number.isFinite(params.chunkOffsetSec)
        ? Math.max(0, params.chunkOffsetSec)
        : 0;
    const chunkDurationSec =
      typeof params.chunkDurationSec === "number" && Number.isFinite(params.chunkDurationSec)
        ? Math.max(0, params.chunkDurationSec)
        : 0;
    const previousContext =
      typeof params.previousContext === "string"
        ? params.previousContext.replace(/\s+/g, " ").trim().slice(-280)
        : "";
    const safeTarget = sanitizeTargetLanguageLabel(params.targetLanguageLabel);

    const clipDurLabel = chunkDurationSec > 0 ? `${chunkDurationSec.toFixed(1)}-second ` : "";
    const continuityRule = previousContext
      ? `4. CONTINUITY CONTEXT (DO NOT repeat this prior text; use it only for spelling consistency, proper nouns, and grammar): "${previousContext}"\n`
      : "";

    const interaction = await runWithModelFallback(
      ["gemini-helium", "gemini-3.5-flash-lite"],
      (model) =>
        ai.interactions.create({
          model,
          input: [
            { type: "audio", data: cleanBase64, mime_type: mimeType },
            {
              type: "text",
              text: `Listen carefully to this ${clipDurLabel}audio clip and perform high-accuracy speech extraction and translation.
1. Automatically detect the spoken language of the speaker(s).
2. Break EVERY spoken sentence/clause into sequential non-overlapping timed segments with clip-relative startOffsetSec and endOffsetSec (starting from 0), include verbatim originalText in native script with accurate orthography (Arabic hamzas أ/إ/آ, ة/ه, ى/ي, exact numbers, punctuation), and translate each segment 100% into "${safeTarget}" in translatedText.
${
  isArabicTarget(safeTarget)
    ? "   - MANDATORY ARABIC TARGET RULE: Output translatedText 100% in Arabic script (العربية الفصحى). Never copy English/source text into translatedText."
    : usesArabicScript(safeTarget)
    ? `   - Ensure natural phrasing and standard orthography in "${safeTarget}".`
    : `3. STRICT LANGUAGE PURITY: Output translatedText EXCLUSIVELY in "${safeTarget}". NEVER include Arabic letters inside translatedText.\n`
}${continuityRule}5. Omit non-speech tags like [Music] or (موسيقى). If silent, return detectedSourceLanguage="" and segments=[].`,
            },
          ],
          generation_config: { thinking_level: "low" },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                detectedSourceLanguage: { type: "string" },
                segments: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      startOffsetSec: { type: "number" },
                      endOffsetSec: { type: "number" },
                      originalText: { type: "string" },
                      translatedText: { type: "string" },
                    },
                    required: ["startOffsetSec", "endOffsetSec", "originalText", "translatedText"],
                  },
                },
              },
              required: ["detectedSourceLanguage", "segments"],
            },
          },
          store: false,
        }),
      params.signal
    );

    const parsedJson = parseJsonSafe(interaction.output_text, {});
    const detectedLang =
      typeof parsedJson.detectedSourceLanguage === "string"
        ? parsedJson.detectedSourceLanguage.trim()
        : "";

    const items = [];
    if (Array.isArray(parsedJson.segments)) {
      for (const s of parsedJson.segments) {
        if (!s || typeof s !== "object") continue;
        const orig = typeof s.originalText === "string" ? cleanSubtitleText(s.originalText) : "";
        const rawTrans = typeof s.translatedText === "string" ? cleanSubtitleText(s.translatedText) : orig;
        if (isNonSpeechHallucination(orig) && isNonSpeechHallucination(rawTrans)) continue;
        const trans = stripStrayArabicWhenNonArabic(rawTrans || orig, safeTarget);
        if (!orig && !trans) continue;

        const rawStart =
          typeof s.startOffsetSec === "number" && Number.isFinite(s.startOffsetSec)
            ? Math.max(0, s.startOffsetSec)
            : 0;
        const relStart =
          chunkDurationSec > 0 ? Math.min(Math.max(0, chunkDurationSec - 0.15), rawStart) : rawStart;
        const rawEnd =
          typeof s.endOffsetSec === "number" && Number.isFinite(s.endOffsetSec)
            ? Math.max(relStart + 0.45, s.endOffsetSec)
            : relStart + 2.5;
        const relEnd = chunkDurationSec > 0 ? Math.min(chunkDurationSec + 0.45, rawEnd) : rawEnd;

        items.push({
          startSec: Number((offsetSec + relStart).toFixed(3)),
          endSec: Number((offsetSec + Math.max(relStart + 0.4, relEnd)).toFixed(3)),
          originalText: orig || trans,
          translatedText: trans || orig,
        });
      }
    }

    const verifiedItems = await ensureTranslatedSegmentsMatchTargetLanguage({
      ai,
      segments: items,
      safeTarget,
      detectedSourceLanguage: detectedLang,
      signal: params.signal,
    });

    return { detectedSourceLanguage: detectedLang, segments: verifiedItems };
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}
