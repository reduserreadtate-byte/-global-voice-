import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AudioWaveform,
  FileAudio,
  Film,
  History,
  Languages,
  Loader2,
  Moon,
  Play,
  Sparkles,
  Sun,
  Trash2,
  Users,
  Wand2,
} from "lucide-react";
import { AudioPlayerCard } from "./components/AudioPlayerCard";
import { LiveVideoTranslateSection } from "./components/LiveVideoTranslateSection";
import { TranscribeModal } from "./components/TranscribeModal";
import {
  EMOTION_OPTIONS,
  PACE_OPTIONS,
  POLISH_GOALS,
  SAMPLE_PHRASES,
  STUDIO_LANGUAGES,
  UI_COPY,
  VOICE_PERSONAS,
  type EmotionId,
  type HistoryItem,
  type LanguageId,
  type PaceId,
  type PolishGoal,
  type UiLang,
} from "./data/studioPresets";
import {
  polishScript,
  previewVoice,
  synthesizeSpeech,
  translateText,
} from "./services/geminiService";

type AppTab = "studio" | "video" | "history";

const HISTORY_STORAGE_KEY = "sada-studio-history-v1";
const MAX_HISTORY_ITEMS = 8;

function loadSavedHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [uiLang, setUiLang] = useState<UiLang>("ar");
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem("sada-theme") !== "light";
    } catch {
      return true;
    }
  });
  const [activeTab, setActiveTab] = useState<AppTab>("studio");

  // Studio controls
  const [mode, setMode] = useState<"single" | "dialogue">("single");
  const [language, setLanguage] = useState<LanguageId>("arabic");
  const [text, setText] = useState<string>(SAMPLE_PHRASES[0].text);
  const [speaker1Name, setSpeaker1Name] = useState("نور");
  const [speaker2Name, setSpeaker2Name] = useState("طارق");
  const [speaker2Text, setSpeaker2Text] = useState("");
  const [voiceId, setVoiceId] = useState<string>(VOICE_PERSONAS[0].id);
  const [speaker2VoiceId, setSpeaker2VoiceId] = useState<string>(VOICE_PERSONAS[4].id);
  const [emotion, setEmotion] = useState<EmotionId>("neutral");
  const [pace, setPace] = useState<PaceId>("normal");
  const [styleNote, setStyleNote] = useState("");
  const [polishGoal, setPolishGoal] = useState<PolishGoal>("clarity");

  // Async states
  const [busyAction, setBusyAction] = useState<"" | "generate" | "preview" | "translate" | "polish">("");
  const [errorMsg, setErrorMsg] = useState("");
  const [latestTrack, setLatestTrack] = useState<HistoryItem | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadSavedHistory());
  const [showTranscribeModal, setShowTranscribeModal] = useState(false);

  const t = UI_COPY[uiLang];
  const isAr = uiLang === "ar";

  useEffect(() => {
    document.documentElement.lang = uiLang;
    document.documentElement.dir = uiLang === "ar" ? "rtl" : "ltr";
  }, [uiLang]);

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      try {
        localStorage.setItem("sada-theme", "dark");
      } catch {
        // Ignore storage errors
      }
    } else {
      document.documentElement.classList.remove("dark");
      try {
        localStorage.setItem("sada-theme", "light");
      } catch {
        // Ignore storage errors
      }
    }
  }, [isDark]);

  const persistHistory = (items: HistoryItem[]) => {
    const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
    setHistory(trimmed);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Storage quota can fill up with large WAVs; keep in-memory state working
    }
  };

  const selectedVoice = useMemo(
    () => VOICE_PERSONAS.find((v) => v.id === voiceId) || VOICE_PERSONAS[0],
    [voiceId]
  );

  const selectedSpeaker2Voice = useMemo(
    () => VOICE_PERSONAS.find((v) => v.id === speaker2VoiceId) || VOICE_PERSONAS[4],
    [speaker2VoiceId]
  );

  const selectedLanguageObj = useMemo(
    () => STUDIO_LANGUAGES.find((l) => l.id === language) || STUDIO_LANGUAGES[0],
    [language]
  );

  const handleGenerate = async () => {
    if (!text.trim()) {
      setErrorMsg(isAr ? "يرجى كتابة نص أولاً." : "Please enter text first.");
      return;
    }
    setBusyAction("generate");
    setErrorMsg("");
    try {
      const res = await synthesizeSpeech({
        text: text.trim(),
        language,
        voiceName: selectedVoice.geminiVoice,
        voicePersonaHint: selectedVoice.personaHint,
        emotion,
        pace,
        style: styleNote.trim() || undefined,
        mode,
        speaker1Name: mode === "dialogue" ? speaker1Name.trim() || undefined : undefined,
        speaker2Name: mode === "dialogue" ? speaker2Name.trim() || undefined : undefined,
        speaker2VoiceName: mode === "dialogue" ? selectedSpeaker2Voice.geminiVoice : undefined,
        speaker2VoicePersonaHint: mode === "dialogue" ? selectedSpeaker2Voice.personaHint : undefined,
        speaker2Text: mode === "dialogue" ? speaker2Text.trim() || undefined : undefined,
      });

      const item: HistoryItem = {
        id: `trk-${Date.now()}`,
        createdAt: new Date().toLocaleTimeString(isAr ? "ar-EG" : "en-US", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        title: text.trim().slice(0, 48) + (text.trim().length > 48 ? "…" : ""),
        text: text.trim(),
        language,
        voiceName: selectedVoice.geminiVoice,
        voiceLabel: isAr ? selectedVoice.nameAr : selectedVoice.nameEn,
        emotion,
        pace,
        mode,
        durationSec: res.durationSec,
        audioBase64: res.audioBase64,
        mimeType: res.mimeType || "audio/wav",
      };
      setLatestTrack(item);
      persistHistory([item, ...history]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAr
          ? "حدث خطأ أثناء توليد الصوت."
          : "Failed to generate speech."
      );
    } finally {
      setBusyAction("");
    }
  };

  const handlePreviewVoice = async () => {
    setBusyAction("preview");
    setErrorMsg("");
    try {
      const res = await previewVoice({
        language,
        voiceName: selectedVoice.geminiVoice,
        voicePersonaHint: selectedVoice.personaHint,
        emotion,
        pace,
        customStyle: styleNote.trim() || undefined,
      });
      setLatestTrack({
        id: `prev-${Date.now()}`,
        createdAt: isAr ? "معاينة" : "Preview",
        title: `${isAr ? "معاينة صوت:" : "Voice preview:"} ${
          isAr ? selectedVoice.nameAr : selectedVoice.nameEn
        }`,
        text: "",
        language,
        voiceName: selectedVoice.geminiVoice,
        voiceLabel: isAr ? selectedVoice.nameAr : selectedVoice.nameEn,
        emotion,
        pace,
        mode: "single",
        durationSec: res.durationSec,
        audioBase64: res.audioBase64,
        mimeType: res.mimeType || "audio/wav",
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isAr ? "تعذرت معاينة الصوت." : "Preview failed."
      );
    } finally {
      setBusyAction("");
    }
  };

  const handleTranslateScript = async () => {
    if (!text.trim()) return;
    setBusyAction("translate");
    setErrorMsg("");
    try {
      const res = await translateText({ text: text.trim(), targetLanguage: language });
      setText(res.translatedText);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isAr ? "تعذرت الترجمة." : "Translation failed."
      );
    } finally {
      setBusyAction("");
    }
  };

  const handlePolishScript = async () => {
    if (!text.trim()) return;
    setBusyAction("polish");
    setErrorMsg("");
    try {
      const res = await polishScript({
        text: text.trim(),
        language,
        emotion,
        goal: polishGoal,
      });
      setText(res.polishedText);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isAr ? "تعذر تحسين النص." : "Polish failed."
      );
    } finally {
      setBusyAction("");
    }
  };

  const handleDubFromVideo = (dubText: string, langLabel: string) => {
    setText(dubText);
    const lower = langLabel.toLowerCase();
    const matched = STUDIO_LANGUAGES.find(
      (l) => lower.includes(l.id) || lower.includes(l.labelEn.toLowerCase()) || lower.includes(l.labelAr)
    );
    if (matched) setLanguage(matched.id);
    setMode("single");
    setActiveTab("studio");
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900 transition-colors dark:bg-[#090b0f] dark:text-slate-100">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md dark:border-slate-800/90 dark:bg-[#0d1117]/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Zone 1: Brand */}
          <div className="flex min-w-0 shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
              <AudioWaveform className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <div className="whitespace-nowrap text-sm font-semibold text-slate-900 dark:text-white">
                {t.brand}
              </div>
              <div className="hidden whitespace-nowrap text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {t.subtitle}
              </div>
            </div>
          </div>

          {/* Zone 2: Primary Navigation */}
          <nav className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveTab("studio")}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "studio"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <AudioWaveform className="h-3.5 w-3.5" />
              <span>{t.navStudio}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("video")}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "video"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>{t.navVideo}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "history"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>{t.navLibrary}</span>
              {history.length > 0 && (
                <span className="font-mono text-[10px] tabular-nums text-slate-400">
                  ({history.length})
                </span>
              )}
            </button>
          </nav>

          {/* Zone 3: Language & Theme Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUiLang((prev) => (prev === "ar" ? "en" : "ar"))}
              className="shrink-0 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {isAr ? "EN" : "عربي"}
            </button>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? t.themeLight : t.themeDark}
              className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "studio" && (
          <div className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Editor Column */}
              <div className="space-y-4 lg:col-span-8">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                    <div>
                      <h1 className="text-base font-semibold text-slate-900 dark:text-white">
                        {t.editorTitle}
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {t.editorHint}
                      </p>
                    </div>
                    <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setMode("single")}
                        className={`rounded-md px-2.5 py-1 font-medium transition ${
                          mode === "single"
                            ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {t.singleMode}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode("dialogue")}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                          mode === "dialogue"
                            ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <Users className="h-3 w-3" />
                        <span>{t.dialogueMode}</span>
                      </button>
                    </div>
                  </div>

                  {/* Action Toolbar */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!text.trim() || Boolean(busyAction)}
                        onClick={handleTranslateScript}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {busyAction === "translate" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Languages className="h-3.5 w-3.5" />
                        )}
                        <span>{t.translate}</span>
                      </button>

                      <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                        <select
                          value={polishGoal}
                          onChange={(e) => setPolishGoal(e.target.value as PolishGoal)}
                          aria-label={isAr ? "هدف التحسين" : "Polish goal"}
                          className="bg-transparent px-1.5 py-1 text-xs text-slate-700 outline-none dark:text-slate-200"
                        >
                          {POLISH_GOALS.map((g) => (
                            <option key={g.id} value={g.id} className="dark:bg-slate-900">
                              {isAr ? g.labelAr : g.labelEn}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!text.trim() || Boolean(busyAction)}
                          onClick={handlePolishScript}
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-white px-2 py-1 text-xs font-medium text-slate-800 shadow-sm transition hover:bg-slate-100 disabled:opacity-40 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-700"
                        >
                          {busyAction === "polish" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Wand2 className="h-3.5 w-3.5" />
                          )}
                          <span>{t.polish}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowTranscribeModal(true)}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <FileAudio className="h-3.5 w-3.5" />
                        <span>{t.transcribe}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        {text.length} {t.chars}
                      </span>
                      {text && (
                        <>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() => setText("")}
                            className="hover:text-slate-900 dark:hover:text-white"
                          >
                            {t.clear}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Textareas */}
                  <div className="mt-3 space-y-3">
                    {mode === "dialogue" && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={speaker1Name}
                          onChange={(e) => setSpeaker1Name(e.target.value)}
                          placeholder={t.speaker1}
                          className="w-40 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <span className="text-xs text-slate-400">
                          {isAr ? selectedVoice.nameAr : selectedVoice.nameEn}
                        </span>
                      </div>
                    )}

                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      rows={mode === "dialogue" ? 4 : 7}
                      dir={selectedLanguageObj.dir}
                      placeholder={
                        isAr
                          ? "اكتب النص الذي ترغب في تحويله إلى صوت طبيعي..."
                          : "Type or paste the script you want to turn into natural speech..."
                      }
                      className={`w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:focus:bg-slate-950 ${
                        selectedLanguageObj.fontClass || ""
                      }`}
                    />

                    {mode === "dialogue" && (
                      <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={speaker2Name}
                            onChange={(e) => setSpeaker2Name(e.target.value)}
                            placeholder={t.speaker2}
                            className="w-40 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <select
                            value={speaker2VoiceId}
                            onChange={(e) => setSpeaker2VoiceId(e.target.value)}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            {VOICE_PERSONAS.map((v) => (
                              <option key={v.id} value={v.id}>
                                {isAr ? v.nameAr : v.nameEn}
                              </option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          value={speaker2Text}
                          onChange={(e) => setSpeaker2Text(e.target.value)}
                          rows={3}
                          dir={selectedLanguageObj.dir}
                          placeholder={
                            isAr
                              ? "رد أو مداخلة المتحدث الثاني..."
                              : "Second speaker reply or lines..."
                          }
                          className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:focus:bg-slate-950"
                        />
                      </div>
                    )}
                  </div>

                  {/* Quick samples */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">{t.samples}:</span>
                    {SAMPLE_PHRASES.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          setLanguage(sample.language);
                          setText(sample.text);
                        }}
                        className="rounded-md px-2 py-1 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        {isAr ? sample.titleAr : sample.titleEn}
                      </button>
                    ))}
                  </div>

                  {errorMsg && (
                    <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                </div>

                {/* Output player */}
                {latestTrack && (
                  <AudioPlayerCard
                    uiLang={uiLang}
                    title={latestTrack.title || t.latestOutput}
                    subtitle={`${latestTrack.voiceLabel} · ${latestTrack.createdAt}`}
                    audioBase64={latestTrack.audioBase64}
                    mimeType={latestTrack.mimeType}
                    durationSecHint={latestTrack.durationSec}
                    downloadName={`sada-${latestTrack.id}.wav`}
                  />
                )}
              </div>

              {/* Right Controls Column */}
              <aside className="space-y-4 lg:col-span-4">
                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {t.languageLabel}
                    </span>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageId)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {STUDIO_LANGUAGES.map((l) => (
                        <option key={l.id} value={l.id}>
                          {isAr ? l.labelAr : l.labelEn} ({l.nativeName})
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {t.voiceLabel}
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={handlePreviewVoice}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-600 hover:text-teal-500 disabled:opacity-40 dark:text-teal-400"
                      >
                        {busyAction === "preview" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        <span>{busyAction === "preview" ? t.previewing : t.previewVoice}</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {VOICE_PERSONAS.map((v) => {
                        const active = v.id === voiceId;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setVoiceId(v.id)}
                            className={`rounded-lg border px-2.5 py-2 text-start transition ${
                              active
                                ? "border-teal-500 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40"
                                : "border-slate-200 bg-slate-50/60 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-slate-800/70"
                            }`}
                          >
                            <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {isAr ? v.nameAr : v.nameEn}
                            </div>
                            <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                              {isAr ? v.roleAr : v.roleEn}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {t.emotionLabel}
                      </span>
                      <select
                        value={emotion}
                        onChange={(e) => setEmotion(e.target.value as EmotionId)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {EMOTION_OPTIONS.map((em) => (
                          <option key={em.id} value={em.id}>
                            {isAr ? em.labelAr : em.labelEn}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {t.paceLabel}
                      </span>
                      <select
                        value={pace}
                        onChange={(e) => setPace(e.target.value as PaceId)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {PACE_OPTIONS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {isAr ? p.labelAr : p.labelEn}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {t.styleNote}
                    </span>
                    <input
                      type="text"
                      value={styleNote}
                      onChange={(e) => setStyleNote(e.target.value)}
                      placeholder={t.stylePlaceholder}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={!text.trim() || Boolean(busyAction)}
                    onClick={handleGenerate}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {busyAction === "generate" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    <span>{busyAction === "generate" ? t.generating : t.generate}</span>
                  </button>
                </div>
              </aside>
            </div>
          </div>
        )}

        {activeTab === "video" && (
          <LiveVideoTranslateSection
            uiLang={uiLang}
            onDubTextInStudio={handleDubFromVideo}
          />
        )}

        {activeTab === "history" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.navLibrary}
              </h2>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => persistHistory([])}
                  className="text-xs text-rose-600 hover:underline dark:text-rose-400"
                >
                  {isAr ? "مسح السجل" : "Clear history"}
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                {t.historyEmpty}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {history.map((item) => (
                  <div key={item.id} className="space-y-2">
                    <AudioPlayerCard
                      uiLang={uiLang}
                      title={item.title}
                      subtitle={`${item.voiceLabel} · ${item.createdAt}`}
                      audioBase64={item.audioBase64}
                      mimeType={item.mimeType}
                      durationSecHint={item.durationSec}
                      downloadName={`sada-${item.id}.wav`}
                    />
                    <div className="flex items-center justify-end gap-3 px-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setText(item.text);
                          setLanguage(item.language);
                          setActiveTab("studio");
                        }}
                        className="font-medium text-teal-600 hover:underline dark:text-teal-400"
                      >
                        {t.useInEditor}
                      </button>
                      <button
                        type="button"
                        onClick={() => persistHistory(history.filter((h) => h.id !== item.id))}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.delete}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <TranscribeModal
        open={showTranscribeModal}
        uiLang={uiLang}
        onClose={() => setShowTranscribeModal(false)}
        onInsertText={(inserted) => setText((prev) => (prev.trim() ? `${prev.trim()}\n\n${inserted}` : inserted))}
      />
    </div>
  );
}
