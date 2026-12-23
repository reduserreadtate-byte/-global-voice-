import {
  detectTextDirection,
  getShiftedCueWindow,
  type TimelineSegmentLike,
} from "./videoLiveAudio";

export type CaptionVisualStyle = "dark-box" | "outline" | "cinema-bar";
export type CaptionPosition = "bottom" | "top";

export interface CaptionOverlayStyle {
  visualStyle: CaptionVisualStyle;
  position: CaptionPosition;
  fontSizeScale: number; // e.g., 0.85, 1, 1.2, 1.4
  showOriginal: boolean;
  syncOffsetSec: number;
}

export interface VideoExportOptions {
  videoUrl: string;
  segments: TimelineSegmentLike[];
  style: CaptionOverlayStyle;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

/** Wraps text for canvas rendering with character-level fallback for very long unspaced words. */
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || "").split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;

    const words = trimmed.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }

      // If single word exceeds maxWidth, split cleanly at character boundary
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = "";
        for (const ch of Array.from(word)) {
          const next = chunk + ch;
          if (chunk && ctx.measureText(next).width > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        currentLine = chunk;
      } else {
        currentLine = word;
      }
    }

    if (currentLine) lines.push(currentLine);
  }

  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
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

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  segment: TimelineSegmentLike,
  style: CaptionOverlayStyle
): void {
  const translated = segment.translatedText.trim();
  const original = style.showOriginal ? segment.originalText.trim() : "";
  if (!translated && !original) return;

  const baseSize = Math.max(18, Math.round((height / 24) * style.fontSizeScale));
  const subSize = Math.max(14, Math.round(baseSize * 0.72));
  const maxWidth = width * 0.86;
  const lineHeight = baseSize * 1.38;
  const subLineHeight = subSize * 1.35;

  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  ctx.font = `600 ${baseSize}px "IBM Plex Sans Arabic", "Inter", sans-serif`;
  const mainLines = translated ? wrapCanvasText(ctx, translated, maxWidth) : [];

  ctx.font = `400 ${subSize}px "IBM Plex Sans Arabic", "Inter", sans-serif`;
  const subLines = original ? wrapCanvasText(ctx, original, maxWidth) : [];

  const totalTextHeight =
    mainLines.length * lineHeight +
    subLines.length * subLineHeight +
    (mainLines.length && subLines.length ? 8 : 0);

  let widestLine = 0;
  ctx.font = `600 ${baseSize}px "IBM Plex Sans Arabic", "Inter", sans-serif`;
  for (const line of mainLines) widestLine = Math.max(widestLine, ctx.measureText(line).width);
  ctx.font = `400 ${subSize}px "IBM Plex Sans Arabic", "Inter", sans-serif`;
  for (const line of subLines) widestLine = Math.max(widestLine, ctx.measureText(line).width);

  const padX = Math.round(baseSize * 0.8);
  const padY = Math.round(baseSize * 0.48);
  const boxW = Math.min(width * 0.94, widestLine + padX * 2);
  const boxH = totalTextHeight + padY * 2;
  const boxX = (width - boxW) / 2;
  const marginY = Math.max(24, height * 0.08);
  const boxY = style.position === "top" ? marginY : height - marginY - boxH;

  if (style.visualStyle === "cinema-bar") {
    ctx.fillStyle = "rgba(8, 10, 14, 0.82)";
    ctx.fillRect(0, boxY - 4, width, boxH + 8);
  } else if (style.visualStyle === "dark-box") {
    ctx.fillStyle = "rgba(8, 10, 14, 0.74)";
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
    ctx.fill();
  }

  let cursorY = boxY + padY;
  const drawLines = (lines: string[], font: string, color: string, lh: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    for (const line of lines) {
      const dir = detectTextDirection(line);
      try {
        (ctx as unknown as { direction?: string }).direction = dir;
      } catch {
        // Ignore older browsers
      }
      const centerY = cursorY + lh / 2;
      if (style.visualStyle === "outline") {
        ctx.lineWidth = Math.max(3, baseSize * 0.14);
        ctx.strokeStyle = "rgba(0, 0, 0, 0.92)";
        ctx.lineJoin = "round";
        ctx.strokeText(line, width / 2, centerY);
      }
      ctx.fillText(line, width / 2, centerY);
      cursorY += lh;
    }
  };

  if (mainLines.length) {
    drawLines(
      mainLines,
      `600 ${baseSize}px "IBM Plex Sans Arabic", "Inter", sans-serif`,
      "#ffffff",
      lineHeight
    );
  }
  if (mainLines.length && subLines.length) {
    cursorY += 8;
  }
  if (subLines.length) {
    drawLines(
      subLines,
      `400 ${subSize}px "IBM Plex Sans Arabic", "Inter", sans-serif`,
      "rgba(226, 232, 240, 0.92)",
      subLineHeight
    );
  }
}

export async function exportVideoWithBurnedCaptions(
  options: VideoExportOptions
): Promise<{ blob: Blob; extension: "mp4" | "webm" }> {
  const { videoUrl, segments, style, onProgress, signal } = options;

  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.src = videoUrl;
  video.playsInline = true;
  video.preload = "auto";
  video.muted = false;

  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not load video for export. Try using a local video file."));
    };
    const cleanup = () => {
      video.removeEventListener("loadedmetadata", onReady);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("loadedmetadata", onReady);
    video.addEventListener("error", onError);
  });

  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas rendering is unavailable.");

  const canvasStream = canvas.captureStream(30);
  const captureMethod = (video as unknown as { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream });
  const mediaStream = captureMethod.captureStream?.() || captureMethod.mozCaptureStream?.();

  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (mediaStream) {
    tracks.push(...mediaStream.getAudioTracks());
  }
  const combinedStream = new MediaStream(tracks);

  const candidates = [
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" as const },
    { mime: "video/mp4", ext: "mp4" as const },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" as const },
    { mime: "video/webm;codecs=vp8,opus", ext: "webm" as const },
    { mime: "video/webm", ext: "webm" as const },
  ];

  const selected = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || {
    mime: "",
    ext: "webm" as const,
  };

  const recorder = new MediaRecorder(
    combinedStream,
    selected.mime ? { mimeType: selected.mime, videoBitsPerSecond: 3_500_000 } : undefined
  );
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selected.mime || "video/webm" }));
    };
    recorder.onerror = () => reject(new Error("Video encoding failed."));
  });

  let rafId = 0;
  let cancelled = false;

  const abortHandler = () => {
    cancelled = true;
    video.pause();
    if (recorder.state !== "inactive") recorder.stop();
  };
  signal?.addEventListener("abort", abortHandler, { once: true });

  const renderFrame = () => {
    if (cancelled) return;
    ctx.drawImage(video, 0, 0, width, height);
    const now = video.currentTime;
    const active = segments.find((seg) => {
      const win = getShiftedCueWindow(seg, style.syncOffsetSec, duration);
      return now >= win.startSec && now <= win.endSec;
    });
    if (active) {
      drawCaptionOverlay(ctx, width, height, active, style);
    }
    onProgress?.(Math.min(99, Math.round((now / duration) * 100)));
    if (!video.ended && !video.paused) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  video.currentTime = 0;
  recorder.start(250);
  await video.play();
  renderFrame();

  await new Promise<void>((resolve) => {
    video.onended = () => resolve();
    if (cancelled) resolve();
  });

  cancelAnimationFrame(rafId);
  // Paint final frame once
  ctx.drawImage(video, 0, 0, width, height);
  if (recorder.state !== "inactive") recorder.stop();
  signal?.removeEventListener("abort", abortHandler);

  const blob = await stopPromise;
  combinedStream.getTracks().forEach((t) => t.stop());
  canvasStream.getTracks().forEach((t) => t.stop());
  video.removeAttribute("src");
  video.load();

  if (cancelled) {
    throw new Error("Export cancelled.");
  }

  onProgress?.(100);
  return { blob, extension: selected.ext };
}
