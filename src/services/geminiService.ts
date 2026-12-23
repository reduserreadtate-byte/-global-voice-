import type { EmotionId, LanguageId, PaceId } from "../data/studioPresets";

export type GeminiErrorCode =
  | "MISSING_API_KEY"
  | "QUOTA_EXCEEDED"
  | "MODEL_OVERLOADED"
  | "INVALID_RESPONSE"
  | "NETWORK_ERROR"
  | "API_ERROR";

export class GeminiClientError extends Error {
  status: number;
  code: GeminiErrorCode;
  retryAfter?: string;

  constructor(params: {
    message: string;
    status: number;
    code: GeminiErrorCode;
    retryAfter?: string;
  }) {
    super(params.message);
    this.name = "GeminiClientError";
    this.status = params.status;
    this.code = params.code;
    this.retryAfter = params.retryAfter;
  }
}

interface ApiErrorPayload {
  error?: string;
  code?: GeminiErrorCode;
  retryAfter?: string;
  upstreamStatus?: number;
}

function isHtmlLikeResponse(contentType: string, bodyText: string): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes("text/html") || ct.includes("application/xhtml")) {
    return true;
  }
  const trimmed = bodyText.trimStart();
  return (
    /^<!doctype\s+html/i.test(trimmed) ||
    /^<html[\s>]/i.test(trimmed) ||
    /^<head[\s>]/i.test(trimmed)
  );
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  await new Promise<void>((resolve, reject) => {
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

async function wakeHealthEndpoint(signal?: AbortSignal): Promise<void> {
  try {
    await fetch("/api/health", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
  } catch (healthErr) {
    if (healthErr instanceof DOMException && healthErr.name === "AbortError") {
      throw healthErr;
    }
  }
}

async function postJson<TResponse>(
  url: string,
  payload: unknown,
  signal?: AbortSignal
): Promise<TResponse> {
  const maxAttempts = 3;
  const serializedBody = JSON.stringify(payload);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "same-origin",
        cache: "no-store",
        body: serializedBody,
        signal,
      });
    } catch (fetchErr) {
      if (
        signal?.aborted ||
        (fetchErr instanceof DOMException && fetchErr.name === "AbortError")
      ) {
        throw new DOMException("Aborted", "AbortError");
      }

      if (attempt < maxAttempts - 1) {
        await sleepWithAbort(attempt === 0 ? 850 : 1700, signal);
        await wakeHealthEndpoint(signal);
        continue;
      }

      throw new GeminiClientError({
        message: "Network connection to the server was interrupted.",
        status: 0,
        code: "NETWORK_ERROR",
      });
    }

    let rawText = "";
    try {
      rawText = await response.text();
    } catch (readErr) {
      if (
        signal?.aborted ||
        (readErr instanceof DOMException && readErr.name === "AbortError")
      ) {
        throw new DOMException("Aborted", "AbortError");
      }
      if (attempt < maxAttempts - 1) {
        await sleepWithAbort(attempt === 0 ? 850 : 1700, signal);
        continue;
      }
      throw new GeminiClientError({
        message: "Network connection was interrupted while reading the server response.",
        status: 0,
        code: "NETWORK_ERROR",
      });
    }

    const contentType = response.headers.get("content-type") || "";
    const looksLikeHtml = isHtmlLikeResponse(contentType, rawText);
    let parsed: (TResponse & ApiErrorPayload) | null = null;

    if (rawText.trim() && !looksLikeHtml) {
      try {
        parsed = JSON.parse(rawText) as TResponse & ApiErrorPayload;
      } catch {
        parsed = null;
      }
    }

    const effectiveParsedStatus =
      parsed && typeof parsed.upstreamStatus === "number"
        ? parsed.upstreamStatus
        : response.status;
    const isTransientGateway =
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504 ||
      effectiveParsedStatus === 502 ||
      effectiveParsedStatus === 503 ||
      effectiveParsedStatus === 504;
    const isOverloadedError =
      parsed?.code === "MODEL_OVERLOADED" ||
      /high demand|overloaded|spikes? in demand|temporarily unavailable|SERVICE_UNAVAILABLE|UNAVAILABLE/i.test(
        parsed?.error || ""
      );
    const isInvalidOkBody = response.ok && (!parsed || typeof parsed !== "object");

    if (
      attempt < maxAttempts - 1 &&
      !signal?.aborted &&
      (isTransientGateway || isOverloadedError || isInvalidOkBody || looksLikeHtml)
    ) {
      const baseWait = isOverloadedError
        ? attempt === 0
          ? 1000
          : 2200
        : attempt === 0
        ? 850
        : 1500;
      await sleepWithAbort(baseWait + Math.floor(Math.random() * 400), signal);
      if (looksLikeHtml) {
        await wakeHealthEndpoint(signal);
      }
      continue;
    }

    if (parsed && typeof parsed === "object") {
      const effectiveStatus = effectiveParsedStatus;
      if (!response.ok) {
        throw new GeminiClientError({
          message: parsed.error || `Request failed (${effectiveStatus}).`,
          status: effectiveStatus,
          code:
            parsed.code ||
            (effectiveStatus === 429
              ? "QUOTA_EXCEEDED"
              : isOverloadedError || effectiveStatus === 503
              ? "MODEL_OVERLOADED"
              : "API_ERROR"),
          retryAfter: parsed.retryAfter,
        });
      }
      return parsed;
    }

    if (!response.ok) {
      const cleanFallback = looksLikeHtml
        ? response.status === 413
          ? "Request payload exceeds the maximum allowed size."
          : response.status === 504
          ? "The server timed out while processing this request."
          : `Request failed (${response.status}).`
        : rawText.trim().slice(0, 200) || `Request failed (${response.status}).`;

      throw new GeminiClientError({
        message: cleanFallback,
        status: response.status,
        code:
          response.status === 429
            ? "QUOTA_EXCEEDED"
            : looksLikeHtml
            ? "INVALID_RESPONSE"
            : "API_ERROR",
      });
    }

    throw new GeminiClientError({
      message: "Received an invalid response from the server.",
      status: 502,
      code: "INVALID_RESPONSE",
    });
  }

  throw new GeminiClientError({
    message: "Received an invalid response from the server.",
    status: 502,
    code: "INVALID_RESPONSE",
  });
}

export type ScriptPolishGoal = "pauses" | "documentary" | "diacritics";

export async function translateTextClient(params: {
  text: string;
  targetLanguage: LanguageId;
  signal?: AbortSignal;
}): Promise<{
  translatedText: string;
  transliteration: string;
  detectedSourceLanguage: string;
}> {
  return postJson(
    "/api/gemini/translate",
    {
      text: params.text,
      targetLanguage: params.targetLanguage,
    },
    params.signal
  );
}

export async function polishScriptClient(params: {
  text: string;
  language: LanguageId;
  emotion: EmotionId;
  goal: ScriptPolishGoal;
  signal?: AbortSignal;
}): Promise<{
  polishedText: string;
}> {
  return postJson(
    "/api/gemini/polish",
    {
      text: params.text,
      language: params.language,
      emotion: params.emotion,
      goal: params.goal,
    },
    params.signal
  );
}

export async function previewVoiceClient(params: {
  language: LanguageId;
  voiceName: string;
  voicePersonaHint?: string;
  emotion: EmotionId;
  pace: PaceId;
  customStyle?: string;
  isCustomVoice?: boolean;
  signal?: AbortSignal;
}): Promise<{
  audioBase64: string;
  previewText: string;
}> {
  return postJson(
    "/api/gemini/preview",
    {
      language: params.language,
      voiceName: params.voiceName,
      voicePersonaHint: params.voicePersonaHint,
      emotion: params.emotion,
      pace: params.pace,
      customStyle: params.customStyle,
      isCustomVoice: params.isCustomVoice,
    },
    params.signal
  );
}

export async function synthesizeSpeechClient(params: {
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
}): Promise<{
  audioBase64: string;
  modelUsed: string;
}> {
  return postJson(
    "/api/gemini/synthesize",
    {
      text: params.text,
      language: params.language,
      voiceName: params.voiceName,
      voicePersonaHint: params.voicePersonaHint,
      emotion: params.emotion,
      pace: params.pace,
      style: params.style,
      mode: params.mode,
      isCustomVoice: params.isCustomVoice,
      speaker1Name: params.speaker1Name,
      speaker2Name: params.speaker2Name,
      speaker2VoiceName: params.speaker2VoiceName,
      speaker2VoicePersonaHint: params.speaker2VoicePersonaHint,
      speaker2Text: params.speaker2Text,
    },
    params.signal
  );
}

export type TranscribeMode = "clean" | "timestamps" | "speakers";

export interface TranscribeSegment {
  startSec: number;
  speaker?: string;
  text: string;
}

export async function transcribeMediaClient(params: {
  audioBase64: string;
  mimeType: string;
  languageHint: LanguageId | "auto";
  mode: TranscribeMode;
  chunkOffsetSec?: number;
  chunkDurationSec?: number;
  previousContext?: string;
  customTerms?: string;
  signal?: AbortSignal;
}): Promise<{
  text: string;
  segments: TranscribeSegment[];
}> {
  return postJson(
    "/api/gemini/transcribe",
    {
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      languageHint: params.languageHint,
      mode: params.mode,
      chunkOffsetSec: params.chunkOffsetSec ?? 0,
      chunkDurationSec: params.chunkDurationSec ?? 0,
      previousContext: params.previousContext,
      customTerms: params.customTerms,
    },
    params.signal
  );
}

export interface VideoTranslatedSegment {
  id: string;
  startSec: number;
  endSec: number;
  originalText: string;
  translatedText: string;
}

export const GLOSSARY_STORAGE_KEY = "video-translate-glossary";

function readGlossary(): string | undefined {
  try {
    return localStorage.getItem(GLOSSARY_STORAGE_KEY)?.trim() || undefined;
  } catch {
    return undefined;
  }
}

export async function translateLiveVideoAudioClient(params: {
  audioBase64: string;
  mimeType: string;
  targetLanguageLabel: string;
  batchStartSec: number;
  batchEndSec: number;
  wavDurationSec?: number;
  previousContext?: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  segments: Array<{
    startSec: number;
    endSec: number;
    originalText: string;
    translatedText: string;
  }>;
}> {
  return postJson(
    "/api/gemini/video-live-translate",
    {
      action: "live-batch",
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      targetLanguageLabel: params.targetLanguageLabel,
      batchStartSec: params.batchStartSec,
      batchEndSec: params.batchEndSec,
      wavDurationSec: params.wavDurationSec,
      previousContext: params.previousContext,
      glossary: readGlossary(),
    },
    params.signal
  );
}

export async function analyzeHighAccuracyVideoClient(params: {
  audioBase64: string;
  mimeType: string;
  targetLanguageLabel: string;
  chunkOffsetSec?: number;
  chunkDurationSec?: number;
  previousContext?: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  segments: Array<{
    startSec: number;
    endSec: number;
    originalText: string;
    translatedText: string;
  }>;
}> {
  return postJson(
    "/api/gemini/video-live-translate",
    {
      action: "high-accuracy",
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      targetLanguageLabel: params.targetLanguageLabel,
      chunkOffsetSec: params.chunkOffsetSec ?? 0,
      chunkDurationSec: params.chunkDurationSec ?? 0,
      previousContext: params.previousContext,
      glossary: readGlossary(),
    },
    params.signal
  );
}

export async function retranslateVideoSegmentsClient(params: {
  segments: Array<{ id: string; originalText: string }>;
  targetLanguageLabel: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  translations: Array<{
    id: string;
    originalText?: string;
    translatedText: string;
  }>;
}> {
  return postJson(
    "/api/gemini/video-live-translate",
    {
      action: "retranslate-segments",
      segments: params.segments,
      targetLanguageLabel: params.targetLanguageLabel,
    },
    params.signal
  );
}
