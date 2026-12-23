import type { TranscribeSegment } from "../services/geminiService";
import { uint8ArrayToBase64 } from "./wavUtils";

export interface PreparedMediaChunk {
  audioBase64: string;
  mimeType: string;
  startSec: number;
  durationSec: number;
}

export interface PreparedMediaResult {
  chunks: PreparedMediaChunk[];
  totalDurationSec: number;
  extractedViaAudioTrack: boolean;
  isVideoFile: boolean;
}

export interface PrepareMediaOptions {
  enhanceSpeech?: boolean;
  onStage?: (stage: "decoding" | "enhancing" | "chunking") => void;
}

export interface ExtractAudioWavOptions {
  enhanceSpeech?: boolean;
  mono?: boolean;
}

const TRANSCRIBE_SAMPLE_RATE = 16000;
const TARGET_CHUNK_SEC = 60;
const MIN_CHUNK_SEC = 48;
const MAX_CHUNK_SEC = 68; // ~2.18 MB WAV -> ~2.90 MB base64 (safe under 4.5 MB limits)
const RAW_FALLBACK_MAX_BYTES = 3 * 1024 * 1024;

export function inferMediaMime(file: File): string {
  if (file.type && file.type.trim()) {
    return file.type.split(";")[0].trim().toLowerCase();
  }
  const name = file.name.toLowerCase();
  if (name.endsWith(".mp4") || name.endsWith(".m4v")) return "video/mp4";
  if (name.endsWith(".mov")) return "video/quicktime";
  if (name.endsWith(".webm")) return "video/webm";
  if (name.endsWith(".mp3") || name.endsWith(".mpeg")) return "audio/mpeg";
  if (name.endsWith(".m4a")) return "audio/mp4";
  if (name.endsWith(".aac")) return "audio/aac";
  if (name.endsWith(".wav")) return "audio/wav";
  if (name.endsWith(".ogg") || name.endsWith(".opus")) return "audio/ogg";
  if (name.endsWith(".flac")) return "audio/flac";
  return "audio/mp4";
}

export function isVideoLikeFile(file: File): boolean {
  const mime = inferMediaMime(file);
  const name = file.name.toLowerCase();
  return (
    mime.startsWith("video/") ||
    name.endsWith(".mp4") ||
    name.endsWith(".mov") ||
    name.endsWith(".mkv") ||
    name.endsWith(".webm")
  );
}

function writeWavHeaderIntoBuffer(
  output: Uint8Array,
  sampleRate: number,
  numChannels: number,
  totalPcmLength: number
) {
  const view = new DataView(output.buffer);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      output[offset + i] = str.charCodeAt(i);
    }
  };

  const blockAlign = numChannels * 2;
  const byteRate = sampleRate * blockAlign;

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + totalPcmLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, totalPcmLength, true);
}

function encodeMonoSliceToWavBase64(
  samples: Float32Array,
  sampleRate: number
): string {
  const numFrames = samples.length;
  const totalPcmLength = numFrames * 2;
  const output = new Uint8Array(44 + totalPcmLength);
  writeWavHeaderIntoBuffer(output, sampleRate, 1, totalPcmLength);

  const view = new DataView(output.buffer);
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    const int16 = s < 0 ? s * 0x8000 : s * 0x7fff;
    view.setInt16(offset, Math.round(int16), true);
    offset += 2;
  }

  return uint8ArrayToBase64(output);
}

function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const totalPcmLength = numFrames * numChannels * 2;
  const output = new Uint8Array(44 + totalPcmLength);
  writeWavHeaderIntoBuffer(output, sampleRate, numChannels, totalPcmLength);

  const view = new DataView(output.buffer);
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i] ?? 0));
      const int16 = s < 0 ? s * 0x8000 : s * 0x7fff;
      view.setInt16(offset, Math.round(int16), true);
      offset += 2;
    }
  }

  return new Blob([output.buffer], { type: "audio/wav" });
}

async function decodeWithBrowserAudio(arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    ctx.close().catch(() => undefined);
  }
}

function connectSpeechClarityChain(
  ctx: OfflineAudioContext,
  source: AudioNode,
  targetSampleRate: number
): AudioNode {
  // Remove sub-85Hz rumble, wind, handling thuds, and DC offset
  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 85;
  highpass.Q.value = 0.707;

  // Gently boost vocal presence & consonant clarity around 2.8kHz
  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 2800;
  presence.Q.value = 0.9;
  presence.gain.value = 2.8;

  // Anti-alias / tame upper hiss safely below Nyquist
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = Math.min(14000, Math.max(7200, targetSampleRate * 0.45));
  lowpass.Q.value = 0.707;

  // Gentle leveling so distant / soft speech stays intelligible alongside louder phrases
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 12;
  compressor.ratio.value = 3.5;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.18;

  source.connect(highpass);
  highpass.connect(presence);
  presence.connect(lowpass);
  lowpass.connect(compressor);
  return compressor;
}

function normalizeAudioChannelsPeak(
  channels: Float32Array[],
  targetPeak = 0.92,
  maxBoostGain = 8
): void {
  let maxAbs = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]);
      if (v > maxAbs) maxAbs = v;
    }
  }

  // Avoid amplifying pure background hiss on dead-silent tracks
  if (maxAbs < 0.0025) return;

  const gain = Math.min(maxBoostGain, targetPeak / maxAbs);
  if (Math.abs(gain - 1) < 0.04) return;

  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const scaled = ch[i] * gain;
      ch[i] = scaled > 1 ? 1 : scaled < -1 ? -1 : scaled;
    }
  }
}

async function renderTo16kMono(
  decoded: AudioBuffer,
  enhanceSpeech: boolean
): Promise<Float32Array> {
  const targetLength = Math.max(1, Math.ceil(decoded.duration * TRANSCRIBE_SAMPLE_RATE));
  const offline = new OfflineAudioContext(1, targetLength, TRANSCRIBE_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;

  if (enhanceSpeech) {
    const processed = connectSpeechClarityChain(offline, source, TRANSCRIBE_SAMPLE_RATE);
    processed.connect(offline.destination);
  } else {
    source.connect(offline.destination);
  }

  source.start(0);
  const rendered = await offline.startRendering();
  const mono = new Float32Array(rendered.getChannelData(0));
  if (enhanceSpeech) {
    normalizeAudioChannelsPeak([mono], 0.92, 9);
  }
  return mono;
}

function computePeakAmplitude(samples: Float32Array): number {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > maxAbs) maxAbs = v;
  }
  return maxAbs;
}

/**
 * Finds the quietest pause/breath window near the target chunk boundary
 * so chunks split naturally between phrases instead of slicing mid-word.
 */
function findSilenceSplitSample(
  samples: Float32Array,
  startFrame: number,
  sampleRate: number
): number {
  const minEnd = startFrame + MIN_CHUNK_SEC * sampleRate;
  const maxEnd = Math.min(samples.length, startFrame + MAX_CHUNK_SEC * sampleRate);
  const targetEnd = Math.min(samples.length, startFrame + TARGET_CHUNK_SEC * sampleRate);

  if (samples.length - startFrame <= MAX_CHUNK_SEC * sampleRate) {
    return samples.length;
  }
  if (minEnd >= maxEnd) {
    return targetEnd;
  }

  const windowSamples = Math.round(0.16 * sampleRate); // 160ms pause detection window
  const stepSamples = Math.round(0.04 * sampleRate); // 40ms scan step
  const halfWin = Math.floor(windowSamples / 2);

  let bestFrame = targetEnd;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let center = minEnd; center <= maxEnd - halfWin; center += stepSamples) {
    const winStart = Math.max(startFrame, center - halfWin);
    const winEnd = Math.min(samples.length, center + halfWin);
    let sumSq = 0;
    for (let i = winStart; i < winEnd; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, winEnd - winStart));
    // Slight preference for staying close to target duration if equally silent
    const distanceRatio = Math.abs(center - targetEnd) / (10 * sampleRate);
    const score = rms + distanceRatio * 0.002;
    if (score < bestScore) {
      bestScore = score;
      bestFrame = center;
    }
  }

  return bestFrame;
}

export async function prepareMediaForTranscription(
  file: File,
  options?: PrepareMediaOptions
): Promise<PreparedMediaResult> {
  const enhanceSpeech = options?.enhanceSpeech ?? true;
  const isVideo = isVideoLikeFile(file);
  options?.onStage?.("decoding");
  const arrayBuffer = await file.arrayBuffer();

  try {
    const decoded = await decodeWithBrowserAudio(arrayBuffer);
    const totalDurationSec = decoded.duration;
    if (!Number.isFinite(totalDurationSec) || totalDurationSec <= 0.05) {
      throw new Error("EMPTY_AUDIO_TRACK");
    }

    options?.onStage?.("enhancing");
    const monoSamples = await renderTo16kMono(decoded, enhanceSpeech);

    options?.onStage?.("chunking");
    const candidateChunks: PreparedMediaChunk[] = [];
    let cursor = 0;

    while (cursor < monoSamples.length) {
      const endFrame = findSilenceSplitSample(
        monoSamples,
        cursor,
        TRANSCRIBE_SAMPLE_RATE
      );
      if (endFrame <= cursor) break;
      const slice = monoSamples.subarray(cursor, endFrame);
      if (slice.length > 0) {
        candidateChunks.push({
          audioBase64: encodeMonoSliceToWavBase64(slice, TRANSCRIBE_SAMPLE_RATE),
          mimeType: "audio/wav",
          startSec: cursor / TRANSCRIBE_SAMPLE_RATE,
          durationSec: slice.length / TRANSCRIBE_SAMPLE_RATE,
          // track peak separately below
        });
      }
      cursor = endFrame;
    }

    if (candidateChunks.length === 0) {
      throw new Error("EMPTY_AUDIO_TRACK");
    }

    // Drop strictly dead-air intermediate chunks when the file has other audible chunks
    let chunks = candidateChunks;
    if (candidateChunks.length > 1) {
      const nonSilent = candidateChunks.filter((chunk) => {
        const startFrame = Math.round(chunk.startSec * TRANSCRIBE_SAMPLE_RATE);
        const endFrame = Math.min(
          monoSamples.length,
          startFrame + Math.round(chunk.durationSec * TRANSCRIBE_SAMPLE_RATE)
        );
        return computePeakAmplitude(monoSamples.subarray(startFrame, endFrame)) >= 0.002;
      });
      if (nonSilent.length > 0) {
        chunks = nonSilent;
      }
    }

    return {
      chunks,
      totalDurationSec,
      extractedViaAudioTrack: true,
      isVideoFile: isVideo,
    };
  } catch (err) {
    if (err instanceof Error && err.message === "EMPTY_AUDIO_TRACK") {
      throw new Error("NO_AUDIO_TRACK");
    }

    if (file.size <= RAW_FALLBACK_MAX_BYTES) {
      return {
        chunks: [
          {
            audioBase64: uint8ArrayToBase64(new Uint8Array(arrayBuffer)),
            mimeType: inferMediaMime(file),
            startSec: 0,
            durationSec: 0,
          },
        ],
        totalDurationSec: 0,
        extractedViaAudioTrack: false,
        isVideoFile: isVideo,
      };
    }

    throw new Error("UNSUPPORTED_LARGE_MEDIA");
  }
}

export interface DecodedMono16kAudio {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
}

export async function extractEnhanced16kAudioSamples(
  file: File,
  enhanceSpeech = true
): Promise<DecodedMono16kAudio> {
  const arrayBuffer = await file.arrayBuffer();
  try {
    const decoded = await decodeWithBrowserAudio(arrayBuffer);
    const totalDurationSec = decoded.duration;
    if (!Number.isFinite(totalDurationSec) || totalDurationSec <= 0.05) {
      throw new Error("EMPTY_AUDIO_TRACK");
    }
    const samples = await renderTo16kMono(decoded, enhanceSpeech);
    return {
      samples,
      sampleRate: TRANSCRIBE_SAMPLE_RATE,
      durationSec: totalDurationSec,
    };
  } catch (err) {
    if (err instanceof Error && err.message === "EMPTY_AUDIO_TRACK") {
      throw new Error("NO_AUDIO_TRACK");
    }
    throw new Error("UNSUPPORTED_LARGE_MEDIA");
  }
}

export function measureMonoRangeEnergy(
  samples: Float32Array,
  sampleRate: number,
  startSec: number,
  endSec: number
): { rms: number; peak: number; hasSpeechEnergy: boolean } {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const endIdx = Math.min(samples.length, Math.ceil(endSec * sampleRate));
  if (endIdx <= startIdx) {
    return { rms: 0, peak: 0, hasSpeechEnergy: false };
  }

  let sumSq = 0;
  let peak = 0;
  let activeFrames = 0;
  const count = endIdx - startIdx;
  const step = count > 64000 ? 2 : 1;
  let sampled = 0;

  for (let i = startIdx; i < endIdx; i += step) {
    const s = samples[i] ?? 0;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
    if (abs >= 0.014) activeFrames += 1;
    sumSq += s * s;
    sampled += 1;
  }

  const rms = sampled > 0 ? Math.sqrt(sumSq / sampled) : 0;
  const activeRatio = sampled > 0 ? activeFrames / sampled : 0;
  const hasSpeechEnergy =
    peak >= 0.015 && (rms >= 0.0032 || activeRatio >= 0.015);

  return { rms, peak, hasSpeechEnergy };
}

export function sliceMonoAudioRangeToWavChunks(
  samples: Float32Array,
  sampleRate: number,
  startSec: number,
  endSec: number,
  maxWindowSec = 46
): PreparedMediaChunk[] {
  const safeStartIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const safeEndIdx = Math.min(samples.length, Math.ceil(endSec * sampleRate));
  if (safeEndIdx <= safeStartIdx + Math.round(0.15 * sampleRate)) {
    return [];
  }

  const maxFrames = Math.max(10 * sampleRate, Math.round(maxWindowSec * sampleRate));
  const chunks: PreparedMediaChunk[] = [];
  let cursor = safeStartIdx;

  while (cursor < safeEndIdx) {
    let chunkEnd = Math.min(safeEndIdx, cursor + maxFrames);
    if (chunkEnd < safeEndIdx) {
      // Find quietest pause near the boundary so words aren't clipped
      const scanFrom = Math.max(cursor + Math.round(sampleRate * 12), chunkEnd - Math.round(sampleRate * 6));
      const scanWin = Math.round(0.14 * sampleRate);
      const half = Math.floor(scanWin / 2);
      let bestPos = chunkEnd;
      let bestRms = Number.POSITIVE_INFINITY;
      for (let center = scanFrom; center <= chunkEnd - half; center += Math.round(0.04 * sampleRate)) {
        const wStart = Math.max(cursor, center - half);
        const wEnd = Math.min(safeEndIdx, center + half);
        let sq = 0;
        for (let k = wStart; k < wEnd; k++) {
          const v = samples[k];
          sq += v * v;
        }
        const rms = Math.sqrt(sq / Math.max(1, wEnd - wStart));
        if (rms < bestRms) {
          bestRms = rms;
          bestPos = center;
        }
      }
      chunkEnd = bestPos;
    }

    if (chunkEnd <= cursor) break;
    const slice = samples.subarray(cursor, chunkEnd);
    if (slice.length > 0) {
      chunks.push({
        audioBase64: encodeMonoSliceToWavBase64(slice, sampleRate),
        mimeType: "audio/wav",
        startSec: cursor / sampleRate,
        durationSec: slice.length / sampleRate,
      });
    }
    cursor = chunkEnd;
  }

  return chunks;
}

/**
 * Extracts clean audio track from any browser-decodable video or audio file as a WAV Blob.
 * Applies optional Speech Clarity DSP (rumble removal, vocal presence, leveling, peak normalization).
 */
export async function extractCleanAudioWavBlob(
  file: File,
  options?: ExtractAudioWavOptions
): Promise<{ blob: Blob; durationSec: number; sampleRate: number; channels: number }> {
  const enhanceSpeech = options?.enhanceSpeech ?? true;
  const arrayBuffer = await file.arrayBuffer();

  let decoded: AudioBuffer;
  try {
    decoded = await decodeWithBrowserAudio(arrayBuffer);
  } catch {
    throw new Error("UNSUPPORTED_LARGE_MEDIA");
  }

  const durationSec = decoded.duration;
  if (!Number.isFinite(durationSec) || durationSec <= 0.05) {
    throw new Error("NO_AUDIO_TRACK");
  }

  const targetChannels = options?.mono ? 1 : Math.min(2, Math.max(1, decoded.numberOfChannels));
  const targetSampleRate = Math.min(48000, Math.max(16000, decoded.sampleRate || 44100));

  if (!enhanceSpeech) {
    return {
      blob: encodeAudioBufferToWavBlob(decoded),
      durationSec,
      sampleRate: decoded.sampleRate,
      channels: Math.min(2, Math.max(1, decoded.numberOfChannels)),
    };
  }

  const targetLength = Math.max(1, Math.ceil(durationSec * targetSampleRate));
  const offline = new OfflineAudioContext(targetChannels, targetLength, targetSampleRate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  const processed = connectSpeechClarityChain(offline, source, targetSampleRate);
  processed.connect(offline.destination);
  source.start(0);

  const rendered = await offline.startRendering();
  const channelData: Float32Array[] = [];
  for (let c = 0; c < rendered.numberOfChannels; c++) {
    channelData.push(rendered.getChannelData(c));
  }
  normalizeAudioChannelsPeak(channelData, 0.94, 8);

  return {
    blob: encodeAudioBufferToWavBlob(rendered),
    durationSec,
    sampleRate: rendered.sampleRate,
    channels: rendered.numberOfChannels,
  };
}

export function formatMediaDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "00:00";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatSrtClock(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(
    secs
  ).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function buildSrtFromTranscriptSegments(
  segments: TranscribeSegment[],
  totalDurationSec?: number
): string {
  if (segments.length === 0) return "";
  return segments
    .map((seg, idx) => {
      const start = Math.max(0, seg.startSec);
      const nextStart = segments[idx + 1]?.startSec;
      const fallbackEnd =
        totalDurationSec && totalDurationSec > start
          ? Math.min(totalDurationSec, start + 5)
          : start + 4;
      const end =
        nextStart && nextStart > start
          ? nextStart
          : fallbackEnd > start
          ? fallbackEnd
          : start + 3;
      const line = seg.speaker ? `${seg.speaker}: ${seg.text}` : seg.text;
      return `${idx + 1}\n${formatSrtClock(start)} --> ${formatSrtClock(end)}\n${line}`;
    })
    .join("\n\n");
}

export function extractDualDialogueFromTranscript(rawText: string): {
  speaker1: string;
  speaker2: string;
} | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const speakersSeen: string[] = [];
  const buckets = new Map<string, string[]>();

  for (const line of lines) {
    const cleanedLine = line.replace(/^\[\d{1,2}:\d{2}(?::\d{2})?\]\s*/, "");
    const match = cleanedLine.match(/^([^:]{1,28}):\s*(.+)$/);
    if (!match) continue;
    const spk = match[1].trim();
    const content = match[2].trim();
    if (!content) continue;
    if (!buckets.has(spk)) {
      speakersSeen.push(spk);
      buckets.set(spk, []);
    }
    buckets.get(spk)!.push(content);
  }

  if (speakersSeen.length < 2) return null;
  const s1 = buckets.get(speakersSeen[0])?.join(" ") ?? "";
  const s2 = buckets.get(speakersSeen[1])?.join(" ") ?? "";
  if (!s1 || !s2) return null;

  return { speaker1: s1, speaker2: s2 };
}
