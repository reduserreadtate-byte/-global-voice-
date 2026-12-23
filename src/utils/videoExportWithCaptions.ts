import { demuxMp4Video, type Mp4VideoTrack } from "./mp4Demux";
import { decodeMp4Frames } from "./mp4Decode";
import {
  ArrayBufferTarget as Mp4ArrayBufferTarget,
  Muxer as Mp4Muxer,
} from "mp4-muxer";
import {
  ArrayBufferTarget as WebmArrayBufferTarget,
  Muxer as WebmMuxer,
} from "webm-muxer";
import type { VideoTranslatedSegment } from "../services/geminiService";
import {
  detectTextDirection,
  resolveSmartTrackingState,
  sanitizeCaptionForTargetLanguage,
} from "./videoLiveAudio";

export type CaptionOverlayStyle = "box" | "cinema" | "outline";
export type CaptionFontSize = "sm" | "md" | "lg";
export type CaptionOverlayPosition = "bottom" | "top";

export interface ExportVideoWithCaptionsOptions {
  videoSrc: string;
  isRemoteUrl?: boolean;
  sourceBlob?: Blob;
  sourceFileSizeBytes?: number;
  fileNameBase?: string;
  segments: VideoTranslatedSegment[];
  targetLanguageLabel: string;
  detectedSourceLanguage: string;
  overlayPosition: CaptionOverlayPosition;
  captionFontSize: CaptionFontSize;
  captionStyle: CaptionOverlayStyle;
  wordFollow: boolean;
  showOriginalText: boolean;
  allowArabicScript: boolean;
  preserveExactText?: boolean;
  syncOffsetSec: number;
  signal?: AbortSignal;
  onProgress?: (progress: {
    percent: number;
    currentSec: number;
    durationSec: number;
  }) => void;
}

export interface ExportVideoWithCaptionsResult {
  blob: Blob;
  mimeType: string;
  extension: "mp4" | "webm";
  fileName: string;
  width: number;
  height: number;
}

type VideoFrameCallbackMetadata = {
  presentationTime: number;
  expectedDisplayTime: number;
  width: number;
  height: number;
  mediaTime: number;
  presentedFrames: number;
};

type VideoFrameCallbackHandle = number;
type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: VideoFrameCallbackMetadata) => void
  ) => VideoFrameCallbackHandle;
  cancelVideoFrameCallback?: (handle: VideoFrameCallbackHandle) => void;
};

function computeHighFidelityVideoBitrate(
  width: number,
  height: number,
  durationSec: number,
  sourceFileSizeBytes?: number
): number {
  const pixels = width * height;
  let floorBps = 4_500_000;
  let ceilingBps = 20_000_000;
  if (pixels >= 3840 * 2160) {
    floorBps = 22_000_000;
    ceilingBps = 60_000_000;
  } else if (pixels >= 2560 * 1440) {
    floorBps = 14_000_000;
    ceilingBps = 36_000_000;
  } else if (pixels >= 1920 * 1080) {
    floorBps = 9_000_000;
    ceilingBps = 28_000_000;
  } else if (pixels >= 1280 * 720) {
    floorBps = 6_000_000;
    ceilingBps = 18_000_000;
  }

  let sourceScaledBps = 0;
  if (sourceFileSizeBytes && sourceFileSizeBytes > 0 && durationSec > 0.5) {
    const sourceTotalBps = (sourceFileSizeBytes * 8) / durationSec;
    // Headroom for re-encoding (sources may use a more efficient codec such as HEVC/AV1)
    sourceScaledBps = Math.round(sourceTotalBps * 1.6);
  }

  return Math.min(ceilingBps, Math.max(floorBps, sourceScaledBps));
}

function buildExportFileName(
  fileNameBase: string | undefined,
  extension: "mp4" | "webm"
): string {
  const cleanBase =
    (fileNameBase || "translated-video")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "translated-video";
  return `${cleanBase}-subtitled.${extension}`;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) continue;
    const words = clean.split(/\s+/);
    let current = "";

    for (const word of words) {
      if (ctx.measureText(word).width > maxWidth) {
        if (current) {
          lines.push(current);
          current = "";
        }
        let slice = "";
        for (const ch of word) {
          const nextSlice = slice + ch;
          if (slice && ctx.measureText(nextSlice).width > maxWidth) {
            lines.push(slice);
            slice = ch;
          } else {
            slice = nextSlice;
          }
        }
        current = slice;
        continue;
      }

      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

interface CachedCaptionLayer {
  drawAtTime: (
    targetCtx: CanvasRenderingContext2D,
    currentTimeSec: number
  ) => void;
}

/**
 * Caches the rendered caption box on a compact transparent offscreen canvas
 * so each video frame only pays a single fast drawImage blit (<0.2ms) instead
 * of repeated text shaping/wrapping on every frame.
 */
function createCachedCaptionRenderer(
  canvasWidth: number,
  canvasHeight: number,
  options: ExportVideoWithCaptionsOptions
): CachedCaptionLayer {
  const boxCanvas = document.createElement("canvas");
  const boxCtx = boxCanvas.getContext("2d");

  let lastBitmapKey = "";
  let cachedBoxX = 0;
  let cachedBoxY = 0;
  let cachedDrawX = 0;
  let cachedDrawY = 0;
  let cachedBoxW = 0;
  let cachedBoxH = 0;
  let cachedCornerRadius = 0;
  let cachedCaptionDir: "rtl" | "ltr" = "ltr";
  let hasCachedBitmap = false;

  let lastLayoutId = "";
  let cachedLayout: {
    mainText: string;
    mainLines: string[];
    origLines: string[];
    captionDir: "rtl" | "ltr";
    origDir: "rtl" | "ltr";
    boxWidth: number;
    boxHeight: number;
    boxX: number;
    boxY: number;
    cornerRadius: number;
    gapBetween: number;
  } | null = null;

  const fontStack =
    '"IBM Plex Sans Arabic", "Plus Jakarta Sans", "Segoe UI", Tahoma, Arial, sans-serif';

  const shortSide = Math.min(canvasWidth, canvasHeight);
  const scale = Math.max(0.55, Math.min(3.2, shortSide / 720));
  const mainFontPx = Math.round(
    (options.captionFontSize === "sm"
      ? 24
      : options.captionFontSize === "md"
      ? 30
      : 36) * scale
  );
  const origFontPx = Math.round(mainFontPx * 0.66);
  const lineHeightMain = Math.round(mainFontPx * 1.36);
  const lineHeightOrig = Math.round(origFontPx * 1.32);

  const maxBoxWidth = Math.round(canvasWidth * 0.88);
  const padX = Math.round(24 * scale);
  const padY = Math.round(14 * scale);
  const maxTextWidth = maxBoxWidth - padX * 2;
  const strokePad = options.captionStyle === "outline" ? Math.ceil(8 * scale) : 4;

  const drawProgressHairline = (
    targetCtx: CanvasRenderingContext2D,
    barPct: number
  ) => {
    if (barPct <= 0 || options.captionStyle === "outline" || cachedBoxW <= 0) {
      return;
    }
    const barH = Math.max(2, Math.round(3 * scale));
    targetCtx.save();
    drawRoundedRectPath(
      targetCtx,
      cachedBoxX,
      cachedBoxY,
      cachedBoxW,
      cachedBoxH,
      cachedCornerRadius
    );
    targetCtx.clip();
    targetCtx.fillStyle = "rgba(255, 255, 255, 0.12)";
    targetCtx.fillRect(
      cachedBoxX,
      cachedBoxY + cachedBoxH - barH,
      cachedBoxW,
      barH
    );
    targetCtx.fillStyle = "#34d399";
    const fillW = Math.round((cachedBoxW * barPct) / 100);
    if (cachedCaptionDir === "rtl") {
      targetCtx.fillRect(
        cachedBoxX + cachedBoxW - fillW,
        cachedBoxY + cachedBoxH - barH,
        fillW,
        barH
      );
    } else {
      targetCtx.fillRect(
        cachedBoxX,
        cachedBoxY + cachedBoxH - barH,
        fillW,
        barH
      );
    }
    targetCtx.restore();
  };

  return {
    drawAtTime: (targetCtx, currentTimeSec) => {
      const smart = resolveSmartTrackingState(
        options.segments,
        currentTimeSec,
        options.syncOffsetSec,
        Boolean(options.preserveExactText)
      );
      const active = smart.displaySegment;
      if (!active) {
        lastBitmapKey = "";
        hasCachedBitmap = false;
        return;
      }

      const mainText = options.preserveExactText
        ? active.translatedText.trim()
        : sanitizeCaptionForTargetLanguage(
            active.translatedText,
            options.allowArabicScript
          );
      if (!mainText) {
        lastBitmapKey = "";
        hasCachedBitmap = false;
        return;
      }

      const sanitizedWords = mainText.trim().split(/\s+/).filter(Boolean);
      const totalWords = sanitizedWords.length;
      const highlightedWordsSafe =
        totalWords > 0
          ? Math.max(
              1,
              Math.min(
                totalWords,
                Math.ceil((Math.max(0, smart.progressPct) / 100) * totalWords)
              )
            )
          : 0;
      const hasMixedBidiInText =
        /[\u0590-\u07FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.test(mainText) &&
        /[A-Za-z0-9]/.test(mainText);
      const shouldHighlightWords =
        !options.preserveExactText &&
        options.wordFollow &&
        !smart.isBridgedHold &&
        totalWords > 1 &&
        !hasMixedBidiInText;

      const barBucket =
        options.captionStyle !== "outline"
          ? Math.round(smart.progressPct / 2) * 2
          : 0;
      const wordBucket = shouldHighlightWords ? highlightedWordsSafe : 0;
      const bitmapKey = `${active.id}|${wordBucket}|${smart.isBridgedHold ? 1 : 0}`;

      if (boxCtx && bitmapKey === lastBitmapKey && hasCachedBitmap) {
        targetCtx.drawImage(boxCanvas, cachedDrawX, cachedDrawY);
        drawProgressHairline(targetCtx, barBucket);
        return;
      }

      if (!boxCtx) return;

      if (!cachedLayout || lastLayoutId !== active.id || cachedLayout.mainText !== mainText) {
        const captionDir = detectTextDirection(
          mainText,
          options.preserveExactText ? "" : options.targetLanguageLabel
        );
        const origDir = detectTextDirection(
          active.originalText,
          options.preserveExactText ? "" : options.detectedSourceLanguage
        );

        boxCtx.font = `700 ${mainFontPx}px ${fontStack}`;
        const mainLines = wrapCanvasText(boxCtx, mainText, maxTextWidth);

        const originalAllowed =
          options.showOriginalText &&
          Boolean(active.originalText) &&
          active.originalText.trim() !== mainText.trim();

        let origLines: string[] = [];
        if (originalAllowed) {
          boxCtx.font = `500 ${origFontPx}px ${fontStack}`;
          origLines = wrapCanvasText(boxCtx, active.originalText, maxTextWidth);
        }

        let widestLine = 0;
        boxCtx.font = `700 ${mainFontPx}px ${fontStack}`;
        for (const ln of mainLines) {
          widestLine = Math.max(widestLine, boxCtx.measureText(ln).width);
        }
        if (origLines.length > 0) {
          boxCtx.font = `500 ${origFontPx}px ${fontStack}`;
          for (const ln of origLines) {
            widestLine = Math.max(widestLine, boxCtx.measureText(ln).width);
          }
        }

        const boxWidth = Math.min(
          maxBoxWidth,
          Math.max(Math.round(200 * scale), Math.ceil(widestLine) + padX * 2)
        );
        const gapBetween = origLines.length > 0 ? Math.round(6 * scale) : 0;
        const boxHeight =
          padY * 2 +
          mainLines.length * lineHeightMain +
          gapBetween +
          origLines.length * lineHeightOrig;

        const marginY = Math.round(canvasHeight * 0.065);
        const boxX = Math.round((canvasWidth - boxWidth) / 2);
        const boxY =
          options.overlayPosition === "top"
            ? marginY
            : Math.max(marginY, canvasHeight - marginY - boxHeight);

        const cornerRadius =
          options.captionStyle === "cinema"
            ? Math.min(28 * scale, boxHeight / 2)
            : Math.round(14 * scale);

        lastLayoutId = active.id;
        cachedLayout = {
          mainText,
          mainLines,
          origLines,
          captionDir,
          origDir,
          boxWidth,
          boxHeight,
          boxX,
          boxY,
          cornerRadius,
          gapBetween,
        };
      }

      const {
        mainLines,
        origLines,
        captionDir,
        origDir,
        boxWidth,
        boxHeight,
        boxX,
        boxY,
        cornerRadius,
        gapBetween,
      } = cachedLayout;

      const bmpW = boxWidth + strokePad * 2;
      const bmpH = boxHeight + strokePad * 2;
      if (boxCanvas.width !== bmpW || boxCanvas.height !== bmpH) {
        boxCanvas.width = bmpW;
        boxCanvas.height = bmpH;
      } else {
        boxCtx.clearRect(0, 0, bmpW, bmpH);
      }

      const localX = strokePad;
      const localY = strokePad;

      boxCtx.save();
      boxCtx.textBaseline = "middle";
      boxCtx.textAlign = "center";

      if (options.captionStyle !== "outline") {
        boxCtx.fillStyle =
          options.captionStyle === "cinema"
            ? "rgba(9, 9, 11, 0.90)"
            : "rgba(0, 0, 0, 0.80)";
        drawRoundedRectPath(
          boxCtx,
          localX,
          localY,
          boxWidth,
          boxHeight,
          cornerRadius
        );
        boxCtx.fill();

        boxCtx.strokeStyle =
          options.captionStyle === "cinema"
            ? "rgba(52, 211, 153, 0.28)"
            : "rgba(255, 255, 255, 0.14)";
        boxCtx.lineWidth = Math.max(1, Math.round(1.5 * scale));
        boxCtx.stroke();
      }

      boxCtx.font = `700 ${mainFontPx}px ${fontStack}`;
      boxCtx.direction = captionDir;
      boxCtx.textAlign = "center";

      const localCenterX = localX + boxWidth / 2;
      let cursorY = localY + padY + lineHeightMain / 2;

      if (!shouldHighlightWords) {
        for (const line of mainLines) {
          if (options.captionStyle === "outline") {
            boxCtx.lineJoin = "round";
            boxCtx.strokeStyle = "rgba(0, 0, 0, 0.92)";
            boxCtx.lineWidth = Math.max(3, Math.round(5 * scale));
            boxCtx.strokeText(line, localCenterX, cursorY, maxTextWidth);
          }
          boxCtx.fillStyle = smart.isBridgedHold
            ? "rgba(255, 255, 255, 0.88)"
            : "#ffffff";
          boxCtx.fillText(line, localCenterX, cursorY, maxTextWidth);
          cursorY += lineHeightMain;
        }
      } else {
        let globalWordIdx = 0;
        const spaceWidth = boxCtx.measureText(" ").width;

        for (const line of mainLines) {
          const lineWords = line.split(/\s+/).filter(Boolean);
          const wordWidths = lineWords.map((w) => boxCtx.measureText(w).width);
          const totalLineW =
            wordWidths.reduce((sum, w) => sum + w, 0) +
            Math.max(0, lineWords.length - 1) * spaceWidth;

          let wordCursorX =
            captionDir === "rtl"
              ? localCenterX + totalLineW / 2
              : localCenterX - totalLineW / 2;

          for (let i = 0; i < lineWords.length; i++) {
            const w = lineWords[i];
            const wWidth = wordWidths[i];
            const isCurrent = globalWordIdx === highlightedWordsSafe - 1;
            const isSpoken = globalWordIdx < highlightedWordsSafe;

            const wordCenterX =
              captionDir === "rtl"
                ? wordCursorX - wWidth / 2
                : wordCursorX + wWidth / 2;

            if (options.captionStyle === "outline") {
              boxCtx.lineJoin = "round";
              boxCtx.strokeStyle = "rgba(0, 0, 0, 0.92)";
              boxCtx.lineWidth = Math.max(3, Math.round(5 * scale));
              boxCtx.strokeText(w, wordCenterX, cursorY);
            }

            boxCtx.fillStyle = isCurrent
              ? "#6ee7b7"
              : isSpoken
              ? "#ffffff"
              : "rgba(212, 212, 216, 0.78)";
            boxCtx.fillText(w, wordCenterX, cursorY);

            if (captionDir === "rtl") {
              wordCursorX -= wWidth + spaceWidth;
            } else {
              wordCursorX += wWidth + spaceWidth;
            }
            globalWordIdx += 1;
          }

          cursorY += lineHeightMain;
        }
      }

      if (origLines.length > 0) {
        cursorY += gapBetween - (lineHeightMain - lineHeightOrig) / 2;
        boxCtx.font = `500 ${origFontPx}px ${fontStack}`;
        boxCtx.direction = origDir;
        for (const line of origLines) {
          if (options.captionStyle === "outline") {
            boxCtx.lineJoin = "round";
            boxCtx.strokeStyle = "rgba(0, 0, 0, 0.9)";
            boxCtx.lineWidth = Math.max(2, Math.round(3.5 * scale));
            boxCtx.strokeText(line, localCenterX, cursorY);
          }
          boxCtx.fillStyle = "rgba(228, 228, 231, 0.92)";
          boxCtx.fillText(line, localCenterX, cursorY);
          cursorY += lineHeightOrig;
        }
      }

      boxCtx.restore();

      cachedBoxX = boxX;
      cachedBoxY = boxY;
      cachedDrawX = boxX - strokePad;
      cachedDrawY = boxY - strokePad;
      cachedBoxW = boxWidth;
      cachedBoxH = boxHeight;
      cachedCornerRadius = cornerRadius;
      cachedCaptionDir = captionDir;
      lastBitmapKey = bitmapKey;
      hasCachedBitmap = true;

      targetCtx.drawImage(boxCanvas, cachedDrawX, cachedDrawY);
      drawProgressHairline(targetCtx, barBucket);
    },
  };
}

function attachHiddenVideoForActiveDecode(video: HTMLVideoElement): () => void {
  // Keep video inside viewport bounds with 0.01 opacity so Chromium never culls or stalls requestVideoFrameCallback
  video.style.position = "fixed";
  video.style.right = "0";
  video.style.bottom = "0";
  video.style.width = "12px";
  video.style.height = "12px";
  video.style.opacity = "0.01";
  video.style.pointerEvents = "none";
  video.style.zIndex = "50";
  video.setAttribute("aria-hidden", "true");
  document.body.appendChild(video);
  return () => {
    try {
      video.remove();
    } catch {
      // Ignore
    }
  };
}

async function prepareVideoElementForExport(
  video: VideoWithFrameCallback,
  signal?: AbortSignal
): Promise<{ width: number; height: number; durationSec: number }> {
  await new Promise<void>((resolve, reject) => {
    if (video.readyState >= 4) {
      resolve();
      return;
    }
    let fallbackTimer = 0;
    const onThrough = () => {
      detach();
      resolve();
    };
    const onCanPlay = () => {
      if (video.readyState >= 4) {
        onThrough();
      } else if (!fallbackTimer) {
        fallbackTimer = window.setTimeout(onThrough, 600);
      }
    };
    const onError = () => {
      detach();
      reject(new Error("EXPORT_VIDEO_LOAD_FAILED"));
    };
    const onAbort = () => {
      detach();
      reject(new DOMException("Aborted", "AbortError"));
    };
    const detach = () => {
      if (fallbackTimer) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = 0;
      }
      video.removeEventListener("canplaythrough", onThrough);
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };
    video.addEventListener("canplaythrough", onThrough);
    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

  if (video.currentTime > 0.005) {
    await new Promise<void>((resolve) => {
      const onSeeked = () => {
        video.removeEventListener("seeked", onSeeked);
        resolve();
      };
      video.addEventListener("seeked", onSeeked, { once: true });
      video.currentTime = 0;
    });
  } else {
    video.currentTime = 0;
  }

  // Allow browser one animation frame to ensure decoded frame 0 texture is uploaded
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

  const rawW = video.videoWidth || 1280;
  const rawH = video.videoHeight || 720;
  const width = Math.max(2, rawW - (rawW % 2));
  const height = Math.max(2, rawH - (rawH % 2));
  const durationSec =
    Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

  return { width, height, durationSec };
}

async function resolveExportMediaBlob(
  options: ExportVideoWithCaptionsOptions
): Promise<{
  blob: Blob | null;
  audioBuffer: AudioBuffer | null;
  sourceBytes: number;
}> {
  let blob = options.sourceBlob ?? null;
  let sourceBytes = options.sourceFileSizeBytes || blob?.size || 0;

  if (!blob) {
    try {
      const res = await fetch(options.videoSrc, {
        mode: options.isRemoteUrl ? "cors" : "same-origin",
        signal: options.signal,
      });
      if (res.ok) {
        blob = await res.blob();
        sourceBytes = Math.max(sourceBytes, blob.size);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      return { blob: null, audioBuffer: null, sourceBytes };
    }
  }

  if (!blob) return { blob: null, audioBuffer: null, sourceBytes };

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return { blob, audioBuffer: null, sourceBytes };

  const ctx = new AudioCtx();
  try {
    const arr = await blob.arrayBuffer();
    if (options.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const decoded = await ctx.decodeAudioData(arr);
    return { blob, audioBuffer: decoded, sourceBytes };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    return { blob, audioBuffer: null, sourceBytes };
  } finally {
    ctx.close().catch(() => undefined);
  }
}

async function resampleAudioBuffer(
  buffer: AudioBuffer,
  targetSampleRate: number,
  targetChannels: number
): Promise<AudioBuffer> {
  if (
    buffer.sampleRate === targetSampleRate &&
    buffer.numberOfChannels === targetChannels
  ) {
    return buffer;
  }
  const length = Math.max(
    1,
    Math.ceil(buffer.duration * targetSampleRate)
  );
  const offline = new OfflineAudioContext(
    targetChannels,
    length,
    targetSampleRate
  );
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start(0);
  return await offline.startRendering();
}

interface WebCodecsPipelinePlan {
  container: "mp4" | "webm";
  mimeType: string;
  videoConfig: VideoEncoderConfig;
  muxerVideoCodec: "avc" | "vp9" | "V_VP9" | "V_VP8";
  audioConfig: AudioEncoderConfig | null;
  muxerAudioCodec: "aac" | "opus" | "A_OPUS" | null;
}

function getH264CandidatesForResolution(width: number, height: number): string[] {
  const pixels = width * height;
  if (pixels <= 1280 * 720) {
    return [
      "avc1.640020", // High L3.2
      "avc1.640028", // High L4.0
      "avc1.4D401F", // Main L3.1
      "avc1.64002A", // High L4.2
      "avc1.42E01F", // Baseline L3.1
    ];
  }
  if (pixels <= 1920 * 1080) {
    return [
      "avc1.64002A", // High Profile L4.2 (1080p60 native)
      "avc1.640028", // High Profile L4.0 (1080p30)
      "avc1.4D4028", // Main Profile L4.0
      "avc1.640033", // High Profile L5.1
      "avc1.42E028", // Baseline L4.0
    ];
  }
  return [
    "avc1.640034", // High Profile L5.2 (4K60)
    "avc1.640033", // High Profile L5.1 (4K)
    "avc1.640032", // High Profile L5.0
    "avc1.64002A", // High Profile L4.2
    "avc1.4D4028", // Main Profile L4.0
  ];
}

async function resolveWebCodecsPlan(
  width: number,
  height: number,
  bitrate: number,
  audioBuffer: AudioBuffer | null,
  preferWebmOnly = false,
  framerate = 30
): Promise<WebCodecsPipelinePlan | null> {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    return null;
  }

  const h264Candidates = getH264CandidatesForResolution(width, height);

  const tryVideoSupport = async (
    codecs: string[]
  ): Promise<VideoEncoderConfig | null> => {
    for (const codec of codecs) {
      const qualityConfig: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate,
        bitrateMode: "variable",
        latencyMode: "quality",
        hardwareAcceleration: "no-preference",
      };
      try {
        const res = await VideoEncoder.isConfigSupported(qualityConfig);
        if (res.supported && res.config) {
          return res.config;
        }
      } catch {
        // Retry minimal config
      }

      const minimalConfig: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate,
        latencyMode: "quality",
      };
      try {
        const res = await VideoEncoder.isConfigSupported(minimalConfig);
        if (res.supported && res.config) {
          return res.config;
        }
      } catch {
        // Continue to next codec
      }
    }
    return null;
  };

  const channels = audioBuffer
    ? Math.min(2, Math.max(1, audioBuffer.numberOfChannels))
    : 0;
  const rawSampleRate = audioBuffer ? audioBuffer.sampleRate : 48000;
  const targetAudioBitrate = channels === 1 ? 128_000 : 192_000;

  if (!preferWebmOnly) {
    // 1) Prefer crisp High-Profile MP4 (H.264 + AAC) when supported
    const h264Config = await tryVideoSupport(h264Candidates);
    if (h264Config) {
      if (!audioBuffer) {
        return {
          container: "mp4",
          mimeType: "video/mp4",
          videoConfig: h264Config,
          muxerVideoCodec: "avc",
          audioConfig: null,
          muxerAudioCodec: null,
        };
      }
      if (typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined") {
        const aacSampleRate =
          rawSampleRate === 44100 || rawSampleRate === 48000
            ? rawSampleRate
            : 48000;
        const aacCfg: AudioEncoderConfig = {
          codec: "mp4a.40.2",
          numberOfChannels: channels,
          sampleRate: aacSampleRate,
          bitrate: targetAudioBitrate,
        };
        try {
          const aacSupport = await AudioEncoder.isConfigSupported(aacCfg);
          if (aacSupport.supported && aacSupport.config) {
            return {
              container: "mp4",
              mimeType: "video/mp4",
              videoConfig: h264Config,
              muxerVideoCodec: "avc",
              audioConfig: aacSupport.config,
              muxerAudioCodec: "aac",
            };
          }
        } catch {
          // Try Opus-in-MP4 or WebM fallback below
        }

        // MP4 also supports H.264 + Opus if AAC encoder is unavailable (e.g. Linux Chromium)
        const opusInMp4Cfg: AudioEncoderConfig = {
          codec: "opus",
          numberOfChannels: channels,
          sampleRate: 48000,
          bitrate: targetAudioBitrate,
        };
        try {
          const opusSupport = await AudioEncoder.isConfigSupported(opusInMp4Cfg);
          if (opusSupport.supported && opusSupport.config) {
            return {
              container: "mp4",
              mimeType: "video/mp4",
              videoConfig: h264Config,
              muxerVideoCodec: "avc",
              audioConfig: opusSupport.config,
              muxerAudioCodec: "opus",
            };
          }
        } catch {
          // Fall back to WebM
        }
      }
    }
  }

  // 2) Fallback to WebM (VP8 first for fast reliable encoding, or VP9 + Opus)
  const vpConfig = await tryVideoSupport([
    "vp8",
    "vp09.00.41.08",
    "vp09.00.31.08",
  ]);
  if (vpConfig) {
    const isVp9 = vpConfig.codec.startsWith("vp09");
    if (!audioBuffer) {
      return {
        container: "webm",
        mimeType: isVp9 ? "video/webm;codecs=vp9" : "video/webm;codecs=vp8",
        videoConfig: vpConfig,
        muxerVideoCodec: isVp9 ? "V_VP9" : "V_VP8",
        audioConfig: null,
        muxerAudioCodec: null,
      };
    }

    if (typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined") {
      const opusCfg: AudioEncoderConfig = {
        codec: "opus",
        numberOfChannels: channels,
        sampleRate: 48000,
        bitrate: targetAudioBitrate,
      };
      try {
        const opusSupport = await AudioEncoder.isConfigSupported(opusCfg);
        if (opusSupport.supported && opusSupport.config) {
          return {
            container: "webm",
            mimeType: isVp9
              ? "video/webm;codecs=vp9,opus"
              : "video/webm;codecs=vp8,opus",
            videoConfig: vpConfig,
            muxerVideoCodec: isVp9 ? "V_VP9" : "V_VP8",
            audioConfig: opusSupport.config,
            muxerAudioCodec: "A_OPUS",
          };
        }
      } catch {
        // Fall through
      }
    }
  }

  return null;
}

interface EncodedAudioPacket {
  chunk: EncodedAudioChunk;
  meta?: EncodedAudioChunkMetadata;
  normalizedTimestampUs: number;
}

async function encodeAudioBufferToQueue(
  audioBuffer: AudioBuffer,
  audioConfig: AudioEncoderConfig,
  signal?: AbortSignal
): Promise<EncodedAudioPacket[]> {
  const targetRate = audioConfig.sampleRate;
  const targetChannels = audioConfig.numberOfChannels;
  const normalized = await resampleAudioBuffer(
    audioBuffer,
    targetRate,
    targetChannels
  );

  const rawPackets: Array<{
    chunk: EncodedAudioChunk;
    meta?: EncodedAudioChunkMetadata;
  }> = [];
  let encoderError: Error | null = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      rawPackets.push({ chunk, meta });
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(audioConfig);

  const blockFrames = 4096;
  const totalFrames = normalized.length;
  const channelArrays: Float32Array[] = [];
  for (let ch = 0; ch < targetChannels; ch++) {
    channelArrays.push(normalized.getChannelData(ch));
  }

  for (let offset = 0; offset < totalFrames; offset += blockFrames) {
    if (signal?.aborted) {
      encoder.close();
      throw new DOMException("Aborted", "AbortError");
    }
    if (encoderError) {
      encoder.close();
      throw encoderError;
    }

    const count = Math.min(blockFrames, totalFrames - offset);
    const planar = new Float32Array(count * targetChannels);
    for (let ch = 0; ch < targetChannels; ch++) {
      planar.set(
        channelArrays[ch].subarray(offset, offset + count),
        ch * count
      );
    }

    const audioData = new AudioData({
      format: "f32-planar",
      sampleRate: targetRate,
      numberOfFrames: count,
      numberOfChannels: targetChannels,
      timestamp: Math.round((offset / targetRate) * 1_000_000),
      data: planar,
    });

    encoder.encode(audioData);
    audioData.close();

    if (encoder.encodeQueueSize > 32) {
      await new Promise((r) => setTimeout(r, 4));
    }
  }

  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;

  const firstTs = rawPackets.length > 0 ? rawPackets[0].chunk.timestamp : 0;
  let prevSafeTs = -1;
  return rawPackets.map((pkt) => {
    const shifted = Math.max(0, Math.round(pkt.chunk.timestamp - firstTs));
    const safeTs = prevSafeTs >= 0 ? Math.max(prevSafeTs + 1000, shifted) : 0;
    prevSafeTs = safeTs;
    return {
      chunk: pkt.chunk,
      meta: pkt.meta,
      normalizedTimestampUs: safeTs,
    };
  });
}

const COMMON_FRAME_RATES = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60];

/** Estimates the source frame rate from a short, slowed-down muted playback. */
async function detectFrameRate(
  video: VideoWithFrameCallback,
  signal?: AbortSignal
): Promise<{ fps: number; phaseSec: number }> {
  const times: number[] = [];
  video.playbackRate = 0.5;
  await new Promise<void>((resolve) => {
    let done = false;
    let handle = 0;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.cancelVideoFrameCallback?.(handle);
      video.removeEventListener("ended", finish);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    const timer = window.setTimeout(finish, 3000);
    const onFrame = (_now: number, metadata: VideoFrameCallbackMetadata) => {
      times.push(metadata.mediaTime);
      if (times.length >= 40) finish();
      else handle = video.requestVideoFrameCallback!(onFrame);
    };
    video.addEventListener("ended", finish);
    signal?.addEventListener("abort", finish);
    handle = video.requestVideoFrameCallback!(onFrame);
    video.play().catch(finish);
  });
  video.pause();
  video.playbackRate = 1;

  const deltas = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((d) => d > 0.004 && d < 0.2)
    .sort((a, b) => a - b);
  let fps = 30;
  if (deltas.length >= 5) {
    // Lower quartile ignores gaps caused by frames skipped during detection
    const measured = 1 / deltas[Math.floor(deltas.length * 0.25)];
    const nearest = COMMON_FRAME_RATES.reduce((best, rate) =>
      Math.abs(rate - measured) < Math.abs(best - measured) ? rate : best
    );
    fps =
      Math.abs(nearest - measured) / nearest < 0.03
        ? nearest
        : Math.min(60, Math.max(10, measured));
  }
  // Offset of the source frame grid from zero
  const phaseSec = times.length
    ? times[0] - Math.round(times[0] * fps) / fps
    : 0;
  return { fps, phaseSec };
}

/** Next presented frame's media time, or null if none arrives (ended/stalled). */
function waitForVideoFrame(
  video: VideoWithFrameCallback,
  signal?: AbortSignal
): Promise<number | null> {
  return new Promise((resolve) => {
    if (video.ended || signal?.aborted) {
      resolve(null);
      return;
    }
    let handle = 0;
    const finish = (time: number | null) => {
      window.clearTimeout(timer);
      video.cancelVideoFrameCallback?.(handle);
      video.removeEventListener("ended", onStop);
      signal?.removeEventListener("abort", onStop);
      resolve(time);
    };
    const onStop = () => finish(null);
    const timer = window.setTimeout(onStop, 1000);
    video.addEventListener("ended", onStop);
    signal?.addEventListener("abort", onStop);
    handle = video.requestVideoFrameCallback!((_now, metadata) =>
      finish(metadata.mediaTime)
    );
  });
}

/** Seeks and resolves once the requested frame is decoded and drawable. */
function seekToTime(
  video: HTMLVideoElement,
  timeSec: number,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const finish = (err?: unknown) => {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      if (err) reject(err);
      else resolve();
    };
    const onSeeked = () => finish();
    const onError = () => finish(new Error("EXPORT_VIDEO_PLAYBACK_FAILED"));
    const onAbort = () => finish(new DOMException("Aborted", "AbortError"));
    const timer = window.setTimeout(
      () => finish(new Error("EXPORT_SEEK_TIMEOUT")),
      15000
    );
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort);
    video.currentTime = timeSec;
  });
}

async function exportWithWebCodecs(
  options: ExportVideoWithCaptionsOptions,
  preferWebmOnly = false,
  directDecode = false
): Promise<ExportVideoWithCaptionsResult | null> {
  const video = document.createElement("video") as VideoWithFrameCallback;
  if (!video.requestVideoFrameCallback) {
    return null;
  }

  video.preload = "auto";
  video.playsInline = true;
  video.muted = true;
  if (options.isRemoteUrl) {
    video.crossOrigin = "anonymous";
  }

  const detachVideoFromDom = attachHiddenVideoForActiveDecode(video);

  let videoEncoder: VideoEncoder | null = null;
  let localBlobUrl: string | null = null;

  const cleanup = () => {
    try {
      video.pause();
      video.removeAttribute("src");
      video.load();
    } catch {
      // Ignore
    }
    detachVideoFromDom();
    if (localBlobUrl) {
      URL.revokeObjectURL(localBlobUrl);
      localBlobUrl = null;
    }
    if (videoEncoder && videoEncoder.state !== "closed") {
      try {
        videoEncoder.close();
      } catch {
        // Ignore
      }
    }
  };

  try {
    // Load local RAM blob first so the export video element never shares or network-stalls
    const mediaResolved = await resolveExportMediaBlob(options);
    if (mediaResolved.blob) {
      localBlobUrl = URL.createObjectURL(mediaResolved.blob);
      video.src = localBlobUrl;
    } else {
      video.src = options.videoSrc;
    }

    const [{ width, height, durationSec }] = await Promise.all([
      prepareVideoElementForExport(video, options.signal),
      document.fonts?.ready.catch(() => undefined) ?? Promise.resolve(),
    ]);

    // Frame-accurate export needs a known duration; also, if the audio could not
    // be decoded, use the recorder path rather than silently dropping the sound.
    if (!durationSec || (mediaResolved.blob && !mediaResolved.audioBuffer)) {
      return null;
    }

    // Fast path: decode the MP4/MOV directly instead of playing it
    let track: Mp4VideoTrack | null = null;
    if (directDecode) {
      if (mediaResolved.blob && typeof VideoDecoder !== "undefined") {
        track = await demuxMp4Video(mediaResolved.blob);
      }
      const supported =
        track && (await VideoDecoder.isConfigSupported(track.config).catch(() => null));
      if (!track || !supported?.supported) return null;
    }

    const { fps, phaseSec } = track
      ? {
          fps: Math.min(120, Math.max(1, Math.round((track.samples.length / track.durationSec) * 1000) / 1000)),
          phaseSec: 0,
        }
      : await detectFrameRate(video, options.signal);
    const bitrate = Math.round(
      computeHighFidelityVideoBitrate(
        width,
        height,
        durationSec,
        mediaResolved.sourceBytes || options.sourceFileSizeBytes
      ) * (fps > 45 ? 1.4 : 1)
    );

    const plan = await resolveWebCodecsPlan(
      width,
      height,
      bitrate,
      mediaResolved.audioBuffer,
      preferWebmOnly,
      fps
    );
    if (!plan) {
      return null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const captionRenderer = createCachedCaptionRenderer(width, height, options);

    const encodedAudioQueue =
      mediaResolved.audioBuffer && plan.audioConfig
        ? await encodeAudioBufferToQueue(
            mediaResolved.audioBuffer,
            plan.audioConfig,
            options.signal
          )
        : [];
    let audioCursor = 0;

    let mp4Muxer: Mp4Muxer<Mp4ArrayBufferTarget> | null = null;
    let mp4Target: Mp4ArrayBufferTarget | null = null;
    let webmMuxer: WebmMuxer<WebmArrayBufferTarget> | null = null;
    let webmTarget: WebmArrayBufferTarget | null = null;

    if (plan.container === "mp4") {
      mp4Target = new Mp4ArrayBufferTarget();
      mp4Muxer = new Mp4Muxer({
        target: mp4Target,
        video: {
          codec: "avc",
          width,
          height,
        },
        ...(plan.audioConfig && plan.muxerAudioCodec
          ? {
              audio: {
                codec: plan.muxerAudioCodec === "opus" ? "opus" : "aac",
                numberOfChannels: plan.audioConfig.numberOfChannels,
                sampleRate: plan.audioConfig.sampleRate,
              },
            }
          : {}),
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
      });
    } else {
      webmTarget = new WebmArrayBufferTarget();
      webmMuxer = new WebmMuxer({
        target: webmTarget,
        video: {
          codec: plan.muxerVideoCodec === "V_VP8" ? "V_VP8" : "V_VP9",
          width,
          height,
        },
        ...(plan.audioConfig
          ? {
              audio: {
                codec: "A_OPUS",
                numberOfChannels: plan.audioConfig.numberOfChannels,
                sampleRate: plan.audioConfig.sampleRate,
              },
            }
          : {}),
        firstTimestampBehavior: "offset",
      });
    }

    const flushAudioUpToUs = (limitUs: number) => {
      while (
        audioCursor < encodedAudioQueue.length &&
        encodedAudioQueue[audioCursor].normalizedTimestampUs <= limitUs
      ) {
        const pkt = encodedAudioQueue[audioCursor++];
        if (mp4Muxer) {
          mp4Muxer.addAudioChunk(
            pkt.chunk,
            pkt.meta,
            pkt.normalizedTimestampUs
          );
        } else if (webmMuxer) {
          webmMuxer.addAudioChunk(
            pkt.chunk,
            pkt.meta,
            pkt.normalizedTimestampUs
          );
        }
      }
    };

    let encoderFatalError: Error | null = null;
    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        flushAudioUpToUs(chunk.timestamp);
        if (mp4Muxer) {
          mp4Muxer.addVideoChunk(chunk, meta);
        } else if (webmMuxer) {
          webmMuxer.addVideoChunk(chunk, meta);
        }
      },
      error: (err) => {
        encoderFatalError = err instanceof Error ? err : new Error(String(err));
      },
    });
    videoEncoder.configure(plan.videoConfig);

    // Capture during slowed playback; any frame the browser skips is fetched by
    // seeking, so the output never has gaps however slow the device is.
    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const frameDurationUs = Math.round(1_000_000 / fps);
    const keyFrameInterval = Math.max(1, Math.round(fps * 2));
    let lastTimestampUs = 0;
    let index = 0;

    const encoder = videoEncoder;
    const encodeCurrentFrame = () => {
      const timeSec = index / fps;
      ctx.drawImage(video, 0, 0, width, height);
      captionRenderer.drawAtTime(ctx, timeSec);

      lastTimestampUs = Math.round((index * 1_000_000) / fps);
      const frame = new VideoFrame(canvas, {
        timestamp: lastTimestampUs,
        duration: frameDurationUs,
      });
      try {
        encoder.encode(frame, { keyFrame: index % keyFrameInterval === 0 });
      } finally {
        frame.close();
      }
      index += 1;

      options.onProgress?.({
        percent: Math.min(99, Math.max(1, Math.round((index / totalFrames) * 100))),
        currentSec: timeSec,
        durationSec,
      });
    };

    const seekAndEncode = async () => {
      // Aim at the middle of the frame interval to avoid landing on a neighbour
      const target = (index + 0.5) / fps + phaseSec;
      await seekToTime(
        video,
        Math.max(0, Math.min(durationSec - 0.001, target)),
        options.signal
      );
      encodeCurrentFrame();
    };

    if (track) {
      const rotation = track.rotation;
      let nextKeyUs = 0;
      await decodeMp4Frames(
        mediaResolved.blob!,
        track,
        async (decoded) => {
          if (encoderFatalError) throw encoderFatalError;
          if (decoded.timestamp < 0) return; // trimmed by the edit list
          const timeSec = decoded.timestamp / 1e6;

          ctx.save();
          ctx.translate(width / 2, height / 2);
          ctx.rotate((rotation * Math.PI) / 180);
          const sideways = rotation === 90 || rotation === 270;
          const w = sideways ? height : width;
          const h = sideways ? width : height;
          ctx.drawImage(decoded, -w / 2, -h / 2, w, h);
          ctx.restore();
          captionRenderer.drawAtTime(ctx, timeSec);

          lastTimestampUs = decoded.timestamp;
          const frame = new VideoFrame(canvas, {
            timestamp: decoded.timestamp,
            duration: decoded.duration ?? frameDurationUs,
          });
          const keyFrame = decoded.timestamp >= nextKeyUs;
          if (keyFrame) nextKeyUs = decoded.timestamp + 2_000_000;
          try {
            encoder.encode(frame, { keyFrame });
          } finally {
            frame.close();
          }
          index += 1;
          if (index % 10 === 0) {
            options.onProgress?.({
              percent: Math.min(99, Math.max(1, Math.round((index / track!.samples.length) * 100))),
              currentSec: timeSec,
              durationSec,
            });
          }
          while (encoder.encodeQueueSize > 8 && !encoderFatalError) {
            await new Promise((r) => setTimeout(r, 4));
          }
        },
        options.signal
      );
    } else {
    let rate = 0.5;
    let goodFrames = 0;
    await seekAndEncode();

    while (index < totalFrames) {
      if (options.signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      if (encoderFatalError) throw encoderFatalError;

      if (encoder.encodeQueueSize > 8) {
        video.pause();
        await new Promise((r) => setTimeout(r, 10));
        continue;
      }

      // Hidden tabs stop presenting frames; seeking keeps the export moving
      if (document.hidden) {
        video.pause();
        await seekAndEncode();
        continue;
      }

      // Register the callback before play() so the first frame is not missed
      const nextFrame = waitForVideoFrame(video, options.signal);
      if (video.paused && !video.ended) {
        video.playbackRate = rate;
        await video.play().catch(() => undefined);
      }
      const mediaTime = await nextFrame;
      const presented =
        mediaTime === null ? null : Math.round((mediaTime - phaseSec) * fps);

      if (presented === index) {
        encodeCurrentFrame();
        if (++goodFrames >= 90 && rate < 1) {
          rate = Math.min(1, rate * 2);
          video.playbackRate = rate;
          goodFrames = 0;
        }
      } else if (presented === null || presented > index) {
        video.pause();
        const last = Math.min(totalFrames - 1, presented ?? index);
        while (index <= last) {
          await seekAndEncode();
        }
        rate = Math.max(0.25, rate / 2);
        goodFrames = 0;
      }
    }
    }
    video.pause();

    if (options.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    if (encoderFatalError) {
      throw encoderFatalError;
    }

    await videoEncoder.flush();
    videoEncoder.close();

    // Flush remaining audio clipped cleanly to the final video frame's end so playback never hangs on a still frame
    const maxAudioEndUs = Math.max(
      0,
      lastTimestampUs + frameDurationUs
    );
    flushAudioUpToUs(maxAudioEndUs);

    options.onProgress?.({
      percent: 100,
      currentSec: durationSec,
      durationSec,
    });

    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      const blob = new Blob([mp4Target.buffer], { type: "video/mp4" });
      return {
        blob,
        mimeType: "video/mp4",
        extension: "mp4",
        fileName: buildExportFileName(options.fileNameBase, "mp4"),
        width,
        height,
      };
    }

    if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      const blob = new Blob([webmTarget.buffer], { type: plan.mimeType });
      return {
        blob,
        mimeType: plan.mimeType,
        extension: "webm",
        fileName: buildExportFileName(options.fileNameBase, "webm"),
        width,
        height,
      };
    }

    return null;
  } finally {
    cleanup();
  }
}

function pickSupportedRecorderFormat(): {
  mimeType: string;
  extension: "mp4" | "webm";
} {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MEDIA_RECORDER_UNSUPPORTED");
  }

  // Prefer mature WebM VP9/VP8 + Opus in MediaRecorder fallback because MediaRecorder MP4 often lacks proper seek tables
  const candidates: Array<{ mimeType: string; extension: "mp4" | "webm" }> = [
    { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
    { mimeType: "video/webm", extension: "webm" },
    { mimeType: "video/mp4;codecs=avc1.64002A,mp4a.40.2", extension: "mp4" },
    { mimeType: "video/mp4;codecs=h264,aac", extension: "mp4" },
    { mimeType: "video/mp4", extension: "mp4" },
  ];

  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    } catch {
      // Ignore probe error
    }
  }

  return { mimeType: "", extension: "webm" };
}

async function exportWithMediaRecorderFallback(
  options: ExportVideoWithCaptionsOptions
): Promise<ExportVideoWithCaptionsResult> {
  const format = pickSupportedRecorderFormat();

  const video = document.createElement("video") as VideoWithFrameCallback;
  video.preload = "auto";
  video.playsInline = true;
  if (options.isRemoteUrl) {
    video.crossOrigin = "anonymous";
  }

  const detachVideoFromDom = attachHiddenVideoForActiveDecode(video);

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let combinedStream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let localBlobUrl: string | null = null;
  let rafId = 0;
  let vfcId = 0;

  const cleanup = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (vfcId && video.cancelVideoFrameCallback) {
      try {
        video.cancelVideoFrameCallback(vfcId);
      } catch {
        // Ignore
      }
      vfcId = 0;
    }
    try {
      video.pause();
      video.removeAttribute("src");
      video.load();
    } catch {
      // Ignore cleanup error
    }
    detachVideoFromDom();
    if (localBlobUrl) {
      URL.revokeObjectURL(localBlobUrl);
      localBlobUrl = null;
    }
    if (canvasStream) {
      canvasStream.getTracks().forEach((t) => t.stop());
      canvasStream = null;
    }
    if (combinedStream) {
      combinedStream.getTracks().forEach((t) => t.stop());
      combinedStream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
  };

  try {
    if (options.sourceBlob) {
      localBlobUrl = URL.createObjectURL(options.sourceBlob);
      video.src = localBlobUrl;
    } else {
      video.src = options.videoSrc;
    }

    const [{ width, height, durationSec }] = await Promise.all([
      prepareVideoElementForExport(video, options.signal),
      document.fonts?.ready.catch(() => undefined) ?? Promise.resolve(),
    ]);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("CANVAS_UNSUPPORTED");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const captionRenderer = createCachedCaptionRenderer(width, height, options);

    canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }
        const audioTracks = dest.stream.getAudioTracks();
        for (const t of audioTracks) {
          tracks.push(t);
        }
      }
    } catch {
      // Proceed with video-only export if audio capture fails
    }

    combinedStream = new MediaStream(tracks);
    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: computeHighFidelityVideoBitrate(
        width,
        height,
        durationSec,
        options.sourceFileSizeBytes || options.sourceBlob?.size
      ),
      audioBitsPerSecond: 192_000,
    };
    if (format.mimeType) {
      recorderOptions.mimeType = format.mimeType;
    }

    recorder = new MediaRecorder(combinedStream, recorderOptions);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    const resultPromise = new Promise<ExportVideoWithCaptionsResult>(
      (resolve, reject) => {
        if (!recorder) {
          reject(new Error("MEDIA_RECORDER_UNSUPPORTED"));
          return;
        }

        const abortHandler = () => {
          if (recorder && recorder.state !== "inactive") {
            try {
              recorder.stop();
            } catch {
              // Ignore
            }
          }
          reject(new DOMException("Aborted", "AbortError"));
        };
        options.signal?.addEventListener("abort", abortHandler, { once: true });

        recorder.onerror = () => {
          options.signal?.removeEventListener("abort", abortHandler);
          reject(new Error("MEDIA_RECORDER_FAILED"));
        };

        recorder.onstop = () => {
          options.signal?.removeEventListener("abort", abortHandler);
          if (options.signal?.aborted) {
            reject(new DOMException("Aborted", "AbortError"));
            return;
          }
          const finalMime =
            recorder?.mimeType || format.mimeType || "video/webm";
          const ext: "mp4" | "webm" = finalMime.includes("mp4") ? "mp4" : "webm";

          const blob = new Blob(chunks, { type: finalMime });
          resolve({
            blob,
            mimeType: finalMime,
            extension: ext,
            fileName: buildExportFileName(options.fileNameBase, ext),
            width,
            height,
          });
        };
      }
    );

    video.muted = false;
    video.volume = 1;

    const paintFrame = () => {
      if (options.signal?.aborted) return;
      ctx.drawImage(video, 0, 0, width, height);
      captionRenderer.drawAtTime(ctx, video.currentTime || 0);

      if (durationSec > 0 && options.onProgress) {
        const pct = Math.min(
          99,
          Math.max(1, Math.round(((video.currentTime || 0) / durationSec) * 100))
        );
        options.onProgress({
          percent: pct,
          currentSec: video.currentTime || 0,
          durationSec,
        });
      }
    };

    const scheduleNextFrame = () => {
      if (options.signal?.aborted || video.ended || video.paused) return;
      if (video.requestVideoFrameCallback) {
        vfcId = video.requestVideoFrameCallback(() => {
          paintFrame();
          scheduleNextFrame();
        });
      } else {
        rafId = requestAnimationFrame(() => {
          paintFrame();
          scheduleNextFrame();
        });
      }
    };

    video.addEventListener(
      "ended",
      () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (vfcId && video.cancelVideoFrameCallback) {
          try {
            video.cancelVideoFrameCallback(vfcId);
          } catch {
            // Ignore
          }
          vfcId = 0;
        }
        ctx.drawImage(video, 0, 0, width, height);
        captionRenderer.drawAtTime(ctx, durationSec || video.currentTime || 0);
        options.onProgress?.({
          percent: 100,
          currentSec: durationSec,
          durationSec,
        });
        if (recorder && recorder.state !== "inactive") {
          recorder.stop();
        }
      },
      { once: true }
    );

    // Pre-paint crisp frame 0 BEFORE starting recorder so start frames are never blank
    paintFrame();
    recorder.start(250);
    await video.play();
    scheduleNextFrame();

    return await resultPromise;
  } finally {
    cleanup();
  }
}

export async function exportVideoWithBurnedCaptions(
  options: ExportVideoWithCaptionsOptions
): Promise<ExportVideoWithCaptionsResult> {
  if (options.signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  try {
    const fastResult = await exportWithWebCodecs(options, false, true);
    if (fastResult) return fastResult;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    console.warn("Fast export unavailable, using playback capture:", err);
  }

  try {
    const webCodecsResult = await exportWithWebCodecs(options, false);
    if (webCodecsResult) {
      return webCodecsResult;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    // Retry with WebCodecs WebM (VP8/VP9 + Opus) before falling back to MediaRecorder
    try {
      const webmResult = await exportWithWebCodecs(options, true);
      if (webmResult) {
        return webmResult;
      }
    } catch (webmErr) {
      if (webmErr instanceof DOMException && webmErr.name === "AbortError") {
        throw webmErr;
      }
    }
  }

  return await exportWithMediaRecorderFallback(options);
}
