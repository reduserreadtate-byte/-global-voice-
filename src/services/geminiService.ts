import type { EmotionId, LanguageId, PaceId, PolishGoal } from "../data/studioPresets";

export type TranscribeMode = "exact" | "clean" | "subtitles";

export interface VideoTranslatedSegment {
  id: string;
  startSec: number;
  endSec: number;
  originalText: string;
  translatedText: string;
  isImported?: boolean;
}

export interface TranscribedSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export class GeminiClientError extends Error {
  status: number;
  code: string;
  retryAfterSec?: number;

  constructor(message: string, status = 500, code = "API_ERROR", retryAfterSec?: number) {
    super(message);
    this.name = "GeminiClientError";
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new GeminiClientError(
      "Could not reach the server. Please check your connection and try again.",
      0,
      "NETWORK_ERROR"
    );
  }

  let data: unknown = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => "");
    if (!response.ok) {
      throw new GeminiClientError(
        text.slice(0, 220) || `Request failed (${response.status})`,
        response.status,
        "API_ERROR"
      );
    }
  }

  if (!response.ok) {
    const obj = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    const message =
      typeof obj.error === "string" && obj.error.trim()
        ? obj.error
        : `Request failed (${response.status})`;
    const code = typeof obj.code === "string" ? obj.code : "API_ERROR";
    const rawRetryAfter =
      typeof obj.retryAfterSec === "number" && Number.isFinite(obj.retryAfterSec)
        ? obj.retryAfterSec
        : typeof obj.retryAfter === "string"
        ? Number.parseFloat(obj.retryAfter)
        : undefined;
    const retryAfterSec =
      typeof rawRetryAfter === "number" && Number.isFinite(rawRetryAfter) && rawRetryAfter > 0
        ? Math.ceil(rawRetryAfter)
        : undefined;
    throw new GeminiClientError(message, response.status, code, retryAfterSec);
  }

  return data as T;
}

export async function translateText(params: {
  text: string;
  targetLanguage: LanguageId;
  signal?: AbortSignal;
}): Promise<{ translatedText: string; targetLanguage: string }> {
  return postJson("/api/gemini/translate", params, params.signal);
}

export async function polishScript(params: {
  text: string;
  language: LanguageId;
  emotion: EmotionId;
  goal: PolishGoal;
  signal?: AbortSignal;
}): Promise<{ polishedText: string }> {
  return postJson("/api/gemini/polish", params, params.signal);
}

export async function previewVoice(params: {
  language: LanguageId;
  voiceName: string;
  voicePersonaHint?: string;
  emotion: EmotionId;
  pace: PaceId;
  customStyle?: string;
  isCustomVoice?: boolean;
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; mimeType: string; durationSec: number }> {
  return postJson("/api/gemini/preview", params, params.signal);
}

export async function synthesizeSpeech(params: {
  text: string;
  language: LanguageId;
  voiceName: string;
  voicePersonaHint?: string;
  emotion: EmotionId;
  pace: PaceId;
  style?: string;
  mode: "single" | "dialogue";
  isCustomVoice?: boolean;
  speaker1Name?: string;
  speaker2Name?: string;
  speaker2VoiceName?: string;
  speaker2VoicePersonaHint?: string;
  speaker2Text?: string;
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; mimeType: string; durationSec: number; chunksUsed: number }> {
  return postJson("/api/gemini/synthesize", params, params.signal);
}

export async function transcribeMedia(params: {
  audioBase64: string;
  mimeType?: string;
  languageHint: LanguageId | "auto";
  mode: TranscribeMode;
  chunkOffsetSec?: number;
  chunkDurationSec?: number;
  previousContext?: string;
  customTerms?: string;
  signal?: AbortSignal;
}): Promise<{ text: string; segments: TranscribedSegment[]; detectedLanguage: string }> {
  return postJson("/api/gemini/transcribe", params, params.signal);
}

export async function translateLiveVideoBatch(params: {
  audioBase64: string;
  mimeType?: string;
  targetLanguageLabel: string;
  batchStartSec: number;
  batchEndSec: number;
  wavDurationSec?: number;
  previousContext?: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  segments: Array<{ startSec: number; endSec: number; originalText: string; translatedText: string }>;
}> {
  return postJson(
    "/api/gemini/video-live-translate",
    { action: "live-batch", ...params },
    params.signal
  );
}

export async function analyzeHighAccuracyVideoChunk(params: {
  audioBase64: string;
  mimeType?: string;
  targetLanguageLabel: string;
  chunkOffsetSec: number;
  chunkDurationSec: number;
  previousContext?: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  segments: Array<{ startSec: number; endSec: number; originalText: string; translatedText: string }>;
}> {
  return postJson(
    "/api/gemini/video-live-translate",
    { action: "high-accuracy", ...params },
    params.signal
  );
}

export async function retranslateVideoSegments(params: {
  segments: Array<{ id: string; originalText: string; translatedText?: string }>;
  targetLanguageLabel: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  translations: Array<{ id: string; translatedText: string }>;
}> {
  return postJson(
    "/api/gemini/video-live-translate",
    { action: "retranslate-segments", ...params },
    params.signal
  );
}
