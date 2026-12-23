import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileText,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { UiLang } from "../data/studioPresets";
import { UI_COPY } from "../data/studioPresets";
import { base64WavToBlob, extractWaveformPeaks } from "../utils/wavUtils";

interface AudioPlayerCardProps {
  audioBase64: string | null;
  rawAudioBase64?: string | null;
  playTriggerId: number;
  languageLabel: string;
  voiceLabel: string;
  emotionLabel: string;
  musicLabel?: string;
  uiLang: UiLang;
  isPreview?: boolean;
  fileNamePrefix?: string;
  onDownloadSrt?: (durationSec: number) => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function AudioPlayerCard({
  audioBase64,
  rawAudioBase64,
  playTriggerId,
  languageLabel,
  voiceLabel,
  emotionLabel,
  musicLabel,
  uiLang,
  isPreview = false,
  fileNamePrefix = "global-voice",
  onDownloadSrt,
}: AudioPlayerCardProps) {
  const t = UI_COPY[uiLang];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastTriggerRef = useRef<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [volume, setVolume] = useState<number>(1);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [monitorMode, setMonitorMode] = useState<"final" | "raw">("final");

  const hasRawComparison = Boolean(
    !isPreview && rawAudioBase64 && audioBase64 && rawAudioBase64 !== audioBase64
  );

  const activeBase64 =
    hasRawComparison && monitorMode === "raw" ? rawAudioBase64! : audioBase64;

  useEffect(() => {
    if (!hasRawComparison && monitorMode !== "final") {
      setMonitorMode("final");
    }
  }, [hasRawComparison, monitorMode]);

  const audioUrl = useMemo(() => {
    if (!activeBase64) return null;
    const blob = base64WavToBlob(activeBase64);
    return URL.createObjectURL(blob);
  }, [activeBase64]);

  const peaks = useMemo(() => {
    if (!activeBase64) return [];
    return extractWaveformPeaks(activeBase64, 60);
  }, [activeBase64]);

  const fileSizeLabel = useMemo(() => {
    if (!activeBase64) return "";
    const bytes = Math.floor((activeBase64.length * 3) / 4);
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }, [activeBase64]);

  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  useEffect(() => {
    if (!audioRef.current || !audioUrl) return;
    audioRef.current.playbackRate = playbackRate;
    audioRef.current.volume = volume;

    if (playTriggerId !== lastTriggerRef.current) {
      lastTriggerRef.current = playTriggerId;
      setIsPlaying(false);
      setCurrentTime(0);
      audioRef.current.play().then(
        () => setIsPlaying(true),
        () => setIsPlaying(false)
      );
    }
  }, [audioUrl, playTriggerId]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  };

  const handleSwitchMonitor = (nextMode: "final" | "raw") => {
    if (nextMode === monitorMode) return;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    setCurrentTime(0);
    setMonitorMode(nextMode);
  };

  const handleSeek = (index: number) => {
    const el = audioRef.current;
    if (!el || !duration) return;
    const ratio = (index + 0.5) / peaks.length;
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const handleSkipSeconds = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    const maxTime = duration > 0 ? duration : el.duration || 0;
    const nextTime = Math.max(0, Math.min(maxTime, el.currentTime + delta));
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleDownload = () => {
    if (!audioUrl) return;
    const link = document.createElement("a");
    link.href = audioUrl;
    link.download = `${fileNamePrefix}-${monitorMode}-${Date.now()}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!audioBase64 || !audioUrl) {
    return (
      <div className="border border-dashed border-slate-300 dark:border-zinc-700 rounded-xl p-6 bg-slate-50/70 dark:bg-zinc-950/60 text-center">
        <div className="mx-auto mb-3 w-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center text-slate-400 dark:text-zinc-500">
          <Volume2 className="w-5 h-5" />
        </div>
        <p className="text-sm font-medium text-slate-700 dark:text-zinc-200">{t.outputTitle}</p>
        <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
          {t.outputEmpty}
        </p>
      </div>
    );
  }

  const progressRatio = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="border border-slate-200 dark:border-zinc-800 rounded-xl p-5 bg-slate-50/60 dark:bg-zinc-950/80">
      <audio
        ref={audioRef}
        src={audioUrl}
        loop={isLooping}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          e.currentTarget.volume = volume;
          e.currentTarget.playbackRate = playbackRate;
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-zinc-400">
          <span className="font-semibold text-slate-900 dark:text-zinc-100">
            {isPreview ? t.previewAudioTitle : t.outputTitle}
          </span>
          <span aria-hidden="true">·</span>
          <span>{languageLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{voiceLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{emotionLabel}</span>
          {musicLabel && monitorMode === "final" && (
            <>
              <span aria-hidden="true">·</span>
              <span>{musicLabel}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums" dir="ltr">
            WAV {fileSizeLabel ? `(${fileSizeLabel})` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isPreview && onDownloadSrt && (
            <button
              type="button"
              onClick={() => onDownloadSrt(duration)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{t.downloadSrt}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.downloadWav}</span>
          </button>
        </div>
      </div>

      {hasRawComparison && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => handleSwitchMonitor("final")}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                monitorMode === "final"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
              }`}
            >
              {t.monitorFinalMix}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMonitor("raw")}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                monitorMode === "raw"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
              }`}
            >
              {t.monitorRawVoice}
            </button>
          </div>
        </div>
      )}

      {/* Real PCM Waveform Scrubber */}
      <div
        dir="ltr"
        className="flex items-center gap-[3px] h-14 px-3 py-2 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg mb-4"
        role="group"
        aria-label="Audio waveform"
      >
        {peaks.map((peak, idx) => {
          const barProgress = (idx + 1) / peaks.length;
          const isActive = barProgress <= progressRatio;
          const heightPct = Math.round(peak * 100);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleSeek(idx)}
              title={formatTime(((idx + 0.5) / peaks.length) * duration)}
              className="flex-1 h-full flex items-center justify-center cursor-pointer group focus:outline-none focus-visible:ring-1 focus-visible:ring-teal-700 dark:focus-visible:ring-emerald-500 rounded-xs"
            >
              <span
                style={{ height: `${heightPct}%` }}
                className={`w-full rounded-xs transition-colors ${
                  isActive
                    ? "bg-teal-700 dark:bg-emerald-500"
                    : "bg-slate-300 dark:bg-zinc-700 group-hover:bg-slate-400 dark:group-hover:bg-zinc-500"
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-emerald-500"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? t.pause : t.play}</span>
          </button>

          <div className="flex items-center gap-1" dir="ltr">
            <button
              type="button"
              onClick={() => handleSkipSeconds(-5)}
              title={t.skipBack5}
              aria-label={t.skipBack5}
              className="inline-flex items-center gap-1 px-2 py-2 text-xs font-mono tabular-nums text-slate-600 dark:text-zinc-300 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-emerald-500"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>5s</span>
            </button>
            <button
              type="button"
              onClick={() => handleSkipSeconds(5)}
              title={t.skipForward5}
              aria-label={t.skipForward5}
              className="inline-flex items-center gap-1 px-2 py-2 text-xs font-mono tabular-nums text-slate-600 dark:text-zinc-300 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-emerald-500"
            >
              <span>5s</span>
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsLooping((prev) => !prev)}
            title={t.loopToggle}
            aria-label={t.loopToggle}
            aria-pressed={isLooping}
            className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-emerald-500 ${
              isLooping
                ? "text-teal-700 dark:text-emerald-400 bg-teal-50 dark:bg-emerald-950/60 border-teal-200 dark:border-emerald-800/70"
                : "text-slate-600 dark:text-zinc-300 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border-slate-200 dark:border-zinc-700"
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-zinc-400 ms-1" dir="ltr">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5" dir="ltr">
            <button
              type="button"
              onClick={() => handleVolumeChange(volume > 0 ? 0 : 1)}
              aria-label={volume > 0 ? "Mute" : "Unmute"}
              className="p-1.5 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <input
              type="range"
              aria-label="Player volume"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="w-16 accent-teal-700 dark:accent-emerald-500 cursor-pointer"
            />
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-zinc-900 border border-transparent dark:border-zinc-800 rounded-lg"
            dir="ltr"
          >
            {[0.75, 1, 1.25, 1.5].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => handleSpeedChange(rate)}
                className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-emerald-500 ${
                  playbackRate === rate
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
