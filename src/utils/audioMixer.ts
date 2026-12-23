import type { AcousticSpaceId, BuiltInMusicId } from "../data/studioPresets";
import {
  base64ToUint8Array,
  encodeAudioBufferToWavBase64,
} from "./wavUtils";

interface ProgressionSpec {
  stepDurationSec: number;
  padFilterHz: number;
  chords: number[][];
  melody: number[];
}

const BUILTIN_SCORES: Record<
  Exclude<BuiltInMusicId, "none" | "custom">,
  ProgressionSpec
> = {
  sad: {
    stepDurationSec: 4.0,
    padFilterHz: 520,
    chords: [
      [146.83, 220.0, 261.63, 349.23],
      [116.54, 174.61, 233.08, 293.66],
      [98.0, 146.83, 196.0, 233.08],
      [110.0, 164.81, 220.0, 261.63],
    ],
    melody: [587.33, 523.25, 440.0, 349.23, 392.0, 440.0, 329.63, 293.66],
  },
  touching: {
    stepDurationSec: 3.5,
    padFilterHz: 780,
    chords: [
      [130.81, 196.0, 261.63, 329.63],
      [123.47, 196.0, 246.94, 293.66],
      [110.0, 164.81, 220.0, 261.63],
      [87.31, 174.61, 220.0, 261.63],
    ],
    melody: [523.25, 659.25, 587.33, 493.88, 440.0, 523.25, 440.0, 349.23],
  },
  documentary: {
    stepDurationSec: 3.2,
    padFilterHz: 640,
    chords: [
      [82.41, 164.81, 246.94, 329.63],
      [65.41, 130.81, 196.0, 261.63],
      [73.42, 146.83, 220.0, 293.66],
      [61.74, 123.47, 185.0, 246.94],
    ],
    melody: [329.63, 392.0, 493.88, 392.0, 440.0, 369.99, 329.63, 293.66],
  },
  calm: {
    stepDurationSec: 4.5,
    padFilterHz: 560,
    chords: [
      [87.31, 174.61, 220.0, 261.63],
      [73.42, 146.83, 220.0, 261.63],
      [116.54, 174.61, 233.08, 293.66],
      [130.81, 174.61, 196.0, 261.63],
    ],
    melody: [523.25, 440.0, 349.23, 440.0, 587.33, 523.25, 392.0, 349.23],
  },
};

function createAudioContext(sampleRate?: number): AudioContext {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  return sampleRate ? new Ctx({ sampleRate }) : new Ctx();
}

export async function decodeUploadedAudioFile(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const ctx = createAudioContext();
  try {
    return await ctx.decodeAudioData(arrayBuffer);
  } finally {
    await ctx.close();
  }
}

export async function renderBuiltInMusicBuffer(
  musicId: Exclude<BuiltInMusicId, "none" | "custom">,
  durationSec: number,
  sampleRate = 24000
): Promise<AudioBuffer> {
  const spec = BUILTIN_SCORES[musicId];
  const totalSamples = Math.max(sampleRate, Math.ceil(durationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.85;

  const masterFilter = offline.createBiquadFilter();
  masterFilter.type = "lowpass";
  masterFilter.frequency.value = spec.padFilterHz;
  masterFilter.Q.value = 0.7;

  masterFilter.connect(master);
  master.connect(offline.destination);

  const loopDuration = spec.chords.length * spec.stepDurationSec;
  const numCycles = Math.ceil(durationSec / loopDuration);

  for (let cycle = 0; cycle < numCycles; cycle++) {
    for (let chordIdx = 0; chordIdx < spec.chords.length; chordIdx++) {
      const startTime = cycle * loopDuration + chordIdx * spec.stepDurationSec;
      if (startTime >= durationSec) break;
      const noteEnd = Math.min(durationSec, startTime + spec.stepDurationSec + 0.35);

      const chord = spec.chords[chordIdx];
      chord.forEach((freq, voiceIdx) => {
        const osc = offline.createOscillator();
        const gain = offline.createGain();
        const panner = offline.createStereoPanner();

        osc.type = voiceIdx === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, startTime);
        osc.detune.setValueAtTime((voiceIdx - 1.5) * 4, startTime);
        panner.pan.setValueAtTime((voiceIdx - 1.5) * 0.25, startTime);

        const peak = voiceIdx === 0 ? 0.22 : 0.11;
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(peak, startTime + 0.65);
        gain.gain.setValueAtTime(peak, Math.max(startTime + 0.7, noteEnd - 0.8));
        gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

        osc.connect(gain);
        gain.connect(panner);
        panner.connect(masterFilter);

        osc.start(startTime);
        osc.stop(noteEnd + 0.05);
      });

      for (let sub = 0; sub < 2; sub++) {
        const pluckTime = startTime + sub * (spec.stepDurationSec / 2);
        if (pluckTime >= durationSec) break;

        const melodyFreq =
          spec.melody[(chordIdx * 2 + sub) % spec.melody.length];
        const pluckOsc = offline.createOscillator();
        const pluckGain = offline.createGain();
        const pluckFilter = offline.createBiquadFilter();

        pluckOsc.type = "sine";
        pluckOsc.frequency.setValueAtTime(melodyFreq, pluckTime);

        pluckFilter.type = "lowpass";
        pluckFilter.frequency.setValueAtTime(1400, pluckTime);

        const pluckEnd = Math.min(durationSec, pluckTime + 2.2);
        pluckGain.gain.setValueAtTime(0.0001, pluckTime);
        pluckGain.gain.linearRampToValueAtTime(0.14, pluckTime + 0.04);
        pluckGain.gain.exponentialRampToValueAtTime(0.0001, pluckEnd);

        pluckOsc.connect(pluckFilter);
        pluckFilter.connect(pluckGain);
        pluckGain.connect(master);

        pluckOsc.start(pluckTime);
        pluckOsc.stop(pluckEnd + 0.05);
      }
    }
  }

  return await offline.startRendering();
}

export async function generateMusicPreviewWavBase64(params: {
  musicId: Exclude<BuiltInMusicId, "none">;
  customBuffer?: AudioBuffer | null;
  volumePercent: number;
}): Promise<string> {
  const previewDuration = 10;
  const sampleRate = params.customBuffer?.sampleRate ?? 24000;

  let sourceBuffer: AudioBuffer;
  if (params.musicId === "custom") {
    if (!params.customBuffer) {
      throw new Error("No custom audio file uploaded.");
    }
    sourceBuffer = params.customBuffer;
  } else {
    sourceBuffer = await renderBuiltInMusicBuffer(
      params.musicId,
      previewDuration,
      sampleRate
    );
  }

  const outLen = Math.min(
    sourceBuffer.length,
    Math.ceil(previewDuration * sourceBuffer.sampleRate)
  );
  const offline = new OfflineAudioContext(
    Math.min(2, sourceBuffer.numberOfChannels),
    outLen,
    sourceBuffer.sampleRate
  );

  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;

  const gain = offline.createGain();
  const vol = Math.max(0.05, Math.min(1, params.volumePercent / 100));
  const durSec = outLen / sourceBuffer.sampleRate;
  gain.gain.setValueAtTime(0.001, 0);
  gain.gain.linearRampToValueAtTime(vol, 0.5);
  gain.gain.setValueAtTime(vol, Math.max(0.6, durSec - 1.2));
  gain.gain.linearRampToValueAtTime(0.001, durSec);

  src.connect(gain);
  gain.connect(offline.destination);
  src.start(0);

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWavBase64(rendered);
}

/**
 * Computes whether speech is active in 120ms windows so background music
 * gently ducks under spoken phrases and swells softly during dramatic pauses.
 */
function applyAutoDuckingEnvelope(
  gainParam: AudioParam,
  voiceBuffer: AudioBuffer,
  voiceStartOffsetSec: number,
  totalDurationSec: number,
  baseTargetGain: number,
  outroTailSec: number
) {
  const channelData = voiceBuffer.getChannelData(0);
  const sr = voiceBuffer.sampleRate;
  const windowSec = 0.12;
  const windowSamples = Math.max(1, Math.floor(sr * windowSec));
  const numWindows = Math.ceil(channelData.length / windowSamples);

  const speechThreshold = 0.014;
  const duckedGain = Math.max(0.001, baseTargetGain * 0.58);
  const swellGain = Math.min(0.85, baseTargetGain * 1.18);

  gainParam.setValueAtTime(0.0001, 0);
  gainParam.linearRampToValueAtTime(
    swellGain,
    Math.min(0.5, voiceStartOffsetSec + 0.25)
  );

  let prevState: "speech" | "pause" | null = null;
  for (let w = 0; w < numWindows; w++) {
    const startSample = w * windowSamples;
    const endSample = Math.min(channelData.length, startSample + windowSamples);
    let sumSq = 0;
    for (let i = startSample; i < endSample; i += 4) {
      const s = channelData[i];
      sumSq += s * s;
    }
    const count = Math.max(1, Math.ceil((endSample - startSample) / 4));
    const rms = Math.sqrt(sumSq / count);
    const state: "speech" | "pause" = rms >= speechThreshold ? "speech" : "pause";

    if (state !== prevState) {
      const timeSec = voiceStartOffsetSec + w * windowSec;
      if (timeSec < totalDurationSec - outroTailSec) {
        gainParam.setTargetAtTime(
          state === "speech" ? duckedGain : swellGain,
          timeSec,
          state === "speech" ? 0.08 : 0.22
        );
      }
      prevState = state;
    }
  }

  const fadeOutStart = Math.max(
    voiceStartOffsetSec + 0.2,
    totalDurationSec - outroTailSec
  );
  gainParam.setTargetAtTime(swellGain, fadeOutStart - 0.15, 0.15);
  gainParam.linearRampToValueAtTime(0.0001, totalDurationSec);
}

function createImpulseBuffer(
  context: BaseAudioContext,
  durationSec: number,
  decay: number
): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = context.createBuffer(2, length, sampleRate);
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      // Skip initial 12ms pre-delay for cleaner vocal clarity
      data[i] = i < sampleRate * 0.012 ? 0 : nextRand() * env;
    }
  }
  return impulse;
}

export async function mixVoiceWithBackgroundMusic(params: {
  voiceBase64: string;
  musicId: BuiltInMusicId;
  customMusicBuffer?: AudioBuffer | null;
  musicVolumePercent: number;
  musicIntroSec?: number;
  autoDucking?: boolean;
  voiceMastering?: boolean;
  acousticSpace?: AcousticSpaceId;
}): Promise<string> {
  const hasMusic =
    params.musicId !== "none" &&
    params.musicVolumePercent > 0 &&
    (params.musicId !== "custom" || Boolean(params.customMusicBuffer));
  const useMastering = Boolean(params.voiceMastering);
  const space: AcousticSpaceId = params.acousticSpace ?? "dry";

  if (!hasMusic && !useMastering && space === "dry") {
    return params.voiceBase64;
  }

  const voiceBytes = base64ToUint8Array(params.voiceBase64);
  const tempCtx = createAudioContext();
  let voiceBuffer: AudioBuffer;
  try {
    voiceBuffer = await tempCtx.decodeAudioData(
      voiceBytes.buffer.slice(0) as ArrayBuffer
    );
  } finally {
    await tempCtx.close();
  }

  const sampleRate = voiceBuffer.sampleRate;
  const requestedLeadIn = Number.isFinite(params.musicIntroSec)
    ? Math.max(0, Math.min(5, params.musicIntroSec ?? 0))
    : 0;
  const voiceStartOffsetSec = hasMusic
    ? Math.max(0.2, requestedLeadIn)
    : 0.03;
  const outroTailSec = hasMusic
    ? 1.6
    : space === "hall"
    ? 1.0
    : space === "studio"
    ? 0.45
    : 0.1;
  const totalDurationSec = voiceStartOffsetSec + voiceBuffer.duration + outroTailSec;
  const totalFrames = Math.ceil(totalDurationSec * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 3;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.08;
  limiter.connect(offline.destination);

  const voiceSrc = offline.createBufferSource();
  voiceSrc.buffer = voiceBuffer;

  let voiceHead: AudioNode = voiceSrc;

  if (useMastering) {
    const highpass = offline.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 85;
    highpass.Q.value = 0.7;

    const warmth = offline.createBiquadFilter();
    warmth.type = "lowshelf";
    warmth.frequency.value = 210;
    warmth.gain.value = 1.4;

    const presence = offline.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 3100;
    presence.Q.value = 1.0;
    presence.gain.value = 2.4;

    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -19;
    compressor.knee.value = 10;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.16;

    const makeup = offline.createGain();
    makeup.gain.value = 1.2;

    voiceHead.connect(highpass);
    highpass.connect(warmth);
    warmth.connect(presence);
    presence.connect(compressor);
    compressor.connect(makeup);
    voiceHead = makeup;
  }

  const dryVoiceGain = offline.createGain();
  dryVoiceGain.gain.value = 1.0;
  voiceHead.connect(dryVoiceGain);
  dryVoiceGain.connect(limiter);

  if (space !== "dry") {
    const convolver = offline.createConvolver();
    convolver.buffer = createImpulseBuffer(
      offline,
      space === "hall" ? 1.25 : 0.42,
      space === "hall" ? 2.6 : 3.6
    );

    const reverbTone = offline.createBiquadFilter();
    reverbTone.type = "lowpass";
    reverbTone.frequency.value = space === "hall" ? 2800 : 3600;

    const wetGain = offline.createGain();
    wetGain.gain.value = space === "hall" ? 0.22 : 0.13;

    voiceHead.connect(convolver);
    convolver.connect(reverbTone);
    reverbTone.connect(wetGain);
    wetGain.connect(limiter);
  }

  voiceSrc.start(voiceStartOffsetSec);

  if (hasMusic) {
    let musicBuffer: AudioBuffer;
    if (params.musicId === "custom" && params.customMusicBuffer) {
      musicBuffer = params.customMusicBuffer;
    } else {
      musicBuffer = await renderBuiltInMusicBuffer(
        params.musicId as Exclude<BuiltInMusicId, "none" | "custom">,
        totalDurationSec,
        sampleRate
      );
    }

    const musicSrc = offline.createBufferSource();
    musicSrc.buffer = musicBuffer;
    musicSrc.loop = true;

    const musicGain = offline.createGain();
    const targetGain = Math.max(
      0,
      Math.min(1, (params.musicVolumePercent / 100) * 0.55)
    );

    if (params.autoDucking !== false) {
      applyAutoDuckingEnvelope(
        musicGain.gain,
        voiceBuffer,
        voiceStartOffsetSec,
        totalDurationSec,
        targetGain,
        outroTailSec
      );
    } else {
      musicGain.gain.setValueAtTime(0.0001, 0);
      musicGain.gain.linearRampToValueAtTime(
        targetGain,
        Math.min(0.9, totalDurationSec * 0.25)
      );
      musicGain.gain.setValueAtTime(
        targetGain,
        Math.max(0.95, totalDurationSec - outroTailSec)
      );
      musicGain.gain.linearRampToValueAtTime(0.0001, totalDurationSec);
    }

    musicSrc.connect(musicGain);
    musicGain.connect(limiter);
    musicSrc.start(0);
    musicSrc.stop(totalDurationSec);
  }

  const mixedBuffer = await offline.startRendering();
  return encodeAudioBufferToWavBase64(mixedBuffer);
}
