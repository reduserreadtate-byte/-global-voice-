// Audio extraction, downsampling, and WAV chunking helpers for transcription and high-accuracy video analysis.

export interface WavAudioChunk {
  index: number;
  offsetSec: number;
  durationSec: number;
  audioBase64: string;
  mimeType: string;
}

export interface PreparedMonoAudio {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
}

const TARGET_SAMPLE_RATE = 16000;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function encodePcm16MonoWavBytes(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): Uint8Array {
  const numSamples = samples.length;
  const bytesPerSample = 2;
  const dataSize = numSamples * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk length
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true); // 16-bit
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] || 0));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function encodePcm16MonoWavBase64(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): string {
  return uint8ArrayToBase64(encodePcm16MonoWavBytes(samples, sampleRate));
}

export function base64ToBlob(base64: string, mimeType = "audio/wav"): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function mixToMono(audioBuffer: AudioBuffer): Float32Array {
  const length = audioBuffer.length;
  const channels = audioBuffer.numberOfChannels;
  if (channels === 1) {
    return new Float32Array(audioBuffer.getChannelData(0));
  }
  const mono = new Float32Array(length);
  for (let ch = 0; ch < channels; ch += 1) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      mono[i] += data[i] / channels;
    }
  }
  return mono;
}

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

function enhanceSpeechClarity(samples: Float32Array): Float32Array {
  // Subtle DC removal + peak normalization for cleaner ASR without clipping
  let mean = 0;
  for (let i = 0; i < samples.length; i += 1) {
    mean += samples[i];
  }
  mean /= Math.max(1, samples.length);

  const out = new Float32Array(samples.length);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i] - mean;
    out[i] = v;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
  }

  if (peak > 0.005 && peak < 0.72) {
    const gain = Math.min(3.2, 0.86 / peak);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = Math.max(-0.98, Math.min(0.98, out[i] * gain));
    }
  }
  return out;
}

export async function extractEnhanced16kAudioSamples(
  file: Blob,
  onProgress?: (pct: number) => void
): Promise<PreparedMonoAudio> {
  onProgress?.(10);
  const arrayBuffer = await file.arrayBuffer();
  onProgress?.(35);

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Web Audio API is not supported in this browser.");
  }

  const audioCtx = new AudioCtx();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    onProgress?.(65);

    const mono = mixToMono(decoded);
    const resampled = resampleLinear(mono, decoded.sampleRate, TARGET_SAMPLE_RATE);
    const enhanced = enhanceSpeechClarity(resampled);
    onProgress?.(100);

    return {
      samples: enhanced,
      sampleRate: TARGET_SAMPLE_RATE,
      durationSec: enhanced.length / TARGET_SAMPLE_RATE,
    };
  } finally {
    await audioCtx.close().catch(() => undefined);
  }
}

export function measureMonoRangeEnergy(
  samples: Float32Array,
  sampleRate: number,
  startSec: number,
  endSec: number
): { peak: number; rms: number } {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const endIdx = Math.min(samples.length, Math.ceil(endSec * sampleRate));
  if (endIdx <= startIdx) return { peak: 0, rms: 0 };

  let peak = 0;
  let sumSq = 0;
  const count = endIdx - startIdx;
  for (let i = startIdx; i < endIdx; i += 1) {
    const v = samples[i];
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sumSq += v * v;
  }
  return { peak, rms: Math.sqrt(sumSq / count) };
}

export function sliceMonoAudioRangeToWavChunks(
  samples: Float32Array,
  sampleRate: number,
  startSec: number,
  endSec: number,
  chunkDurationSec = 32,
  overlapSec = 0.6
): WavAudioChunk[] {
  const totalSec = samples.length / sampleRate;
  const safeStart = Math.max(0, Math.min(totalSec, startSec));
  const safeEnd = Math.max(safeStart, Math.min(totalSec, endSec));
  const span = safeEnd - safeStart;
  if (span <= 0.15) return [];

  const chunks: WavAudioChunk[] = [];
  let cursor = safeStart;
  let idx = 0;
  while (cursor < safeEnd - 0.08) {
    const windowEnd = Math.min(safeEnd, cursor + chunkDurationSec);
    const sIdx = Math.max(0, Math.floor(cursor * sampleRate));
    const eIdx = Math.min(samples.length, Math.ceil(windowEnd * sampleRate));
    const slice = samples.subarray(sIdx, eIdx);
    const audioBase64 = encodePcm16MonoWavBase64(slice, sampleRate);
    chunks.push({
      index: idx,
      offsetSec: cursor,
      durationSec: Math.max(0.1, (eIdx - sIdx) / sampleRate),
      audioBase64,
      mimeType: "audio/wav",
    });
    idx += 1;
    if (windowEnd >= safeEnd - 0.05) break;
    cursor = Math.max(cursor + 1, windowEnd - overlapSec);
  }
  return chunks;
}

export async function prepareMediaForTranscription(
  file: File,
  chunkDurationSec = 45,
  onProgress?: (pct: number) => void
): Promise<{ chunks: WavAudioChunk[]; totalDurationSec: number }> {
  const prepared = await extractEnhanced16kAudioSamples(file, onProgress);
  const chunks = sliceMonoAudioRangeToWavChunks(
    prepared.samples,
    prepared.sampleRate,
    0,
    prepared.durationSec,
    chunkDurationSec,
    0.75
  );
  return {
    chunks,
    totalDurationSec: prepared.durationSec,
  };
}
