import type { IncomingMessage, ServerResponse } from "node:http";
import type { EmotionId, LanguageId, PaceId } from "../src/data/studioPresets";

export type GeminiErrorCode =
  | "MISSING_API_KEY"
  | "QUOTA_EXCEEDED"
  | "MODEL_OVERLOADED"
  | "API_ERROR";

export declare class GeminiServerError extends Error {
  status: number;
  code: GeminiErrorCode;
  retryAfter?: string;
  constructor(params: {
    message: string;
    status: number;
    code: GeminiErrorCode;
    retryAfter?: string;
  });
}

export declare const MAX_TOTAL_TRANSLATE_CHARS: number;
export declare const MAX_TTS_CHUNK_CHARS: number;

export declare function normalizeLanguageId(value: unknown): LanguageId;
export declare function normalizeEmotionId(value: unknown): EmotionId;
export declare function normalizePaceId(value: unknown): PaceId;
export declare function readOptionalString(value: unknown, maxLen: number): string | undefined;

export declare function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown
): void;

export declare function sendRouteError(res: ServerResponse, err: unknown): void;

export declare function allowApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  now?: number
): boolean;

export declare function createRequestAbortController(
  res: ServerResponse
): AbortController;

export declare function readJsonBody(
  req: IncomingMessage & { body?: unknown },
  maxBytes?: number
): Promise<Record<string, unknown>>;

export declare function translateTextServer(params: {
  text: string;
  targetLanguage: LanguageId;
  signal?: AbortSignal;
}): Promise<{
  translatedText: string;
  transliteration: string;
  detectedSourceLanguage: string;
}>;

export declare function previewVoiceServer(params: {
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
}>;

export type PolishGoal = "pauses" | "documentary" | "diacritics";

export declare function normalizePolishGoal(value: unknown): PolishGoal;

export declare function polishScriptServer(params: {
  text: string;
  language: LanguageId;
  emotion: EmotionId;
  goal: PolishGoal;
  signal?: AbortSignal;
}): Promise<{
  polishedText: string;
}>;

export declare function synthesizeSpeechServer(params: {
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
}>;

export type TranscribeMode = "clean" | "timestamps" | "speakers";

export interface TranscribeSegment {
  startSec: number;
  speaker?: string;
  text: string;
}

export declare function normalizeTranscribeMode(value: unknown): TranscribeMode;

export declare function transcribeMediaServer(params: {
  audioBase64: string;
  mimeType?: string;
  languageHint?: LanguageId | "auto";
  mode?: TranscribeMode;
  chunkOffsetSec?: number;
  signal?: AbortSignal;
}): Promise<{
  text: string;
  segments: TranscribeSegment[];
}>;

export interface VideoTranslatedSegmentPayload {
  startSec: number;
  endSec: number;
  originalText: string;
  translatedText: string;
}

export declare function translateLiveVideoAudioServer(params: {
  audioBase64: string;
  mimeType?: string;
  targetLanguageLabel: string;
  batchStartSec?: number;
  batchEndSec?: number;
  wavDurationSec?: number;
  previousContext?: string;
  glossary?: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  segments: VideoTranslatedSegmentPayload[];
}>;

export declare function analyzeHighAccuracyVideoServer(params: {
  audioBase64: string;
  mimeType?: string;
  targetLanguageLabel: string;
  chunkOffsetSec?: number;
  chunkDurationSec?: number;
  previousContext?: string;
  glossary?: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  segments: VideoTranslatedSegmentPayload[];
}>;

export declare function retranslateVideoSegmentsServer(params: {
  segments: { id: string; originalText: string }[];
  targetLanguageLabel: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  translations: { id: string; originalText?: string; translatedText: string }[];
}>;


