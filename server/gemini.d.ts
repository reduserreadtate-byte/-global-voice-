import type { Response } from "express";

export function createRequestAbortController(res: Response): AbortController;
export function readOptionalString(value: unknown, maxLen?: number): string | undefined;
export function normalizeLanguageId(value: unknown): string;
export function normalizeEmotionId(value: unknown): string;
export function normalizePaceId(value: unknown): string;
export function normalizePolishGoal(value: unknown): string;
export function normalizeTranscribeMode(value: unknown): string;
export function sendRouteError(res: Response, err: unknown): void;

export interface VideoSegmentOutput {
  startSec: number;
  endSec: number;
  originalText: string;
  translatedText: string;
}

export function translateTextServer(params: {
  text: string;
  targetLanguage: string;
  signal?: AbortSignal;
}): Promise<{ translatedText: string; targetLanguage: string }>;

export function polishScriptServer(params: {
  text: string;
  language: string;
  emotion: string;
  goal: string;
  signal?: AbortSignal;
}): Promise<{ polishedText: string }>;

export function previewVoiceServer(params: {
  language: string;
  voiceName: string;
  voicePersonaHint?: string;
  emotion: string;
  pace: string;
  customStyle?: string;
  isCustomVoice?: boolean;
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; mimeType: string; durationSec: number }>;

export function synthesizeSpeechServer(params: {
  text: string;
  language: string;
  voiceName: string;
  voicePersonaHint?: string;
  emotion: string;
  pace: string;
  style?: string;
  mode: "single" | "dialogue";
  isCustomVoice?: boolean;
  speaker1Name?: string;
  speaker2Name?: string;
  speaker2VoiceName?: string;
  speaker2VoicePersonaHint?: string;
  speaker2Text?: string;
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; mimeType: string; durationSec: number; chunksUsed: number }>;

export function transcribeMediaServer(params: {
  audioBase64: string;
  mimeType?: string;
  languageHint: string;
  mode: string;
  chunkOffsetSec?: number;
  chunkDurationSec?: number;
  previousContext?: string;
  customTerms?: string;
  signal?: AbortSignal;
}): Promise<{
  text: string;
  segments: Array<{ startSec: number; endSec: number; text: string }>;
  detectedLanguage: string;
}>;

export function retranslateVideoSegmentsServer(params: {
  segments: Array<{ id: string; originalText: string }>;
  targetLanguageLabel: string;
  signal?: AbortSignal;
}): Promise<{
  detectedSourceLanguage: string;
  translations: Array<{ id: string; originalText?: string; translatedText: string }>;
}>;

export function translateLiveVideoAudioServer(params: {
  audioBase64: string;
  mimeType?: string;
  targetLanguageLabel: string;
  batchStartSec: number;
  batchEndSec: number;
  wavDurationSec?: number;
  previousContext?: string;
  signal?: AbortSignal;
}): Promise<{ detectedSourceLanguage: string; segments: VideoSegmentOutput[] }>;

export function analyzeHighAccuracyVideoServer(params: {
  audioBase64: string;
  mimeType?: string;
  targetLanguageLabel: string;
  chunkOffsetSec: number;
  chunkDurationSec: number;
  previousContext?: string;
  signal?: AbortSignal;
}): Promise<{ detectedSourceLanguage: string; segments: VideoSegmentOutput[] }>;
