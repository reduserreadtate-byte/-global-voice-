import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { base64ToBlob } from "../utils/audioExtractor";
import { formatVideoClock } from "../utils/videoLiveAudio";
import type { UiLang } from "../data/studioPresets";

interface AudioPlayerCardProps {
  uiLang: UiLang;
  title: string;
  subtitle?: string;
  audioBase64: string;
  mimeType?: string;
  durationSecHint?: number;
  downloadName?: string;
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 2];

export const AudioPlayerCard: React.FC<AudioPlayerCardProps> = ({
  uiLang,
  title,
  subtitle,
  audioBase64,
  mimeType = "audio/wav",
  durationSecHint = 0,
  downloadName = "sada-studio-audio.wav",
}) => {
  const isAr = uiLang === "ar";
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSecHint || 0);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);

  const objectUrl = useMemo(() => {
    if (!audioBase64) return "";
    const blob = base64ToBlob(audioBase64, mimeType);
    return URL.createObjectURL(blob);
  }, [audioBase64, mimeType]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(durationSecHint || 0);
  }, [objectUrl, durationSecHint]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    const el = audioRef.current;
    if (!el || !Number.isFinite(next)) return;
    el.currentTime = next;
    setCurrentTime(next);
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(speed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  };

  const handleDownload = () => {
    if (!objectUrl) return;
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
      <audio
        ref={audioRef}
        src={objectUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </div>
          {subtitle && (
            <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isAr ? "تحميل WAV" : "Download WAV"}</span>
        </button>
      </div>

      <div className="mt-3.5 flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? (isAr ? "إيقاف" : "Pause") : isAr ? "تشغيل" : "Play"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white transition hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="relative flex items-center">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full bg-teal-600 transition-[width] duration-100 dark:bg-teal-400"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.05}
              value={currentTime}
              onChange={handleSeek}
              aria-label={isAr ? "شريط التقدم الصوتي" : "Audio progress"}
              className="studio-slider absolute inset-0 h-full w-full opacity-0 hover:opacity-100"
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            <span>{formatVideoClock(currentTime)}</span>
            <span>{formatVideoClock(duration)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={cycleSpeed}
          className="shrink-0 rounded-lg border border-slate-200 px-2 py-1 font-mono text-xs font-medium tabular-nums text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {speed}x
        </button>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? (isAr ? "إلغاء الكتم" : "Unmute") : isAr ? "كتم الصوت" : "Mute"}
          className="shrink-0 rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
};
