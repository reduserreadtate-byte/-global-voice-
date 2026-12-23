export type ScriptSegment =
  | { type: "speech"; text: string }
  | { type: "silence"; durationSec: number };

export type AssemblySegment =
  | { type: "wav"; base64: string }
  | { type: "silence"; durationSec: number };

const PAUSE_TOKEN_REGEX = /\[pause\s*:\s*(\d+(?:\.\d+)?)\s*s?\]/gi;

export function splitTextIntoChunks(rawText: string, maxChunkChars = 3400): string[] {
  const text = rawText.trim();
  if (!text) return [];
  if (text.length <= maxChunkChars) return [text];

  const paragraphs = text.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  const pushChunk = (piece: string) => {
    const clean = piece.trim();
    if (clean) chunks.push(clean);
  };

  for (const para of paragraphs) {
    if (current && current.length + 1 + para.length <= maxChunkChars) {
      current = `${current}\n${para}`;
      continue;
    }

    if (current) {
      pushChunk(current);
      current = "";
    }

    if (para.length <= maxChunkChars) {
      current = para;
      continue;
    }

    const sentences = para.match(/[^.!?؟۔。\n]+[.!?؟۔。\n]*/g) ?? [para];
    for (const sentence of sentences) {
      const s = sentence.trim();
      if (!s) continue;

      if (current && current.length + 1 + s.length <= maxChunkChars) {
        current = `${current} ${s}`;
        continue;
      }

      if (current) {
        pushChunk(current);
        current = "";
      }

      if (s.length <= maxChunkChars) {
        current = s;
        continue;
      }

      const words = s.split(/\s+/);
      for (const word of words) {
        if (!word) continue;
        if (current && current.length + 1 + word.length <= maxChunkChars) {
          current = `${current} ${word}`;
        } else {
          if (current) pushChunk(current);
          if (word.length <= maxChunkChars) {
            current = word;
          } else {
            for (let i = 0; i < word.length; i += maxChunkChars) {
              pushChunk(word.slice(i, i + maxChunkChars));
            }
            current = "";
          }
        }
      }
    }
  }

  if (current) {
    pushChunk(current);
  }

  return chunks;
}

export function parseScriptWithPauses(
  rawText: string,
  maxChunkChars = 3400
): ScriptSegment[] {
  const segments: ScriptSegment[] = [];
  let lastIndex = 0;

  PAUSE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = PAUSE_TOKEN_REGEX.exec(rawText)) !== null) {
    const before = rawText.slice(lastIndex, match.index).trim();
    if (before) {
      for (const chunk of splitTextIntoChunks(before, maxChunkChars)) {
        segments.push({ type: "speech", text: chunk });
      }
    }

    const sec = Number.parseFloat(match[1]);
    if (Number.isFinite(sec) && sec > 0) {
      const clamped = Math.min(30, Math.max(0.1, sec));
      const prev = segments[segments.length - 1];
      if (prev && prev.type === "silence") {
        prev.durationSec = Math.min(30, prev.durationSec + clamped);
      } else {
        segments.push({ type: "silence", durationSec: clamped });
      }
    }

    lastIndex = match.index + match[0].length;
  }

  const tail = rawText.slice(lastIndex).trim();
  if (tail) {
    for (const chunk of splitTextIntoChunks(tail, maxChunkChars)) {
      segments.push({ type: "speech", text: chunk });
    }
  }

  return segments;
}

export function stripPauseTokens(rawText: string): string {
  return rawText.replace(PAUSE_TOKEN_REGEX, " ").replace(/\s+/g, " ").trim();
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const sliceSize = 0x4000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const sub = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    parts.push(String.fromCharCode.apply(null, sub as unknown as number[]));
  }
  return btoa(parts.join(""));
}

export function base64WavToBlob(base64: string): Blob {
  const bytes = base64ToUint8Array(base64);
  return new Blob([bytes.buffer as ArrayBuffer], { type: "audio/wav" });
}

interface ParsedWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcmBytes: Uint8Array;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

export function parseWavBytes(bytes: Uint8Array): ParsedWav {
  const fallback: ParsedWav = {
    sampleRate: 24000,
    numChannels: 1,
    bitsPerSample: 16,
    pcmBytes: bytes.length > 44 ? bytes.subarray(44) : bytes,
  };

  if (bytes.length < 44) return fallback;
  if (readAscii(bytes, 0, 4) !== "RIFF" || readAscii(bytes, 8, 4) !== "WAVE") {
    return fallback;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataSize = bytes.length - 44;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const payloadOffset = offset + 8;

    if (chunkId === "fmt " && payloadOffset + 16 <= bytes.length) {
      numChannels = view.getUint16(payloadOffset + 2, true);
      sampleRate = view.getUint32(payloadOffset + 4, true);
      bitsPerSample = view.getUint16(payloadOffset + 14, true);
    } else if (chunkId === "data") {
      dataOffset = payloadOffset;
      dataSize = Math.min(chunkSize, bytes.length - payloadOffset);
      break;
    }

    offset = payloadOffset + chunkSize + (chunkSize % 2);
  }

  return {
    sampleRate,
    numChannels,
    bitsPerSample,
    pcmBytes: bytes.subarray(dataOffset, dataOffset + dataSize),
  };
}

function writeWavHeader(
  output: Uint8Array,
  sampleRate: number,
  numChannels: number,
  bitsPerSample: number,
  totalPcmLength: number
) {
  const view = new DataView(output.buffer);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      output[offset + i] = str.charCodeAt(i);
    }
  };

  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + totalPcmLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, "data");
  view.setUint32(40, totalPcmLength, true);
}

export function assembleSpeechAndSilenceWav(segments: AssemblySegment[]): string {
  const wavOnly = segments.filter(
    (s): s is { type: "wav"; base64: string } => s.type === "wav"
  );
  if (wavOnly.length === 0) return "";

  if (segments.length === 1 && segments[0].type === "wav") {
    return segments[0].base64;
  }

  const firstParsed = parseWavBytes(base64ToUint8Array(wavOnly[0].base64));
  const { sampleRate, numChannels, bitsPerSample } = firstParsed;
  const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
  const blockAlign = numChannels * bytesPerSample;

  const payloads: Uint8Array[] = [];
  for (const seg of segments) {
    if (seg.type === "wav") {
      payloads.push(parseWavBytes(base64ToUint8Array(seg.base64)).pcmBytes);
    } else {
      const sampleCount = Math.max(1, Math.round(seg.durationSec * sampleRate));
      payloads.push(new Uint8Array(sampleCount * blockAlign));
    }
  }

  const totalPcmLength = payloads.reduce((sum, p) => sum + p.length, 0);
  const output = new Uint8Array(44 + totalPcmLength);
  writeWavHeader(output, sampleRate, numChannels, bitsPerSample, totalPcmLength);

  let cursor = 44;
  for (const payload of payloads) {
    output.set(payload, cursor);
    cursor += payload.length;
  }

  return uint8ArrayToBase64(output);
}

export function encodeAudioBufferToWavBase64(buffer: AudioBuffer): string {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const bitsPerSample = 16;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const numFrames = buffer.length;
  const totalPcmLength = numFrames * blockAlign;

  const output = new Uint8Array(44 + totalPcmLength);
  writeWavHeader(output, sampleRate, numChannels, bitsPerSample, totalPcmLength);

  const view = new DataView(output.buffer);
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i] ?? 0));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, Math.round(int16), true);
      offset += 2;
    }
  }

  return uint8ArrayToBase64(output);
}

export function extractWaveformPeaks(base64: string, barCount = 60): number[] {
  try {
    const bytes = base64ToUint8Array(base64);
    const { pcmBytes, numChannels, bitsPerSample } = parseWavBytes(bytes);
    const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
    const blockAlign = bytesPerSample * numChannels;
    const totalFrames = Math.floor(pcmBytes.length / blockAlign);
    if (totalFrames <= 0) return Array.from({ length: barCount }, () => 0.2);

    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
    const step = Math.max(1, Math.floor(totalFrames / barCount));
    const peaks: number[] = [];

    for (let b = 0; b < barCount; b++) {
      const startIdx = b * step;
      const endIdx = Math.min(totalFrames, startIdx + step);
      let maxVal = 0;
      const innerStep = Math.max(1, Math.floor((endIdx - startIdx) / 24));
      for (let s = startIdx; s < endIdx; s += innerStep) {
        const offset = s * blockAlign;
        if (bytesPerSample === 2 && offset + 1 < pcmBytes.length) {
          const val = Math.abs(view.getInt16(offset, true)) / 32768;
          if (val > maxVal) maxVal = val;
        }
      }
      peaks.push(Math.max(0.1, Math.min(1, maxVal)));
    }
    return peaks;
  } catch {
    return Array.from({ length: barCount }, () => 0.25);
  }
}

function formatSrtTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(
    2,
    "0"
  )}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function generateSrtFromScript(params: {
  text: string;
  speaker2Text?: string;
  mode: "single" | "dialogue";
  totalDurationSec: number;
  introOffsetSec?: number;
}): string {
  const introOffset = Math.max(0, Math.min(5, params.introOffsetSec ?? 0));
  const duration = Math.max(1, params.totalDurationSec);
  const effectiveDuration = Math.max(0.8, duration - introOffset);
  const stripCues = (str: string) =>
    str
      .replace(/<\s*(breath|laugh|gasp|sigh)\s*>/gi, " ")
      .replace(/\|[^|\n]+\|/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  if (params.mode === "dialogue") {
    const line1 = stripCues(stripPauseTokens(params.text));
    const line2 = stripCues(stripPauseTokens(params.speaker2Text ?? ""));
    const entries = [line1, line2].filter(Boolean);
    if (entries.length === 0) return "";
    const totalChars = entries.reduce((sum, item) => sum + item.length, 0) || 1;
    let cursor = introOffset;
    return entries
      .map((entry, idx) => {
        const segDur = (entry.length / totalChars) * effectiveDuration;
        const start = cursor;
        const end = idx === entries.length - 1 ? duration : cursor + segDur;
        cursor = end;
        return `${idx + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(
          end
        )}\n${entry}`;
      })
      .join("\n\n");
  }

  const parsed = parseScriptWithPauses(params.text, 25000);
  let totalSilenceSec = 0;
  const captionUnits: Array<
    { type: "silence"; sec: number } | { type: "caption"; text: string }
  > = [];

  for (const seg of parsed) {
    if (seg.type === "silence") {
      totalSilenceSec += seg.durationSec;
      captionUnits.push({ type: "silence", sec: seg.durationSec });
    } else {
      const cleaned = stripCues(seg.text);
      if (!cleaned) continue;
      const sentences = cleaned
        .split(/(?<=[.!?؟۔。\n])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const pieces = sentences.length > 0 ? sentences : [cleaned];
      for (const piece of pieces) {
        captionUnits.push({ type: "caption", text: piece });
      }
    }
  }

  const captionOnly = captionUnits.filter(
    (u): u is { type: "caption"; text: string } => u.type === "caption"
  );
  if (captionOnly.length === 0) return "";

  const totalChars =
    captionOnly.reduce((sum, c) => sum + Math.max(1, c.text.length), 0) || 1;
  const effectiveSilence = Math.min(totalSilenceSec, effectiveDuration * 0.7);
  const speechBudget = Math.max(0.5, effectiveDuration - effectiveSilence);
  const silenceScale =
    totalSilenceSec > 0 ? effectiveSilence / totalSilenceSec : 1;

  let cursor = introOffset;
  let index = 1;
  const blocks: string[] = [];

  for (const unit of captionUnits) {
    if (unit.type === "silence") {
      cursor += unit.sec * silenceScale;
    } else {
      const segDur =
        (Math.max(1, unit.text.length) / totalChars) * speechBudget;
      const start = cursor;
      const end = Math.min(duration, start + segDur);
      cursor = end;
      blocks.push(
        `${index}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${
          unit.text
        }`
      );
      index += 1;
    }
  }

  return blocks.join("\n\n");
}
