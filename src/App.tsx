import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Eraser,
  FileAudio,
  FileUp,
  Globe,
  Headphones,
  Languages,
  Loader2,
  Mic,
  Moon,
  Music,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { AudioPlayerCard } from "./components/AudioPlayerCard";
import { CustomVoiceModal } from "./components/CustomVoiceModal";
import { PronunciationModal } from "./components/PronunciationModal";
import { TranscribeModal } from "./components/TranscribeModal";
import { LiveVideoTranslateSection } from "./components/LiveVideoTranslateSection";
import {
  ACOUSTIC_SPACE_OPTIONS,
  CHUNK_SIZE_CHARS,
  EMOTION_OPTIONS,
  EXPRESSION_CUES,
  MAX_CHAR_LIMIT,
  MUSIC_PRESETS,
  PACE_OPTIONS,
  PAUSE_PRESETS,
  SAMPLE_PHRASES,
  STUDIO_LANGUAGES,
  UI_COPY,
  VOICE_PERSONAS,
  applyPronunciationRules,
  customSpecToVoicePersona,
  type AcousticSpaceId,
  type BaseVoiceId,
  type BuiltInMusicId,
  type CustomVoiceSpec,
  type EmotionId,
  type LanguageId,
  type PaceId,
  type PronunciationRule,
  type SamplePhrase,
  type UiLang,
} from "./data/studioPresets";
import {
  decodeUploadedAudioFile,
  generateMusicPreviewWavBase64,
  mixVoiceWithBackgroundMusic,
} from "./utils/audioMixer";
import {
  clearAllHistoryClips,
  deleteHistoryClip,
  loadCachedPreview,
  loadCachedSpeechSegment,
  loadCustomVoices,
  loadHistoryClips,
  loadPronunciationRules,
  loadSettings,
  saveCachedPreview,
  saveCachedSpeechSegment,
  saveCustomVoices,
  saveHistoryClip,
  savePronunciationRules,
  saveSettings,
  type StoredHistoryClip,
} from "./utils/storage";
import {
  assembleSpeechAndSilenceWav,
  base64WavToBlob,
  generateSrtFromScript,
  parseScriptWithPauses,
  splitTextIntoChunks,
  stripPauseTokens,
  type AssemblySegment,
} from "./utils/wavUtils";
import {
  GeminiClientError,
  polishScriptClient,
  previewVoiceClient,
  synthesizeSpeechClient,
  translateTextClient,
  type ScriptPolishGoal,
} from "./services/geminiService";

export default function App() {
  const initialSettings = useMemo(() => loadSettings(), []);
  const initialCustomVoices = useMemo(() => loadCustomVoices(), []);
  const initialVoiceIds = useMemo(
    () =>
      new Set([
        ...initialCustomVoices.map((v) => v.id),
        ...VOICE_PERSONAS.map((v) => v.id),
      ]),
    [initialCustomVoices]
  );

  const [theme, setTheme] = useState<"dark" | "light">(
    initialSettings.theme === "light" ? "light" : "dark"
  );
  const [uiLang, setUiLang] = useState<UiLang>(
    initialSettings.uiLang === "en" ? "en" : "ar"
  );
  const t = UI_COPY[uiLang];

  const [mode, setMode] = useState<"single" | "dialogue">(
    initialSettings.mode === "dialogue" ? "dialogue" : "single"
  );
  const [language, setLanguage] = useState<LanguageId>(
    (STUDIO_LANGUAGES.some((l) => l.id === initialSettings.language)
      ? initialSettings.language
      : "arabic") as LanguageId
  );

  const defaultLangObj =
    STUDIO_LANGUAGES.find((l) => l.id === language) ?? STUDIO_LANGUAGES[0];

  const [text, setText] = useState<string>(
    typeof initialSettings.draftText === "string" && initialSettings.draftText.length > 0
      ? initialSettings.draftText
      : defaultLangObj.defaultSample
  );
  const [speaker2Text, setSpeaker2Text] = useState<string>(
    typeof initialSettings.speaker2Text === "string" &&
      initialSettings.speaker2Text.length > 0
      ? initialSettings.speaker2Text
      : defaultLangObj.speaker2DefaultSample
  );

  const [translationEnabled, setTranslationEnabled] = useState<boolean>(
    typeof initialSettings.translationEnabled === "boolean"
      ? initialSettings.translationEnabled
      : true
  );
  const [sourceDraft, setSourceDraft] = useState<string>("");
  const [transliteration, setTransliteration] = useState<string>("");
  const [detectedSource, setDetectedSource] = useState<string>("");
  const [isTranslating, setIsTranslating] = useState<boolean>(false);

  const [customVoices, setCustomVoices] =
    useState<CustomVoiceSpec[]>(initialCustomVoices);
  const [isCustomVoiceModalOpen, setIsCustomVoiceModalOpen] =
    useState<boolean>(false);
  const [editingCustomVoice, setEditingCustomVoice] =
    useState<CustomVoiceSpec | null>(null);

  const [genderFilter, setGenderFilter] = useState<"all" | "male" | "female">("all");
  const [voicePersonaId, setVoicePersonaId] = useState<string>(
    initialSettings.voicePersonaId && initialVoiceIds.has(initialSettings.voicePersonaId)
      ? initialSettings.voicePersonaId
      : "tariq-doc"
  );
  const [speaker2PersonaId, setSpeaker2PersonaId] = useState<string>(
    initialSettings.speaker2PersonaId &&
      initialVoiceIds.has(initialSettings.speaker2PersonaId)
      ? initialSettings.speaker2PersonaId
      : "salma-doc"
  );
  const [emotionId, setEmotionId] = useState<EmotionId>(
    (EMOTION_OPTIONS.some((e) => e.id === initialSettings.emotionId)
      ? initialSettings.emotionId
      : "touching") as EmotionId
  );
  const [paceId, setPaceId] = useState<PaceId>(
    (PACE_OPTIONS.some((p) => p.id === initialSettings.paceId)
      ? initialSettings.paceId
      : "normal") as PaceId
  );
  const [customStyle, setCustomStyle] = useState<string>(
    initialSettings.customStyle ?? ""
  );

  // Background music state
  const [musicId, setMusicId] = useState<BuiltInMusicId>(
    (MUSIC_PRESETS.some((m) => m.id === initialSettings.musicId) &&
    initialSettings.musicId !== "custom"
      ? initialSettings.musicId
      : "none") as BuiltInMusicId
  );
  const [musicVolume, setMusicVolume] = useState<number>(
    typeof initialSettings.musicVolume === "number"
      ? Math.max(0, Math.min(100, initialSettings.musicVolume))
      : 25
  );
  const [musicIntroSec, setMusicIntroSec] = useState<number>(
    typeof initialSettings.musicIntroSec === "number"
      ? Math.max(0, Math.min(5, initialSettings.musicIntroSec))
      : 0
  );
  const [autoDucking, setAutoDucking] = useState<boolean>(
    initialSettings.autoDucking !== false
  );
  const [voiceMastering, setVoiceMastering] = useState<boolean>(
    initialSettings.voiceMastering === true
  );
  const [acousticSpace, setAcousticSpace] = useState<AcousticSpaceId>(
    ACOUSTIC_SPACE_OPTIONS.some((a) => a.id === initialSettings.acousticSpace)
      ? initialSettings.acousticSpace!
      : "dry"
  );
  const [inspectorTab, setInspectorTab] = useState<"voice" | "emotion" | "music">("voice");
  const [customMusicBuffer, setCustomMusicBuffer] = useState<AudioBuffer | null>(null);
  const [customMusicName, setCustomMusicName] = useState<string>("");
  const [isPreviewingMusic, setIsPreviewingMusic] = useState<boolean>(false);
  const [isMixingMusic, setIsMixingMusic] = useState<boolean>(false);
  const musicPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicPreviewUrlRef = useRef<string | null>(null);

  // Studio productivity, pronunciation & filter controls
  const [speaker1Name, setSpeaker1Name] = useState<string>(
    initialSettings.speaker1Name ?? ""
  );
  const [speaker2Name, setSpeaker2Name] = useState<string>(
    initialSettings.speaker2Name ?? ""
  );
  const [pronunciationRules, setPronunciationRules] = useState<PronunciationRule[]>(() =>
    loadPronunciationRules()
  );
  const [isPronunciationModalOpen, setIsPronunciationModalOpen] = useState<boolean>(false);
  const [isTranscribeModalOpen, setIsTranscribeModalOpen] = useState<boolean>(false);
  const [showPolishBar, setShowPolishBar] = useState<boolean>(false);
  const [polishGoal, setPolishGoal] = useState<ScriptPolishGoal>("pauses");
  const [isPolishing, setIsPolishing] = useState<boolean>(false);
  const [scriptUndoSnapshot, setScriptUndoSnapshot] = useState<{
    text: string;
    speaker2Text: string;
  } | null>(null);
  const [showCuesBar, setShowCuesBar] = useState<boolean>(false);
  const [showFindReplace, setShowFindReplace] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>("");
  const [replaceQuery, setReplaceQuery] = useState<string>("");
  const [voiceCatalogSearch, setVoiceCatalogSearch] = useState<string>("");
  const [voiceCatalogGender, setVoiceCatalogGender] = useState<"all" | "male" | "female">("all");
  const [historySearch, setHistorySearch] = useState<string>("");
  const [historyLangFilter, setHistoryLangFilter] = useState<"all" | LanguageId>("all");

  // Generation & Audio output state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [chunkProgress, setChunkProgress] = useState<{
    current: number;
    total: number;
    merging: boolean;
  } | null>(null);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const [rawVoiceBase64, setRawVoiceBase64] = useState<string | null>(null);
  const [finalAudioBase64, setFinalAudioBase64] = useState<string | null>(null);
  const [skipAutoMix, setSkipAutoMix] = useState<boolean>(false);
  const [playTriggerId, setPlayTriggerId] = useState<number>(0);
  const [isCurrentPreview, setIsCurrentPreview] = useState<boolean>(false);
  const [previewedVoiceLabel, setPreviewedVoiceLabel] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [history, setHistory] = useState<StoredHistoryClip[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const speaker2TextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeEditorTargetRef = useRef<"main" | "speaker2">("main");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scriptFileInputRef = useRef<HTMLInputElement | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const previewCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = uiLang;
    document.documentElement.dir = uiLang === "ar" ? "rtl" : "ltr";
  }, [uiLang]);

  useEffect(() => {
    saveSettings({
      theme,
      uiLang,
      language,
      mode,
      voicePersonaId,
      speaker2PersonaId,
      speaker1Name,
      speaker2Name,
      emotionId,
      paceId,
      customStyle,
      draftText: text,
      speaker2Text,
      translationEnabled,
      musicId: musicId === "custom" ? "none" : musicId,
      musicVolume,
      musicIntroSec,
      autoDucking,
      voiceMastering,
      acousticSpace,
    });
  }, [
    theme,
    uiLang,
    language,
    mode,
    voicePersonaId,
    speaker2PersonaId,
    speaker1Name,
    speaker2Name,
    emotionId,
    paceId,
    customStyle,
    text,
    speaker2Text,
    translationEnabled,
    musicId,
    musicVolume,
    musicIntroSec,
    autoDucking,
    voiceMastering,
    acousticSpace,
  ]);

  useEffect(() => {
    saveCustomVoices(customVoices);
  }, [customVoices]);

  useEffect(() => {
    savePronunciationRules(pronunciationRules);
  }, [pronunciationRules]);

  useEffect(() => {
    loadHistoryClips().then((clips) => {
      setHistory(clips);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (musicPreviewUrlRef.current) {
        URL.revokeObjectURL(musicPreviewUrlRef.current);
      }
    };
  }, []);

  // Dynamically mix raw voice with active mastering, room acoustics, and music (zero API cost!)
  useEffect(() => {
    if (!rawVoiceBase64) {
      setFinalAudioBase64(null);
      return;
    }

    const hasMusic =
      musicId !== "none" &&
      musicVolume > 0 &&
      (musicId !== "custom" || Boolean(customMusicBuffer));

    if (
      skipAutoMix ||
      isCurrentPreview ||
      (!hasMusic && !voiceMastering && acousticSpace === "dry")
    ) {
      setFinalAudioBase64(rawVoiceBase64);
      setIsMixingMusic(false);
      return;
    }

    let cancelled = false;
    setIsMixingMusic(true);

    const timer = window.setTimeout(async () => {
      try {
        const mixed = await mixVoiceWithBackgroundMusic({
          voiceBase64: rawVoiceBase64,
          musicId,
          customMusicBuffer,
          musicVolumePercent: musicVolume,
          musicIntroSec,
          autoDucking,
          voiceMastering,
          acousticSpace,
        });
        if (!cancelled) {
          setFinalAudioBase64(mixed);
        }
      } catch (err) {
        if (!cancelled) {
          setFinalAudioBase64(rawVoiceBase64);
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to mix background music."
          );
        }
      } finally {
        if (!cancelled) {
          setIsMixingMusic(false);
        }
      }
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    rawVoiceBase64,
    skipAutoMix,
    isCurrentPreview,
    musicId,
    customMusicBuffer,
    musicVolume,
    musicIntroSec,
    autoDucking,
    voiceMastering,
    acousticSpace,
  ]);

  const activeLanguage = useMemo(
    () => STUDIO_LANGUAGES.find((l) => l.id === language) ?? STUDIO_LANGUAGES[0],
    [language]
  );

  const allVoices = useMemo(
    () => [...customVoices.map(customSpecToVoicePersona), ...VOICE_PERSONAS],
    [customVoices]
  );

  const customVoicesAsPersonas = useMemo(
    () => allVoices.filter((v) => v.isCustom),
    [allVoices]
  );

  const filteredVoices = useMemo(() => {
    if (genderFilter === "all") return allVoices;
    return allVoices.filter((v) => v.gender === genderFilter);
  }, [allVoices, genderFilter]);

  const filteredCustomVoices = useMemo(
    () => filteredVoices.filter((v) => v.isCustom),
    [filteredVoices]
  );

  const filteredBuiltInVoices = useMemo(
    () => filteredVoices.filter((v) => !v.isCustom),
    [filteredVoices]
  );

  const activeVoice = useMemo(
    () => allVoices.find((v) => v.id === voicePersonaId) ?? allVoices[0],
    [allVoices, voicePersonaId]
  );

  const activeVoice2 = useMemo(
    () =>
      allVoices.find((v) => v.id === speaker2PersonaId) ??
      VOICE_PERSONAS[4] ??
      allVoices[0],
    [allVoices, speaker2PersonaId]
  );

  const activeEmotion = useMemo(
    () => EMOTION_OPTIONS.find((e) => e.id === emotionId) ?? EMOTION_OPTIONS[0],
    [emotionId]
  );

  const activePace = useMemo(
    () => PACE_OPTIONS.find((p) => p.id === paceId) ?? PACE_OPTIONS[2],
    [paceId]
  );

  const activeMusicPreset = useMemo(
    () => MUSIC_PRESETS.find((m) => m.id === musicId) ?? MUSIC_PRESETS[0],
    [musicId]
  );

  const activeAcousticPreset = useMemo(
    () => ACOUSTIC_SPACE_OPTIONS.find((a) => a.id === acousticSpace) ?? ACOUSTIC_SPACE_OPTIONS[0],
    [acousticSpace]
  );

  const catalogVoices = useMemo(() => {
    const q = voiceCatalogSearch.trim().toLowerCase();
    return allVoices.filter((v) => {
      if (voiceCatalogGender !== "all" && v.gender !== voiceCatalogGender) {
        return false;
      }
      if (!q) return true;
      return (
        v.arName.toLowerCase().includes(q) ||
        v.enName.toLowerCase().includes(q) ||
        v.arDescription.toLowerCase().includes(q) ||
        v.enDescription.toLowerCase().includes(q) ||
        v.arBestFor.toLowerCase().includes(q) ||
        v.enBestFor.toLowerCase().includes(q)
      );
    });
  }, [allVoices, voiceCatalogGender, voiceCatalogSearch]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((item) => {
      if (historyLangFilter !== "all" && item.language !== historyLangFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        (item.speaker2Text ?? "").toLowerCase().includes(q) ||
        (item.voiceLabel ?? "").toLowerCase().includes(q) ||
        item.language.toLowerCase().includes(q)
      );
    });
  }, [history, historyLangFilter, historySearch]);

  const estimatedSpeechSegments = useMemo(() => {
    const trimmed = text.trim();
    if (!trimmed) return 0;
    if (mode === "dialogue") {
      return splitTextIntoChunks(stripPauseTokens(trimmed), CHUNK_SIZE_CHARS).length;
    }
    return parseScriptWithPauses(trimmed, CHUNK_SIZE_CHARS).filter(
      (s) => s.type === "speech"
    ).length;
  }, [text, mode]);

  const scriptMetrics = useMemo(() => {
    const combined =
      mode === "dialogue" ? `${text}\n${speaker2Text}`.trim() : text.trim();
    const clean = stripPauseTokens(combined);
    const wordCount = clean ? clean.split(/\s+/).filter(Boolean).length : 0;

    const pauseRegex = /\[pause\s*:\s*(\d+(?:\.\d+)?)\s*s?\]/gi;
    let pauseCount = 0;
    let pauseTotalSec = 0;
    let match: RegExpExecArray | null;
    while ((match = pauseRegex.exec(text)) !== null) {
      const sec = Number.parseFloat(match[1]);
      if (Number.isFinite(sec) && sec > 0) {
        pauseCount += 1;
        pauseTotalSec += Math.min(30, Math.max(0.1, sec));
      }
    }

    const wpm =
      paceId === "very_slow"
        ? 105
        : paceId === "slow"
        ? 122
        : paceId === "fast"
        ? 162
        : 138;
    const speechSec = wordCount > 0 ? Math.max(1, Math.round((wordCount / wpm) * 60)) : 0;
    const totalEstSec = Math.round(speechSec + (mode === "single" ? pauseTotalSec : 0));
    const estMins = Math.floor(totalEstSec / 60);
    const estRemSecs = totalEstSec % 60;

    return {
      wordCount,
      pauseCount,
      pauseTotalSec: Math.round(pauseTotalSec * 10) / 10,
      formattedEstDuration: `${estMins}:${String(estRemSecs).padStart(2, "0")}`,
    };
  }, [text, speaker2Text, mode, paceId]);

  const handleLanguageChange = (nextLang: LanguageId) => {
    setLanguage(nextLang);
    const preset = STUDIO_LANGUAGES.find((l) => l.id === nextLang);
    if (preset) {
      setText(preset.defaultSample);
      setSpeaker2Text(preset.speaker2DefaultSample);
      setTransliteration("");
      setDetectedSource("");
    }
    setImportNotice(null);
    setErrorMessage(null);
  };

  const handleGenderFilterChange = (nextGender: "all" | "male" | "female") => {
    setGenderFilter(nextGender);
    if (nextGender !== "all" && activeVoice.gender !== nextGender) {
      const firstMatch = allVoices.find((v) => v.gender === nextGender);
      if (firstMatch) setVoicePersonaId(firstMatch.id);
    }
  };

  const handleOpenCreateCustomVoice = () => {
    setEditingCustomVoice(null);
    setIsCustomVoiceModalOpen(true);
  };

  const handleOpenEditCustomVoice = (spec: CustomVoiceSpec) => {
    setEditingCustomVoice(spec);
    setIsCustomVoiceModalOpen(true);
  };

  const handleSaveCustomVoice = (spec: CustomVoiceSpec) => {
    setCustomVoices((prev) => {
      const exists = prev.some((v) => v.id === spec.id);
      if (exists) {
        return prev.map((v) => (v.id === spec.id ? spec : v));
      }
      return [spec, ...prev];
    });
    setVoicePersonaId(spec.id);
    if (genderFilter !== "all" && genderFilter !== spec.gender) {
      setGenderFilter("all");
    }
    setIsCustomVoiceModalOpen(false);
    setEditingCustomVoice(null);
  };

  const handleDeleteCustomVoice = (id: string) => {
    setCustomVoices((prev) => prev.filter((v) => v.id !== id));
    if (voicePersonaId === id) {
      setVoicePersonaId("tariq-doc");
    }
    if (speaker2PersonaId === id) {
      setSpeaker2PersonaId("salma-doc");
    }
  };

  const handleTestCustomVoicePreview = async ({
    baseVoice,
    personaHint,
  }: {
    baseVoice: BaseVoiceId;
    personaHint: string;
  }): Promise<{ audioBase64?: string; error?: string }> => {
    try {
      const data = await previewVoiceClient({
        language,
        voiceName: baseVoice,
        voicePersonaHint: personaHint,
        emotion: emotionId,
        pace: paceId,
        customStyle,
        isCustomVoice: true,
      });
      return { audioBase64: data.audioBase64 };
    } catch (err) {
      return {
        error: formatApiError(err, "Failed to preview voice."),
      };
    }
  };

  const handleInsertPause = (token: string) => {
    const useSpeaker2 =
      mode === "dialogue" && activeEditorTargetRef.current === "speaker2";
    const targetEl = useSpeaker2 ? speaker2TextareaRef.current : textareaRef.current;
    const currentValue = useSpeaker2 ? speaker2Text : text;
    const setter = useSpeaker2 ? setSpeaker2Text : setText;

    if (!targetEl) {
      const next = `${currentValue.trimEnd()} ${token} `.slice(0, MAX_CHAR_LIMIT);
      setter(next);
      return;
    }

    const start = targetEl.selectionStart ?? currentValue.length;
    const end = targetEl.selectionEnd ?? currentValue.length;
    const before = currentValue.slice(0, start);
    const after = currentValue.slice(end);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needsTrailingSpace = after.length > 0 && !/^\s/.test(after);

    const insertion = `${needsLeadingSpace ? " " : ""}${token}${
      needsTrailingSpace ? " " : " "
    }`;
    const updated = `${before}${insertion}${after}`.slice(0, MAX_CHAR_LIMIT);
    setter(updated);

    requestAnimationFrame(() => {
      targetEl.focus();
      const caret = Math.min(updated.length, start + insertion.length);
      targetEl.setSelectionRange(caret, caret);
    });
  };

  const pushUndoSnapshot = () => {
    setScriptUndoSnapshot({ text, speaker2Text });
  };

  const handleUndoScript = () => {
    if (!scriptUndoSnapshot) return;
    setText(scriptUndoSnapshot.text);
    setSpeaker2Text(scriptUndoSnapshot.speaker2Text);
    setScriptUndoSnapshot(null);
  };

  const handleClearPauses = () => {
    pushUndoSnapshot();
    const cleanPauses = (val: string) =>
      val
        .replace(/[ \t]*\[pause\s*:\s*\d+(?:\.\d+)?\s*s?\][ \t]*/gi, " ")
        .replace(/ {2,}/g, " ")
        .trim();
    setText((prev) => cleanPauses(prev));
    if (mode === "dialogue") {
      setSpeaker2Text((prev) => cleanPauses(prev));
    }
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    pushUndoSnapshot();
    setText((prev) => prev.split(findQuery).join(replaceQuery));
    if (mode === "dialogue") {
      setSpeaker2Text((prev) => prev.split(findQuery).join(replaceQuery));
    }
  };

  const handlePolishScript = async () => {
    const trimmed = text.trim();
    if (!trimmed || isPolishing || isGenerating) return;

    setIsPolishing(true);
    setErrorMessage(null);
    pushUndoSnapshot();

    try {
      const res1 = await polishScriptClient({
        text: trimmed,
        language,
        emotion: emotionId,
        goal: polishGoal,
      });
      if (res1.polishedText) {
        setText(res1.polishedText.slice(0, MAX_CHAR_LIMIT));
      }
      if (mode === "dialogue" && speaker2Text.trim()) {
        const res2 = await polishScriptClient({
          text: speaker2Text.trim(),
          language,
          emotion: emotionId,
          goal: polishGoal,
        });
        if (res2.polishedText) {
          setSpeaker2Text(res2.polishedText.slice(0, MAX_CHAR_LIMIT));
        }
      }
    } catch (err) {
      setErrorMessage(formatApiError(err, "Failed to polish script."));
    } finally {
      setIsPolishing(false);
    }
  };

  const handleAddPronunciationRule = (term: string, spokenAs: string) => {
    setPronunciationRules((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        term,
        spokenAs,
        enabled: true,
      },
      ...prev,
    ]);
  };

  const handleTogglePronunciationRule = (id: string) => {
    setPronunciationRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const handleDeletePronunciationRule = (id: string) => {
    setPronunciationRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSwapDialogueSpeakers = () => {
    pushUndoSnapshot();
    setText(speaker2Text);
    setSpeaker2Text(text);
    setVoicePersonaId(speaker2PersonaId);
    setSpeaker2PersonaId(voicePersonaId);
    setSpeaker1Name(speaker2Name);
    setSpeaker2Name(speaker1Name);
  };

  const handleDownloadSrt = (durationSec: number) => {
    const hasMusic =
      musicId !== "none" &&
      musicVolume > 0 &&
      (musicId !== "custom" || Boolean(customMusicBuffer));
    const introOffsetSec = hasMusic ? musicIntroSec : 0;

    const srt = generateSrtFromScript({
      text,
      speaker2Text,
      mode,
      totalDurationSec: durationSec > 0 ? durationSec : 10,
      introOffsetSec,
    });
    if (!srt) return;
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `subtitles-${language}-${Date.now()}.srt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleImportScriptFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMessage(null);
    setImportNotice(null);

    try {
      let content = await file.text();
      if (file.name.toLowerCase().endsWith(".srt")) {
        content = content
          .replace(/\r\n/g, "\n")
          .split("\n")
          .filter(
            (line) =>
              !/^\d+$/.test(line.trim()) &&
              !/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(line.trim())
          )
          .join("\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
      } else {
        content = content.trim();
      }

      if (!content) return;
      pushUndoSnapshot();

      if (content.length > MAX_CHAR_LIMIT) {
        setText(content.slice(0, MAX_CHAR_LIMIT));
        setImportNotice(t.importTruncatedNotice);
      } else {
        setText(content);
      }
    } catch {
      setErrorMessage(
        uiLang === "ar"
          ? "تعذر قراءة الملف النصي المحدد."
          : "Could not read the selected text file."
      );
    }
  };

  const handleEditorKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      if (!isGenerating && text.trim()) {
        handleGenerateSpeech();
      }
    }
  };

  const handleMusicFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);

    try {
      const decoded = await decodeUploadedAudioFile(file);
      setCustomMusicBuffer(decoded);
      setCustomMusicName(file.name);
      setMusicId("custom");
    } catch {
      setErrorMessage(
        uiLang === "ar"
          ? "تعذر قراءة الملف الموسيقي المرفوع. يرجى اختيار ملف MP3 أو WAV أو OGG صالح."
          : "Could not decode the uploaded audio file. Please choose a valid MP3, WAV, or OGG file."
      );
    }
  };

  const handleStopMusicPreview = () => {
    if (musicPreviewAudioRef.current) {
      musicPreviewAudioRef.current.pause();
      musicPreviewAudioRef.current.currentTime = 0;
    }
    setIsPreviewingMusic(false);
  };

  const handleToggleMusicPreview = async () => {
    if (isPreviewingMusic) {
      handleStopMusicPreview();
      return;
    }
    if (musicId === "none") return;
    if (musicId === "custom" && !customMusicBuffer) {
      fileInputRef.current?.click();
      return;
    }

    setErrorMessage(null);
    setIsPreviewingMusic(true);

    try {
      const previewWav = await generateMusicPreviewWavBase64({
        musicId: musicId as Exclude<BuiltInMusicId, "none">,
        customBuffer: customMusicBuffer,
        volumePercent: Math.max(20, musicVolume),
      });
      const blob = base64WavToBlob(previewWav);
      const url = URL.createObjectURL(blob);

      if (musicPreviewUrlRef.current) {
        URL.revokeObjectURL(musicPreviewUrlRef.current);
      }
      musicPreviewUrlRef.current = url;

      if (musicPreviewAudioRef.current) {
        musicPreviewAudioRef.current.src = url;
        await musicPreviewAudioRef.current.play();
      }
    } catch {
      setIsPreviewingMusic(false);
      setErrorMessage(
        uiLang === "ar"
          ? "تعذر تشغيل معاينة الموسيقى."
          : "Could not play background music preview."
      );
    }
  };

  const formatApiError = (err: unknown, fallback: string): string => {
    if (err instanceof GeminiClientError) {
      if (err.code === "MISSING_API_KEY") {
        return uiLang === "ar"
          ? "مفتاح Gemini API غير مضبوط على الخادم. يرجى التحقق من المفتاح في لوحة Settings > Secrets."
          : "Gemini API key is not configured on the server. Please check your key in Settings > Secrets.";
      }

      const isQuota =
        err.status === 429 ||
        err.code === "QUOTA_EXCEEDED" ||
        /RESOURCE_EXHAUSTED|quota|rate limit/i.test(err.message);

      if (isQuota) {
        const rawWait = err.retryAfter?.trim() || "";
        const secMatch = rawWait.match(/^(\d+)\s*s$/i);
        const formattedWait = secMatch
          ? uiLang === "ar"
            ? `${secMatch[1]} ثانية`
            : `${secMatch[1]}s`
          : rawWait;
        const waitNote = formattedWait ? ` (${formattedWait})` : "";
        const isDailyQuota =
          /PerDay|FreeTier|retry in \d+h/i.test(err.message) ||
          (rawWait ? /\d+h/i.test(rawWait) : false);

        if (isDailyQuota) {
          return uiLang === "ar"
            ? `تم استنفاد الحصة اليومية المجانية لمحركات توليد الصوت المتاحة${waitNote}. يمكنك تحديد مفتاح API مدفوع من لوحة Settings > Secrets للحصول على سعة أعلى دون انقطاع.`
            : `Daily Free Tier quota was reached across the available speech engines${waitNote}. You can select a billing-enabled API key in Settings > Secrets for higher limits.`;
        }

        return uiLang === "ar"
          ? `تم الوصول مؤقتاً لحد سرعة الطلبات${waitNote}. يرجى الانتظار بضع ثوانٍ والمحاولة مجدداً، أو اختيار مفتاح مدفوع في Settings > Secrets.`
          : `Temporary rate limit reached${waitNote}. Please wait a few seconds and try again, or use a billing-enabled key in Settings > Secrets.`;
      }

      const isOverloaded =
        err.code === "MODEL_OVERLOADED" ||
        err.status === 503 ||
        /high demand|overloaded|spikes? in demand|temporarily unavailable|SERVICE_UNAVAILABLE|UNAVAILABLE/i.test(
          err.message
        );
      if (isOverloaded) {
        return uiLang === "ar"
          ? "النموذج يشهد ضغطاً مؤقتاً مرتفعاً حالياً (عادةً ما يزول خلال لحظات). تم التبديل تلقائياً بين النماذج البديلة، يرجى إعادة المحاولة بعد بضع ثوانٍ."
          : "The AI model is temporarily experiencing high demand (usually brief). Automatic fallback models were also busy—please retry in a few seconds.";
      }

      if (
        err.status === 403 ||
        (err.status === 400 &&
          /API_KEY_INVALID|PERMISSION_DENIED|API key not valid/i.test(err.message))
      ) {
        return uiLang === "ar"
          ? "مفتاح Gemini API غير صالح أو يفتقر للصلاحيات المطلوبة. يرجى مراجعته في لوحة Settings > Secrets."
          : "Gemini API key is invalid or missing permissions. Please check it in Settings > Secrets.";
      }

      if (
        err.code === "INVALID_RESPONSE" ||
        /Received an invalid response from the server/i.test(err.message)
      ) {
        return uiLang === "ar"
          ? "استجاب الخادم بصيغة غير صالحة أو أُعيد توجيه الطلب مؤقتاً. يرجى تحديث الصفحة والمحاولة مجدداً."
          : "The server returned an unexpected non-JSON response. Please refresh the page and try again.";
      }

      if (
        err.code === "NETWORK_ERROR" ||
        /failed to fetch|fetch failed|load failed|network connection|networkerror/i.test(
          err.message
        )
      ) {
        return uiLang === "ar"
          ? "تعذر الاتصال بالخادم مؤقتاً. تأكد من استقرار الإنترنت أو انتظر لحظة ثم أعد المحاولة."
          : "Could not reach the server temporarily. Please check your connection or retry in a moment.";
      }

      return err.message || fallback;
    }

    if (err instanceof Error) {
      if (
        /failed to fetch|fetch failed|load failed|networkerror|err_network/i.test(
          err.message
        )
      ) {
        return uiLang === "ar"
          ? "تعذر الاتصال بالخادم مؤقتاً. تأكد من استقرار الإنترنت أو انتظر لحظة ثم أعد المحاولة."
          : "Could not reach the server temporarily. Please check your connection or retry in a moment.";
      }
      return err.message || fallback;
    }
    return fallback;
  };

  const handleTranslate = async () => {
    const trimmed = sourceDraft.trim();
    if (!trimmed || isTranslating) return;

    if (trimmed.length > MAX_CHAR_LIMIT) {
      setErrorMessage(
        uiLang === "ar"
          ? `النص يتجاوز الحد الأقصى المسموح به (${MAX_CHAR_LIMIT.toLocaleString()} حرف).`
          : `Text exceeds the ${MAX_CHAR_LIMIT.toLocaleString()} character limit.`
      );
      return;
    }

    setIsTranslating(true);
    setErrorMessage(null);

    try {
      const data = await translateTextClient({
        text: trimmed,
        targetLanguage: language,
      });

      if (data.translatedText) {
        setText(data.translatedText.slice(0, MAX_CHAR_LIMIT));
      }
      setTransliteration(data.transliteration || "");
      setDetectedSource(data.detectedSourceLanguage || "");
    } catch (err) {
      setErrorMessage(formatApiError(err, "Translation request failed."));
    } finally {
      setIsTranslating(false);
    }
  };

  const handlePreviewVoice = async (targetPersonaId: string) => {
    if (previewingVoiceId || isGenerating) return;

    const persona =
      allVoices.find((v) => v.id === targetPersonaId) ?? activeVoice;

    const cacheKey = `${persona.id}|${persona.baseVoice}|${persona.personaHint}|${language}|${emotionId}|${paceId}|${customStyle.trim()}`;
    const label =
      uiLang === "ar"
        ? persona.arName.split("—")[0].trim()
        : persona.enName.split("—")[0].trim();

    const memoryCached = previewCacheRef.current.get(cacheKey);
    if (memoryCached) {
      setRawVoiceBase64(memoryCached);
      setFinalAudioBase64(memoryCached);
      setIsCurrentPreview(true);
      setPreviewedVoiceLabel(label);
      setPlayTriggerId((n) => n + 1);
      setErrorMessage(null);
      return;
    }

    setPreviewingVoiceId(persona.id);
    setErrorMessage(null);

    try {
      const idbCached = await loadCachedPreview(cacheKey);
      if (idbCached) {
        previewCacheRef.current.set(cacheKey, idbCached);
        setRawVoiceBase64(idbCached);
        setFinalAudioBase64(idbCached);
        setIsCurrentPreview(true);
        setPreviewedVoiceLabel(label);
        setPlayTriggerId((n) => n + 1);
        return;
      }

      const data = await previewVoiceClient({
        language,
        voiceName: persona.baseVoice,
        voicePersonaHint: persona.personaHint,
        emotion: emotionId,
        pace: paceId,
        customStyle,
        isCustomVoice: Boolean(persona.isCustom),
      });

      previewCacheRef.current.set(cacheKey, data.audioBase64);
      await saveCachedPreview(cacheKey, data.audioBase64);
      setRawVoiceBase64(data.audioBase64);
      setFinalAudioBase64(data.audioBase64);
      setIsCurrentPreview(true);
      setPreviewedVoiceLabel(label);
      setPlayTriggerId((n) => n + 1);
    } catch (err) {
      setErrorMessage(formatApiError(err, "Failed to preview voice."));
    } finally {
      setPreviewingVoiceId(null);
    }
  };

  const handleCancelGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsGenerating(false);
    setChunkProgress(null);
  };

  const handleGenerateSpeech = async () => {
    const trimmed1 = text.trim();
    const trimmed2 = speaker2Text.trim();
    if (!trimmed1 || isGenerating) return;

    if (trimmed1.length > MAX_CHAR_LIMIT) {
      setErrorMessage(
        uiLang === "ar"
          ? `النص يتجاوز الحد الأقصى (${MAX_CHAR_LIMIT.toLocaleString()} حرف).`
          : `Text exceeds the ${MAX_CHAR_LIMIT.toLocaleString()} character limit.`
      );
      return;
    }

    if (mode === "dialogue" && !trimmed2) {
      setErrorMessage(
        uiLang === "ar"
          ? "يرجى إدخال نص المتحدث الثاني في وضع الحوار الثنائي."
          : "Please enter text for the second speaker in dialogue mode."
      );
      return;
    }

    handleStopMusicPreview();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsGenerating(true);
    setErrorMessage(null);

    const hasVocalCueSyntax = (value: string) =>
      /<\s*(breath|laugh|gasp|sigh)\s*>|\|[^|\n]+\|/i.test(value);

    const spokenScript1 = applyPronunciationRules(trimmed1, pronunciationRules);
    const spokenScript2 = applyPronunciationRules(trimmed2, pronunciationRules);
    const resolvedSpeaker1Name = speaker1Name.trim().slice(0, 60) || "Speaker 1";
    const resolvedSpeaker2Name = speaker2Name.trim().slice(0, 60) || "Speaker 2";

    try {
      const synthesizeWithSegmentCache = async (
        synthParams: Parameters<typeof synthesizeSpeechClient>[0]
      ): Promise<string> => {
        const cacheKey = JSON.stringify([
          synthParams.mode,
          synthParams.language,
          synthParams.voiceName,
          synthParams.voicePersonaHint ?? "",
          synthParams.emotion,
          synthParams.pace,
          synthParams.style ?? "",
          Boolean(synthParams.isCustomVoice),
          synthParams.text,
          synthParams.speaker1Name ?? "",
          synthParams.speaker2Name ?? "",
          synthParams.speaker2VoiceName ?? "",
          synthParams.speaker2VoicePersonaHint ?? "",
          synthParams.speaker2Text ?? "",
        ]);

        const cachedBase64 = await loadCachedSpeechSegment(cacheKey);
        if (cachedBase64) {
          return cachedBase64;
        }

        const data = await synthesizeSpeechClient(synthParams);
        await saveCachedSpeechSegment(cacheKey, data.audioBase64);
        return data.audioBase64;
      };

      let assembledVoiceBase64 = "";

      if (mode === "dialogue") {
        const clean1 = stripPauseTokens(spokenScript1);
        const clean2 = stripPauseTokens(spokenScript2);
        const chunks1 = splitTextIntoChunks(clean1, CHUNK_SIZE_CHARS);
        const chunks2 = splitTextIntoChunks(clean2, CHUNK_SIZE_CHARS);
        const totalSteps = Math.max(chunks1.length, chunks2.length);
        const segments: AssemblySegment[] = [];

        for (let i = 0; i < totalSteps; i++) {
          if (controller.signal.aborted) return;
          setChunkProgress({ current: i + 1, total: totalSteps, merging: false });

          const part1 = chunks1[i] ?? "";
          const part2 = chunks2[i] ?? "";

          if (part1 && part2) {
            const audioBase64 = await synthesizeWithSegmentCache({
              text: part1,
              language,
              voiceName: activeVoice.baseVoice,
              voicePersonaHint: activeVoice.personaHint,
              emotion: emotionId,
              pace: paceId,
              style: customStyle,
              mode: "dialogue",
              speaker1Name: resolvedSpeaker1Name,
              speaker2Name: resolvedSpeaker2Name,
              speaker2VoiceName: activeVoice2.baseVoice,
              speaker2VoicePersonaHint: activeVoice2.personaHint,
              speaker2Text: part2,
              signal: controller.signal,
            });
            segments.push({ type: "wav", base64: audioBase64 });
          } else {
            const singlePart = part1 || part2;
            const singlePersona = part1 ? activeVoice : activeVoice2;
            const audioBase64 = await synthesizeWithSegmentCache({
              text: singlePart,
              language,
              voiceName: singlePersona.baseVoice,
              voicePersonaHint: singlePersona.personaHint,
              emotion: emotionId,
              pace: paceId,
              style: customStyle,
              mode: "single",
              isCustomVoice:
                Boolean(singlePersona.isCustom) || hasVocalCueSyntax(singlePart),
              signal: controller.signal,
            });
            segments.push({ type: "wav", base64: audioBase64 });
          }
        }

        if (controller.signal.aborted) return;
        setChunkProgress({ current: totalSteps, total: totalSteps, merging: true });
        assembledVoiceBase64 = assembleSpeechAndSilenceWav(segments);
      } else {
        const parsedSegments = parseScriptWithPauses(spokenScript1, CHUNK_SIZE_CHARS);
        const speechSegments = parsedSegments.filter((s) => s.type === "speech");

        if (speechSegments.length === 0) {
          throw new Error(
            uiLang === "ar"
              ? "يرجى كتابة نص منطوق بجانب وقفات الصمت."
              : "Please include spoken text alongside pause markers."
          );
        }

        const totalSpeech = speechSegments.length;
        let speechIndex = 0;
        const assemblySegments: AssemblySegment[] = [];

        for (const seg of parsedSegments) {
          if (controller.signal.aborted) return;

          if (seg.type === "silence") {
            assemblySegments.push({ type: "silence", durationSec: seg.durationSec });
          } else {
            speechIndex += 1;
            setChunkProgress({
              current: speechIndex,
              total: totalSpeech,
              merging: false,
            });

            const audioBase64 = await synthesizeWithSegmentCache({
              text: seg.text,
              language,
              voiceName: activeVoice.baseVoice,
              voicePersonaHint: activeVoice.personaHint,
              emotion: emotionId,
              pace: paceId,
              style: customStyle,
              mode: "single",
              isCustomVoice:
                Boolean(activeVoice.isCustom) || hasVocalCueSyntax(seg.text),
              signal: controller.signal,
            });
            assemblySegments.push({ type: "wav", base64: audioBase64 });
          }
        }

        if (controller.signal.aborted) return;
        setChunkProgress({ current: totalSpeech, total: totalSpeech, merging: true });
        assembledVoiceBase64 = assembleSpeechAndSilenceWav(assemblySegments);
      }

      if (!assembledVoiceBase64) {
        throw new Error("No audio generated.");
      }

      // Mix immediately with mastering, room acoustics, and background music if enabled
      const hasMusic =
        musicId !== "none" &&
        musicVolume > 0 &&
        (musicId !== "custom" || Boolean(customMusicBuffer));
      let initialMixed = assembledVoiceBase64;
      if (hasMusic || voiceMastering || acousticSpace !== "dry") {
        initialMixed = await mixVoiceWithBackgroundMusic({
          voiceBase64: assembledVoiceBase64,
          musicId,
          customMusicBuffer,
          musicVolumePercent: musicVolume,
          musicIntroSec,
          autoDucking,
          voiceMastering,
          acousticSpace,
        });
      }

      setSkipAutoMix(false);
      setIsCurrentPreview(false);
      setPreviewedVoiceLabel(null);
      setRawVoiceBase64(assembledVoiceBase64);
      setFinalAudioBase64(initialMixed);
      setPlayTriggerId((n) => n + 1);

      const clip: StoredHistoryClip = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        createdAt: new Date().toLocaleTimeString(uiLang === "ar" ? "ar-EG" : "en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        language,
        mode,
        voicePersonaId,
        voiceLabel: activeVoiceShortName,
        speaker2PersonaId: mode === "dialogue" ? speaker2PersonaId : undefined,
        emotionId,
        paceId,
        musicLabel: activeMusicLabel,
        text: trimmed1,
        speaker2Text: mode === "dialogue" ? trimmed2 : undefined,
        audioBase64: initialMixed,
      };

      await saveHistoryClip(clip);
      setHistory((prev) => [clip, ...prev].slice(0, 20));
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setErrorMessage(formatApiError(err, "Failed to synthesize speech."));
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
      setChunkProgress(null);
    }
  };

  const handleLoadSample = (sample: SamplePhrase) => {
    setLanguage(sample.language);
    setEmotionId(sample.emotion);
    setMode(sample.mode);
    setText(sample.text);
    if (sample.mode === "dialogue" && sample.speaker2Text) {
      setSpeaker2Text(sample.speaker2Text);
    }
    setTransliteration("");
    setDetectedSource("");
    setErrorMessage(null);
    document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleCopyText = async (value: string, id: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadHistoryWav = (item: StoredHistoryClip) => {
    const blob = base64WavToBlob(item.audioBase64);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `voice-${item.language}-${item.id}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleDeleteHistoryItem = async (id: string) => {
    await deleteHistoryClip(id);
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = async () => {
    await clearAllHistoryClips();
    setHistory([]);
  };

  const activeVoiceShortName =
    uiLang === "ar"
      ? activeVoice.arName.split("—")[0].trim()
      : activeVoice.enName.split("—")[0].trim();

  const activeMusicLabel =
    musicId === "none"
      ? undefined
      : musicId === "custom"
      ? customMusicName || activeMusicPreset.arLabel
      : uiLang === "ar"
      ? activeMusicPreset.arLabel
      : activeMusicPreset.enLabel;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex flex-col transition-colors duration-150">
      <audio
        ref={musicPreviewAudioRef}
        onEnded={() => setIsPreviewingMusic(false)}
        className="hidden"
      />

      {/* Top Bar */}
      <header className="bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-zinc-800 sticky top-0 z-20">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#studio"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 whitespace-nowrap shrink-0"
          >
            {t.brand}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-zinc-400">
            <a
              href="#studio"
              className="hover:text-slate-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navStudio}
            </a>
            <a
              href="#video-live-translate"
              className="hover:text-slate-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navVideoTranslate}
            </a>
            <a
              href="#examples"
              className="hover:text-slate-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navExamples}
            </a>
            <a
              href="#voices"
              className="hover:text-slate-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navVoices}
            </a>
            <a
              href="#history"
              className="hover:text-slate-900 dark:hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navHistory}
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
              aria-label={theme === "dark" ? t.themeToLight : t.themeToDark}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
              <span>{theme === "dark" ? t.themeToLight : t.themeToDark}</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateSpeech}
              disabled={isGenerating || !text.trim()}
              className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isGenerating ? t.generatingBtn : t.navCta}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero & Workspace Controls */}
        <section id="studio" className="max-w-[1200px] mx-auto px-6 pt-10 pb-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200 dark:border-zinc-800">
            <div className="max-w-2xl">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50 text-balance">
                {t.heroTitle}
              </h1>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
                {t.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-zinc-900 border border-transparent dark:border-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode("single")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === "single"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  {t.modeSingle}
                </button>
                <button
                  type="button"
                  onClick={() => setMode("dialogue")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === "dialogue"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  {t.modeDialogue}
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-zinc-900 border border-transparent dark:border-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setUiLang("ar")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    uiLang === "ar"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  العربية
                </button>
                <button
                  type="button"
                  onClick={() => setUiLang("en")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    uiLang === "en"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                  }`}
                >
                  English
                </button>
              </div>
            </div>
          </div>

          {/* 2-Column Organized Studio Grid */}
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left/Start Column: Language Select, Instant Translation, Pause Bar & Script Editor */}
            <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col gap-5">
              {/* Compact Language Select + Translation Switch */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <label
                    htmlFor="studio-language-select"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
                  >
                    <Globe className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                    <span>{t.languageLabel}</span>
                  </label>
                  <select
                    id="studio-language-select"
                    value={language}
                    onChange={(e) => handleLanguageChange(e.target.value as LanguageId)}
                    className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 cursor-pointer"
                  >
                    {STUDIO_LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.nativeName} · {uiLang === "ar" ? lang.arName : lang.enName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:pt-5 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={translationEnabled}
                    onClick={() => setTranslationEnabled((prev) => !prev)}
                    className="w-full sm:w-auto inline-flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-50 dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800/80 border border-slate-200 dark:border-zinc-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Languages className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                      <span>{t.translateToggleLabel}</span>
                    </span>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                        translationEnabled
                          ? "bg-teal-700 dark:bg-emerald-600 justify-end"
                          : "bg-slate-300 dark:bg-zinc-700 justify-start"
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                </div>
              </div>

              {/* Optional Instant Translator */}
              {translationEnabled && (
                <div className="pt-4 border-t border-slate-100 dark:border-zinc-800">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={sourceDraft}
                      maxLength={MAX_CHAR_LIMIT}
                      onChange={(e) => setSourceDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleTranslate();
                        }
                      }}
                      placeholder={t.translatePlaceholder}
                      className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                    />
                    <button
                      type="button"
                      onClick={handleTranslate}
                      disabled={isTranslating || !sourceDraft.trim()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-zinc-100 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 disabled:opacity-50 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isTranslating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Languages className="w-3.5 h-3.5" />
                      )}
                      <span>{isTranslating ? t.translating : t.translateBtn}</span>
                    </button>
                  </div>

                  {(transliteration || detectedSource) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                      {detectedSource && (
                        <span>
                          {t.detectedLabel}:{" "}
                          <strong className="text-slate-700 dark:text-zinc-200">
                            {detectedSource}
                          </strong>
                        </span>
                      )}
                      {detectedSource && transliteration && <span aria-hidden="true">·</span>}
                      {transliteration && (
                        <span dir="ltr" className="font-mono text-slate-600 dark:text-zinc-300">
                          {transliteration}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Script Editor + Timed Silence Pause Toolbar */}
              <div className="flex-1 flex flex-col gap-3.5 pt-4 border-t border-slate-100 dark:border-zinc-800">
                {/* Quick Dramatic Pause Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
                      <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                      <span>{t.pausesLabel}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PAUSE_PRESETS.map((pauseItem) => (
                        <button
                          key={pauseItem.token}
                          type="button"
                          onClick={() => handleInsertPause(pauseItem.token)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-teal-50 dark:hover:bg-emerald-950/70 hover:text-teal-800 dark:hover:text-emerald-300 border border-slate-200 dark:border-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          + {uiLang === "ar" ? pauseItem.arLabel : pauseItem.enLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  {scriptMetrics.pauseCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearPauses}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>{t.clearPausesBtn}</span>
                    </button>
                  )}
                </div>

                {showCuesBar && (
                  <div className="flex flex-wrap items-center gap-2 p-2.5 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
                      <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                      <span>{t.cuesLabel}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {EXPRESSION_CUES.map((cue) => (
                        <button
                          key={cue.token}
                          type="button"
                          onClick={() => handleInsertPause(cue.token)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 hover:bg-teal-50 dark:hover:bg-emerald-950/70 hover:text-teal-800 dark:hover:text-emerald-300 border border-slate-200 dark:border-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          + {uiLang === "ar" ? cue.arLabel : cue.enLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <input
                  ref={scriptFileInputRef}
                  type="file"
                  accept=".txt,.md,.srt,text/plain"
                  onChange={handleImportScriptFile}
                  className="hidden"
                />

                <div className="flex flex-col flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="studio-script-input"
                        className="text-xs font-semibold text-slate-700 dark:text-zinc-200"
                      >
                        {mode === "dialogue" ? t.speaker1Label : t.textLabel}
                      </label>
                      {mode === "dialogue" && (
                        <input
                          type="text"
                          value={speaker1Name}
                          onChange={(e) => setSpeaker1Name(e.target.value)}
                          placeholder={t.speaker1NamePlaceholder}
                          maxLength={40}
                          className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 w-36"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                      {scriptUndoSnapshot && (
                        <>
                          <button
                            type="button"
                            onClick={handleUndoScript}
                            className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0 font-medium"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            <span>{t.undoBtn}</span>
                          </button>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowPolishBar((prev) => !prev)}
                        className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          showPolishBar
                            ? "text-teal-700 dark:text-emerald-400 font-semibold"
                            : "hover:text-slate-900 dark:hover:text-zinc-100"
                        }`}
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>{t.polishToggleBtn}</span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setIsPronunciationModalOpen(true)}
                        className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          pronunciationRules.some((r) => r.enabled)
                            ? "text-teal-700 dark:text-emerald-400 font-semibold"
                            : "hover:text-slate-900 dark:hover:text-zinc-100"
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>
                          {t.pronunciationBtn}
                          {pronunciationRules.filter((r) => r.enabled).length > 0
                            ? ` (${pronunciationRules.filter((r) => r.enabled).length})`
                            : ""}
                        </span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setShowCuesBar((prev) => !prev)}
                        className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          showCuesBar
                            ? "text-teal-700 dark:text-emerald-400 font-semibold"
                            : "hover:text-slate-900 dark:hover:text-zinc-100"
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t.cuesToggleBtn}</span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setShowFindReplace((prev) => !prev)}
                        className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          showFindReplace
                            ? "text-teal-700 dark:text-emerald-400 font-semibold"
                            : "hover:text-slate-900 dark:hover:text-zinc-100"
                        }`}
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>{t.findReplaceBtn}</span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setIsTranscribeModalOpen(true)}
                        className="inline-flex items-center gap-1 text-teal-700 dark:text-emerald-400 hover:underline font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <FileAudio className="w-3.5 h-3.5" />
                        <span>{t.transcribeBtn}</span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => scriptFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        <span>{t.importFileBtn}</span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(text, "main")}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedId === "main" ? (
                          <Check className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === "main" ? t.copied : t.copyBtn}</span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          pushUndoSnapshot();
                          setText("");
                          setTransliteration("");
                          setDetectedSource("");
                          setImportNotice(null);
                        }}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.clearBtn}</span>
                      </button>
                    </div>
                  </div>

                  {showPolishBar && (
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                      <div className="flex flex-wrap items-center gap-1 p-0.5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md">
                        {(
                          [
                            { id: "pauses", label: t.polishGoalPauses },
                            { id: "documentary", label: t.polishGoalDoc },
                            { id: "diacritics", label: t.polishGoalDiacritics },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPolishGoal(opt.id)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              polishGoal === opt.id
                                ? "bg-teal-700 dark:bg-emerald-600 text-white font-semibold"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handlePolishScript}
                        disabled={isPolishing || isGenerating || !text.trim()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-45 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isPolishing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isPolishing ? t.polishingBtn : t.polishRunBtn}</span>
                      </button>
                    </div>
                  )}

                  {showFindReplace && (
                    <div className="mb-2.5 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 p-2.5 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                      <input
                        type="text"
                        value={findQuery}
                        onChange={(e) => setFindQuery(e.target.value)}
                        placeholder={t.findPlaceholder}
                        className="px-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                      />
                      <input
                        type="text"
                        value={replaceQuery}
                        onChange={(e) => setReplaceQuery(e.target.value)}
                        placeholder={t.replacePlaceholder}
                        className="px-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                      />
                      <button
                        type="button"
                        onClick={handleReplaceAll}
                        disabled={!findQuery}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {t.replaceAllBtn}
                      </button>
                    </div>
                  )}

                  <textarea
                    ref={textareaRef}
                    id="studio-script-input"
                    dir={activeLanguage.dir}
                    maxLength={MAX_CHAR_LIMIT}
                    rows={mode === "dialogue" ? 5 : 10}
                    value={text}
                    onFocus={() => {
                      activeEditorTargetRef.current = "main";
                    }}
                    onKeyDown={handleEditorKeyDown}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (importNotice) setImportNotice(null);
                    }}
                    className={`w-full flex-1 min-h-[220px] p-4 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 resize-y ${
                      activeLanguage.useUrduFont
                        ? "text-lg font-urdu"
                        : "text-base leading-relaxed"
                    }`}
                  />

                  {importNotice && (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                      {importNotice}
                    </p>
                  )}

                  {/* Clean Unboxed Script Metrics Strip */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-mono tabular-nums">
                        {scriptMetrics.wordCount.toLocaleString()} {t.wordsUnit}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.estDurationLabel}:{" "}
                        <span className="font-mono tabular-nums text-slate-700 dark:text-zinc-200" dir="ltr">
                          ~{scriptMetrics.formattedEstDuration}
                        </span>
                      </span>
                      {scriptMetrics.pauseCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {scriptMetrics.pauseCount} {t.pausesSummaryLabel} ({scriptMetrics.pauseTotalSec}
                            {t.secondsUnit})
                          </span>
                        </>
                      )}
                      {estimatedSpeechSegments > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            <span className="font-mono tabular-nums font-semibold text-teal-700 dark:text-emerald-400">
                              {estimatedSpeechSegments}
                            </span>{" "}
                            {t.chunksUnit}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="hidden sm:inline text-slate-400 dark:text-zinc-500" dir="ltr">
                        {t.shortcutHint}
                      </span>
                      <span className="hidden sm:inline text-slate-300 dark:text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums" dir="ltr">
                        {text.length.toLocaleString()} / {MAX_CHAR_LIMIT.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {mode === "dialogue" && (
                  <div className="flex flex-col pt-3 border-t border-slate-100 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="studio-speaker2-input"
                          className="text-xs font-semibold text-slate-700 dark:text-zinc-200"
                        >
                          {t.speaker2Label}
                        </label>
                        <input
                          type="text"
                          value={speaker2Name}
                          onChange={(e) => setSpeaker2Name(e.target.value)}
                          placeholder={t.speaker2NamePlaceholder}
                          maxLength={40}
                          className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 w-36"
                        />
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={handleSwapDialogueSpeakers}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-emerald-400 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                          <span>{t.swapSpeakersBtn}</span>
                        </button>
                        <span
                          className="font-mono tabular-nums text-xs text-slate-500 dark:text-zinc-400"
                          dir="ltr"
                        >
                          {speaker2Text.length.toLocaleString()} / {MAX_CHAR_LIMIT.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <textarea
                      ref={speaker2TextareaRef}
                      id="studio-speaker2-input"
                      dir={activeLanguage.dir}
                      maxLength={MAX_CHAR_LIMIT}
                      rows={4}
                      value={speaker2Text}
                      onFocus={() => {
                        activeEditorTargetRef.current = "speaker2";
                      }}
                      onKeyDown={handleEditorKeyDown}
                      onChange={(e) => setSpeaker2Text(e.target.value)}
                      className={`w-full p-4 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 resize-y ${
                        activeLanguage.useUrduFont
                          ? "text-lg font-urdu"
                          : "text-base leading-relaxed"
                      }`}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Right/End Column: 3-Tab Studio Inspector & Anchored Output Deck */}
            <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col justify-between gap-5">
              <div className="space-y-5">
                {/* 3-Tab Segmented Inspector Bar */}
                <div
                  role="tablist"
                  aria-label={t.voiceSectionTitle}
                  className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg"
                >
                  {(
                    [
                      { id: "voice", label: t.tabVoice, icon: Mic },
                      { id: "emotion", label: t.tabEmotion, icon: SlidersHorizontal },
                      { id: "music", label: t.tabMusic, icon: Music },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = inspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setInspectorTab(tab.id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 truncate cursor-pointer ${
                          active
                            ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Voices & Preview */}
                {inspectorTab === "voice" && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                        {t.voiceLabel}
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                          {(
                            [
                              { id: "all", label: t.genderAll },
                              { id: "male", label: t.genderMale },
                              { id: "female", label: t.genderFemale },
                            ] as const
                          ).map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => handleGenderFilterChange(g.id)}
                              className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                genderFilter === g.id
                                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                              }`}
                            >
                              {g.label}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={handleOpenCreateCustomVoice}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t.addCustomVoiceBtn}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-stretch gap-2">
                      <select
                        id="voice-select-1"
                        aria-label={t.voiceLabel}
                        value={voicePersonaId}
                        onChange={(e) => setVoicePersonaId(e.target.value)}
                        className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100"
                      >
                        {filteredCustomVoices.length > 0 ? (
                          <>
                            <optgroup label={t.customVoicesGroup}>
                              {filteredCustomVoices.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {uiLang === "ar" ? v.arName : v.enName}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label={t.builtInVoicesGroup}>
                              {filteredBuiltInVoices.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {uiLang === "ar" ? v.arName : v.enName}
                                </option>
                              ))}
                            </optgroup>
                          </>
                        ) : (
                          filteredBuiltInVoices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {uiLang === "ar" ? v.arName : v.enName}
                            </option>
                          ))
                        )}
                      </select>

                      <button
                        type="button"
                        onClick={() => handlePreviewVoice(voicePersonaId)}
                        disabled={Boolean(previewingVoiceId) || isGenerating}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800/70 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {previewingVoiceId === voicePersonaId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Headphones className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {previewingVoiceId === voicePersonaId
                            ? t.previewing
                            : t.previewBtn}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed flex-1 min-w-[200px]">
                        {uiLang === "ar" ? activeVoice.arDescription : activeVoice.enDescription}
                        {" · "}
                        <span className="text-slate-700 dark:text-zinc-300">
                          {uiLang === "ar" ? activeVoice.arBestFor : activeVoice.enBestFor}
                        </span>
                      </p>

                      {activeVoice.isCustom && activeVoice.customSpec && (
                        <div className="flex items-center gap-2 shrink-0 text-xs">
                          <button
                            type="button"
                            onClick={() => handleOpenEditCustomVoice(activeVoice.customSpec!)}
                            className="inline-flex items-center gap-1 text-teal-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{t.editCustomVoiceBtn}</span>
                          </button>
                          <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomVoice(activeVoice.id)}
                            className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t.deleteCustomVoiceBtn}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {mode === "dialogue" && (
                      <div className="pt-3 border-t border-slate-100 dark:border-zinc-800">
                        <label
                          htmlFor="voice-select-2"
                          className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
                        >
                          {t.voice2Label}
                        </label>
                        <div className="flex items-stretch gap-2">
                          <select
                            id="voice-select-2"
                            value={speaker2PersonaId}
                            onChange={(e) => setSpeaker2PersonaId(e.target.value)}
                            className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100"
                          >
                            {customVoicesAsPersonas.length > 0 ? (
                              <>
                                <optgroup label={t.customVoicesGroup}>
                                  {customVoicesAsPersonas.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {uiLang === "ar" ? v.arName : v.enName}
                                    </option>
                                  ))}
                                </optgroup>
                                <optgroup label={t.builtInVoicesGroup}>
                                  {VOICE_PERSONAS.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {uiLang === "ar" ? v.arName : v.enName}
                                    </option>
                                  ))}
                                </optgroup>
                              </>
                            ) : (
                              VOICE_PERSONAS.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {uiLang === "ar" ? v.arName : v.enName}
                                </option>
                              ))
                            )}
                          </select>

                          <button
                            type="button"
                            onClick={() => handlePreviewVoice(speaker2PersonaId)}
                            disabled={Boolean(previewingVoiceId) || isGenerating}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 border border-slate-200 dark:border-zinc-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {previewingVoiceId === speaker2PersonaId ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Headphones className="w-3.5 h-3.5" />
                            )}
                            <span>{t.previewBtn}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 2: Emotion, Pace & Delivery Note */}
                {inspectorTab === "emotion" && (
                  <div className="space-y-4">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-2">
                        {t.emotionLabel}
                      </span>
                      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                        {EMOTION_OPTIONS.map((emo) => {
                          const selected = emo.id === emotionId;
                          return (
                            <button
                              key={emo.id}
                              type="button"
                              onClick={() => setEmotionId(emo.id)}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                selected
                                  ? "bg-teal-700 dark:bg-emerald-600 text-white font-semibold"
                                  : "text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900"
                              }`}
                            >
                              {uiLang === "ar" ? emo.arLabel : emo.enLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-2">
                        {t.paceLabel}
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                        {PACE_OPTIONS.map((p) => {
                          const selected = p.id === paceId;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setPaceId(p.id)}
                              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                selected
                                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                              }`}
                            >
                              {uiLang === "ar" ? p.arLabel : p.enLabel}
                              <span className="ms-1 font-mono text-[11px] opacity-70" dir="ltr">
                                {p.multiplierLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        value={customStyle}
                        onChange={(e) => setCustomStyle(e.target.value)}
                        placeholder={t.customStylePlaceholder}
                        className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                      />
                    </div>
                  </div>
                )}

                {/* Tab 3: Background Music, Volume & Auto-Ducking */}
                {inspectorTab === "music" && (
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                        {t.musicPresetLabel}
                      </span>

                      {musicId !== "none" && (
                        <button
                          type="button"
                          onClick={handleToggleMusicPreview}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isPreviewingMusic ? (
                            <Square className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          <span>
                            {isPreviewingMusic ? t.musicStopBtn : t.musicPreviewBtn}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                      {MUSIC_PRESETS.map((m) => {
                        const selected = m.id === musicId;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              handleStopMusicPreview();
                              setMusicId(m.id);
                              if (m.id === "custom" && !customMusicBuffer) {
                                fileInputRef.current?.click();
                              }
                            }}
                            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 truncate cursor-pointer ${
                              selected
                                ? "bg-teal-700 dark:bg-emerald-600 text-white font-semibold"
                                : "text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900"
                            }`}
                          >
                            {uiLang === "ar" ? m.arLabel : m.enLabel}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleMusicFileUpload}
                      className="hidden"
                    />

                    {musicId === "custom" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg text-xs">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate-800 dark:text-zinc-100 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{t.musicUploadBtn}</span>
                        </button>

                        {customMusicName && (
                          <span className="text-slate-600 dark:text-zinc-400 truncate max-w-[180px]">
                            {t.musicUploadedLabel} {customMusicName}
                          </span>
                        )}
                      </div>
                    )}

                    {musicId !== "none" && (
                      <div className="space-y-3 pt-1">
                        <div className="flex items-center gap-3">
                          <label
                            htmlFor="music-volume-slider"
                            className="text-xs font-medium text-slate-600 dark:text-zinc-400 whitespace-nowrap shrink-0"
                          >
                            {t.musicVolumeLabel}
                          </label>
                          <input
                            id="music-volume-slider"
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={musicVolume}
                            onChange={(e) => setMusicVolume(Number(e.target.value))}
                            className="flex-1 accent-teal-700 dark:accent-emerald-500 cursor-pointer"
                          />
                          <span
                            className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-zinc-200 w-10 text-end"
                            dir="ltr"
                          >
                            {musicVolume}%
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                          <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                            {t.musicIntroLabel}
                          </span>
                          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                            {(
                              [
                                { sec: 0, label: t.musicIntroNone },
                                { sec: 1.5, label: t.musicIntroShort },
                                { sec: 3, label: t.musicIntroMedium },
                              ] as const
                            ).map((item) => (
                              <button
                                key={item.sec}
                                type="button"
                                onClick={() => setMusicIntroSec(item.sec)}
                                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  musicIntroSec === item.sec
                                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                                }`}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-start justify-between gap-3 pt-2 border-t border-slate-100 dark:border-zinc-800">
                          <div>
                            <p className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                              {t.autoDuckingLabel}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              {t.autoDuckingHint}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={autoDucking}
                            aria-label={t.autoDuckingLabel}
                            onClick={() => setAutoDucking((prev) => !prev)}
                            className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 mt-0.5 cursor-pointer ${
                              autoDucking
                                ? "bg-teal-700 dark:bg-emerald-600 justify-end"
                                : "bg-slate-300 dark:bg-zinc-700 justify-start"
                            }`}
                          >
                            <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Studio Broadcast Mastering & Room Acoustics */}
                    <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                            {t.voiceMasteringLabel}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {t.voiceMasteringHint}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={voiceMastering}
                          aria-label={t.voiceMasteringLabel}
                          onClick={() => setVoiceMastering((prev) => !prev)}
                          className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 mt-0.5 cursor-pointer ${
                            voiceMastering
                              ? "bg-teal-700 dark:bg-emerald-600 justify-end"
                              : "bg-slate-300 dark:bg-zinc-700 justify-start"
                          }`}
                        >
                          <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                        </button>
                      </div>

                      <div>
                        <span className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                          {t.acousticSpaceLabel}
                        </span>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                          {ACOUSTIC_SPACE_OPTIONS.map((opt) => {
                            const selected = acousticSpace === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setAcousticSpace(opt.id)}
                                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 truncate cursor-pointer ${
                                  selected
                                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                                }`}
                              >
                                {uiLang === "ar" ? opt.arLabel : opt.enLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {isMixingMusic && (
                      <p className="text-xs text-teal-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{t.musicMixingLabel}</span>
                      </p>
                    )}
                  </div>
                )}

                {/* Always-Visible Anchored Action & Output Deck */}
                <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                  {/* Live Studio Configuration Summary Line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                    <span className="font-medium text-slate-800 dark:text-zinc-200">
                      {activeVoiceShortName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{uiLang === "ar" ? activeEmotion.arLabel : activeEmotion.enLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums" dir="ltr">
                      {activePace.multiplierLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeMusicLabel
                        ? `${activeMusicLabel} (${musicVolume}%)`
                        : t.summaryMusicNone}
                    </span>
                    {voiceMastering && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-700 dark:text-emerald-400 font-medium">
                          {t.summaryMastered}
                        </span>
                      </>
                    )}
                    {acousticSpace !== "dry" && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {uiLang === "ar"
                            ? activeAcousticPreset.arLabel
                            : activeAcousticPreset.enLabel}
                        </span>
                      </>
                    )}
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3.5 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                      <span className="leading-relaxed">{errorMessage}</span>
                    </div>
                  )}

                  {isGenerating && chunkProgress && (
                    <div className="p-3.5 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-700 dark:text-zinc-200">
                          {chunkProgress.merging
                            ? t.mergingLabel
                            : `${t.progressLabel} ${chunkProgress.current} ${t.ofWord} ${chunkProgress.total}`}
                        </span>
                        <span className="font-mono tabular-nums text-teal-700 dark:text-emerald-400 font-semibold">
                          {Math.round((chunkProgress.current / chunkProgress.total) * 100)}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-700 dark:bg-emerald-500 transition-all duration-200"
                          style={{
                            width: `${Math.round(
                              (chunkProgress.current / chunkProgress.total) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGenerateSpeech}
                      disabled={isGenerating || !text.trim()}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      {isGenerating ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                      <span>{isGenerating ? t.generatingBtn : t.generateBtn}</span>
                    </button>

                    {isGenerating && (
                      <button
                        type="button"
                        onClick={handleCancelGeneration}
                        className="inline-flex items-center gap-1.5 px-4 py-3 text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 border border-slate-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>{t.cancelBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <AudioPlayerCard
                audioBase64={finalAudioBase64}
                rawAudioBase64={skipAutoMix || isCurrentPreview ? null : rawVoiceBase64}
                playTriggerId={playTriggerId}
                languageLabel={activeLanguage.nativeName}
                voiceLabel={previewedVoiceLabel ?? activeVoiceShortName}
                emotionLabel={uiLang === "ar" ? activeEmotion.arLabel : activeEmotion.enLabel}
                musicLabel={isCurrentPreview ? undefined : activeMusicLabel}
                uiLang={uiLang}
                isPreview={isCurrentPreview}
                fileNamePrefix={`voice-${language}`}
                onDownloadSrt={handleDownloadSrt}
              />
            </div>
          </div>
        </section>

        <LiveVideoTranslateSection
          uiLang={uiLang}
          defaultTargetLanguage={language}
          formatApiError={formatApiError}
          onSendToVoiceStudio={(targetLang, scriptText) => {
            pushUndoSnapshot();
            setImportNotice(null);
            setLanguage(targetLang);
            setMode("single");
            if (scriptText.length > MAX_CHAR_LIMIT) {
              setText(scriptText.slice(0, MAX_CHAR_LIMIT));
              setImportNotice(t.importTruncatedNotice);
            } else {
              setText(scriptText);
            }
            document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });
          }}
        />

        {/* Global Sample Scripts */}
        <section
          id="examples"
          className="max-w-[1200px] mx-auto px-6 py-10 border-t border-slate-200 dark:border-zinc-800"
        >
          <div className="mb-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">
              {t.examplesTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              {t.examplesSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SAMPLE_PHRASES.map((sample) => {
              const langMeta = STUDIO_LANGUAGES.find((l) => l.id === sample.language);
              const emoMeta = EMOTION_OPTIONS.find((e) => e.id === sample.emotion);
              return (
                <div
                  key={sample.id}
                  className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 mb-2">
                      <span>{langMeta?.nativeName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{uiLang === "ar" ? emoMeta?.arLabel : emoMeta?.enLabel}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {uiLang === "ar" ? sample.arTitle : sample.enTitle}
                    </h3>
                    <p
                      dir={langMeta?.dir ?? "rtl"}
                      className={`mt-3 text-slate-800 dark:text-zinc-200 ${
                        langMeta?.useUrduFont
                          ? "text-base font-urdu leading-loose"
                          : "text-sm leading-relaxed"
                      }`}
                    >
                      {sample.text}
                    </p>
                    <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                      {uiLang === "ar" ? sample.arTranslation : sample.enTranslation}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleLoadSample(sample)}
                    className="self-start px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200/70 dark:border-emerald-800/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.useExample}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Voice Catalog */}
        <section
          id="voices"
          className="max-w-[1200px] mx-auto px-6 py-10 border-t border-slate-200 dark:border-zinc-800"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">
                {t.voicesShowcaseTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                {t.voicesShowcaseSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={voiceCatalogSearch}
                  onChange={(e) => setVoiceCatalogSearch(e.target.value)}
                  placeholder={t.voicesSearchPlaceholder}
                  className="ps-8 pe-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 w-48 sm:w-56"
                />
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg">
                {(
                  [
                    { id: "all", label: t.genderAll },
                    { id: "male", label: t.genderMale },
                    { id: "female", label: t.genderFemale },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setVoiceCatalogGender(g.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      voiceCatalogGender === g.id
                        ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleOpenCreateCustomVoice}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.addCustomVoiceBtn}</span>
              </button>
            </div>
          </div>

          {catalogVoices.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              {t.voicesNoMatches}
            </div>
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl divide-y divide-slate-200 dark:divide-zinc-800">
              {catalogVoices.map((v) => {
                const isSelected = voicePersonaId === v.id;
                const isPreviewingThis = previewingVoiceId === v.id;
                return (
                  <div
                    key={v.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                        <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                          {uiLang === "ar" ? v.arName : v.enName}
                        </span>
                        {v.isCustom && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-teal-700 dark:text-emerald-400">
                              {t.customVoicesGroup}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {v.gender === "male"
                            ? uiLang === "ar"
                              ? "رجل"
                              : "Male"
                            : uiLang === "ar"
                            ? "امرأة"
                            : "Female"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{uiLang === "ar" ? v.arBestFor : v.enBestFor}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-zinc-400">
                        {uiLang === "ar" ? v.arDescription : v.enDescription}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {v.isCustom && v.customSpec && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditCustomVoice(v.customSpec!)}
                            aria-label={t.editCustomVoiceBtn}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{t.editCustomVoiceBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomVoice(v.id)}
                            aria-label={t.deleteCustomVoiceBtn}
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:text-zinc-500 dark:hover:text-red-400 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handlePreviewVoice(v.id)}
                        disabled={Boolean(previewingVoiceId) || isGenerating}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800/70 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isPreviewingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Headphones className="w-3.5 h-3.5" />
                        )}
                        <span>{isPreviewingThis ? t.previewing : t.previewBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setVoicePersonaId(v.id);
                          setGenderFilter("all");
                          document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? "bg-teal-700 dark:bg-emerald-600 text-white"
                            : "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-zinc-700"
                        }`}
                      >
                        {isSelected ? t.selectedVoice : t.selectVoice}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Persistent Browser History */}
        <section
          id="history"
          className="max-w-[1200px] mx-auto px-6 py-10 border-t border-slate-200 dark:border-zinc-800"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">
                {t.historyTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                {t.historySubtitle}
              </p>
            </div>

            {history.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder={t.historySearchPlaceholder}
                    className="ps-8 pe-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 w-44 sm:w-52"
                  />
                </div>

                <select
                  aria-label={t.languageLabel}
                  value={historyLangFilter}
                  onChange={(e) =>
                    setHistoryLangFilter(e.target.value as "all" | LanguageId)
                  }
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  <option value="all">{t.genderAll}</option>
                  {STUDIO_LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {lang.nativeName}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 border border-red-200 dark:border-red-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.clearHistory}</span>
                </button>
              </div>
            )}
          </div>

          {history.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              {t.historyEmpty}
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              {t.historyNoMatches}
            </div>
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden divide-y divide-slate-200 dark:divide-zinc-800">
              {filteredHistory.map((item) => {
                const langMeta = STUDIO_LANGUAGES.find((l) => l.id === item.language);
                const personaMeta = allVoices.find((v) => v.id === item.voicePersonaId);
                const emoMeta = EMOTION_OPTIONS.find((e) => e.id === item.emotionId);

                return (
                  <div
                    key={item.id}
                    className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 mb-1">
                        <span className="font-mono tabular-nums">{item.createdAt}</span>
                        <span aria-hidden="true">·</span>
                        <span>{langMeta?.nativeName ?? item.language}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {personaMeta
                            ? (uiLang === "ar" ? personaMeta.arName : personaMeta.enName)
                                .split("—")[0]
                                .trim()
                            : item.voiceLabel || item.voicePersonaId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{uiLang === "ar" ? emoMeta?.arLabel : emoMeta?.enLabel}</span>
                        {item.musicLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.musicLabel}</span>
                          </>
                        )}
                      </div>
                      <p
                        dir={langMeta?.dir ?? "rtl"}
                        className={`text-slate-900 dark:text-zinc-100 truncate ${
                          langMeta?.useUrduFont ? "text-sm font-urdu" : "text-sm"
                        }`}
                      >
                        {item.text}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSkipAutoMix(true);
                          setIsCurrentPreview(false);
                          setPreviewedVoiceLabel(null);
                          setRawVoiceBase64(item.audioBase64);
                          setFinalAudioBase64(item.audioBase64);
                          setPlayTriggerId((n) => n + 1);
                          document
                            .getElementById("studio")
                            ?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{t.replay}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLanguage((langMeta?.id ?? "arabic") as LanguageId);
                          setMode(item.mode);
                          setText(item.text);
                          if (item.speaker2Text) setSpeaker2Text(item.speaker2Text);
                          if (personaMeta) setVoicePersonaId(personaMeta.id);
                          if (
                            item.speaker2PersonaId &&
                            allVoices.some((v) => v.id === item.speaker2PersonaId)
                          ) {
                            setSpeaker2PersonaId(item.speaker2PersonaId);
                          }
                          if (emoMeta) setEmotionId(emoMeta.id);
                          document
                            .getElementById("studio")
                            ?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {t.loadToEditor}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadHistoryWav(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>WAV</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteHistoryItem(item.id)}
                        aria-label={t.deleteItem}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:text-zinc-500 dark:hover:text-red-400 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="bg-white dark:bg-zinc-950 border-t border-slate-200 dark:border-zinc-800 py-5">
        <div className="max-w-[1200px] mx-auto px-6 text-xs text-slate-500 dark:text-zinc-400 flex flex-wrap items-center justify-between gap-4">
          <span>{t.footerNote}</span>
          <span>
            Arabic · Turkish · English · French · Spanish · Urdu · German · Italian · Portuguese · Russian · Japanese · Korean
          </span>
        </div>
      </footer>

      <CustomVoiceModal
        isOpen={isCustomVoiceModalOpen}
        editingVoice={editingCustomVoice}
        uiLang={uiLang}
        onClose={() => {
          setIsCustomVoiceModalOpen(false);
          setEditingCustomVoice(null);
        }}
        onSave={handleSaveCustomVoice}
        onTestPreview={handleTestCustomVoicePreview}
      />

      <PronunciationModal
        isOpen={isPronunciationModalOpen}
        uiLang={uiLang}
        rules={pronunciationRules}
        onClose={() => setIsPronunciationModalOpen(false)}
        onAddRule={handleAddPronunciationRule}
        onToggleRule={handleTogglePronunciationRule}
        onDeleteRule={handleDeletePronunciationRule}
      />

      <TranscribeModal
        isOpen={isTranscribeModalOpen}
        uiLang={uiLang}
        defaultLanguage={language}
        onClose={() => setIsTranscribeModalOpen(false)}
        onApplyToEditor={(extracted) => {
          pushUndoSnapshot();
          setImportNotice(null);
          setText(extracted.slice(0, MAX_CHAR_LIMIT));
        }}
        onApplyDialogue={(s1, s2) => {
          pushUndoSnapshot();
          setImportNotice(null);
          setMode("dialogue");
          setText(s1.slice(0, MAX_CHAR_LIMIT));
          setSpeaker2Text(s2.slice(0, MAX_CHAR_LIMIT));
        }}
        onSendToTranslator={(extracted) => {
          setTranslationEnabled(true);
          setSourceDraft(extracted.slice(0, MAX_CHAR_LIMIT));
        }}
        formatApiError={formatApiError}
      />
    </div>
  );
}
