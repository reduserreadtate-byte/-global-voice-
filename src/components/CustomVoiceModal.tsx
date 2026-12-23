import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Headphones, Loader2, Square, X } from "lucide-react";
import {
  BASE_VOICE_OPTIONS,
  UI_COPY,
  VOICE_AGE_OPTIONS,
  VOICE_PITCH_OPTIONS,
  VOICE_TEXTURE_OPTIONS,
  buildCustomVoicePersonaHint,
  type BaseVoiceId,
  type CustomVoiceSpec,
  type UiLang,
  type VoiceAge,
  type VoicePitch,
  type VoiceTexture,
} from "../data/studioPresets";
import { base64WavToBlob } from "../utils/wavUtils";

interface CustomVoiceModalProps {
  isOpen: boolean;
  editingVoice: CustomVoiceSpec | null;
  uiLang: UiLang;
  onClose: () => void;
  onSave: (spec: CustomVoiceSpec) => void;
  onTestPreview: (params: {
    baseVoice: BaseVoiceId;
    personaHint: string;
  }) => Promise<{ audioBase64?: string; error?: string }>;
}

export function CustomVoiceModal({
  isOpen,
  editingVoice,
  uiLang,
  onClose,
  onSave,
  onTestPreview,
}: CustomVoiceModalProps) {
  const t = UI_COPY[uiLang];

  const [name, setName] = useState("");
  const [gender, setGender] = useState<"male" | "female">("male");
  const [baseVoice, setBaseVoice] = useState<BaseVoiceId>("Charon");
  const [age, setAge] = useState<VoiceAge>("adult");
  const [pitch, setPitch] = useState<VoicePitch>("balanced");
  const [texture, setTexture] = useState<VoiceTexture>("warm");
  const [description, setDescription] = useState("");
  const [bestFor, setBestFor] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [isTesting, setIsTesting] = useState(false);
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setIsPlayingTest(false);
      return;
    }

    setFormError(null);
    if (editingVoice) {
      setName(editingVoice.name);
      setGender(editingVoice.gender);
      setBaseVoice(editingVoice.baseVoice);
      setAge(editingVoice.age);
      setPitch(editingVoice.pitch);
      setTexture(editingVoice.texture);
      setDescription(editingVoice.description);
      setBestFor(editingVoice.bestFor ?? "");
    } else {
      setName("");
      setGender("male");
      setBaseVoice("Charon");
      setAge("adult");
      setPitch("balanced");
      setTexture("warm");
      setDescription("");
      setBestFor("");
    }
  }, [isOpen, editingVoice]);

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const filteredBaseVoices = useMemo(() => {
    const matching = BASE_VOICE_OPTIONS.filter((v) => v.gender === gender);
    const others = BASE_VOICE_OPTIONS.filter((v) => v.gender !== gender);
    return [...matching, ...others];
  }, [gender]);

  if (!isOpen) return null;

  const stopTestPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingTest(false);
  };

  const handleGenderChange = (nextGender: "male" | "female") => {
    setGender(nextGender);
    const currentBase = BASE_VOICE_OPTIONS.find((b) => b.id === baseVoice);
    if (!currentBase || currentBase.gender !== nextGender) {
      const firstMatch = BASE_VOICE_OPTIONS.find((b) => b.gender === nextGender);
      if (firstMatch) setBaseVoice(firstMatch.id);
    }
  };

  const handleTest = async () => {
    if (isTesting) return;
    if (isPlayingTest) {
      stopTestPlayback();
      return;
    }

    setFormError(null);
    setIsTesting(true);

    try {
      const personaHint = buildCustomVoicePersonaHint({
        gender,
        age,
        pitch,
        texture,
        description,
      });

      const res = await onTestPreview({
        baseVoice,
        personaHint,
      });

      if (res.error || !res.audioBase64) {
        setFormError(res.error || "Preview failed.");
        return;
      }

      const blob = base64WavToBlob(res.audioBase64);
      const url = URL.createObjectURL(blob);
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      audioUrlRef.current = url;

      if (audioRef.current) {
        audioRef.current.src = url;
        await audioRef.current.play();
        setIsPlayingTest(true);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "";
      if (/failed to fetch|fetch failed|load failed|network connection|networkerror|err_network/i.test(rawMsg)) {
        setFormError(
          uiLang === "ar"
            ? "تعذر الاتصال بالخادم مؤقتاً. تأكد من استقرار الإنترنت أو انتظر لحظة ثم أعد المحاولة."
            : "Could not reach the server temporarily. Please check your connection or retry in a moment."
        );
      } else {
        setFormError(rawMsg || "Failed to preview custom voice.");
      }
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError(t.customVoiceNameRequired);
      return;
    }

    stopTestPlayback();
    onSave({
      id: editingVoice?.id ?? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      gender,
      baseVoice,
      age,
      pitch,
      texture,
      description: description.trim(),
      bestFor: bestFor.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopTestPlayback();
          onClose();
        }
      }}
    >
      <audio
        ref={audioRef}
        onEnded={() => setIsPlayingTest(false)}
        className="hidden"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-voice-modal-title"
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl shadow-2xl p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h2
              id="custom-voice-modal-title"
              className="text-base font-bold text-slate-900 dark:text-zinc-100"
            >
              {editingVoice
                ? t.customVoiceModalTitleEdit
                : t.customVoiceModalTitleCreate}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              {t.customVoiceModalSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              stopTestPlayback();
              onClose();
            }}
            aria-label={t.customVoiceCancelBtn}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Controls */}
        <div className="space-y-4">
          {/* Name & Gender */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label
                htmlFor="custom-voice-name"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
              >
                {t.customVoiceNameLabel}
              </label>
              <input
                id="custom-voice-name"
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={t.customVoiceNamePlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
              />
            </div>

            <div className="sm:col-span-5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
                {t.customVoiceGenderLabel}
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                {(
                  [
                    { id: "male", label: uiLang === "ar" ? "رجل" : "Male" },
                    { id: "female", label: uiLang === "ar" ? "امرأة" : "Female" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleGenderChange(g.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      gender === g.id
                        ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Base Core & Age */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="custom-voice-base"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
              >
                {t.customVoiceBaseLabel}
              </label>
              <select
                id="custom-voice-base"
                value={baseVoice}
                onChange={(e) => setBaseVoice(e.target.value as BaseVoiceId)}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100"
              >
                {filteredBaseVoices.map((b) => (
                  <option key={b.id} value={b.id}>
                    {uiLang === "ar" ? b.arLabel : b.enLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
                {t.customVoiceAgeLabel}
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
                {VOICE_AGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAge(opt.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 truncate cursor-pointer ${
                      age === opt.id
                        ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs font-semibold"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    {uiLang === "ar" ? opt.arLabel : opt.enLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Pitch Register */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
              {t.customVoicePitchLabel}
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
              {VOICE_PITCH_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPitch(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    pitch === opt.id
                      ? "bg-teal-700 dark:bg-emerald-600 text-white font-semibold"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900"
                  }`}
                >
                  {uiLang === "ar" ? opt.arLabel : opt.enLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Vocal Texture */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
              {t.customVoiceTextureLabel}
            </span>
            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg">
              {VOICE_TEXTURE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTexture(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    texture === opt.id
                      ? "bg-teal-700 dark:bg-emerald-600 text-white font-semibold"
                      : "text-slate-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900"
                  }`}
                >
                  {uiLang === "ar" ? opt.arLabel : opt.enLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Persona Description */}
          <div>
            <label
              htmlFor="custom-voice-description"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
            >
              {t.customVoiceDescLabel}
            </label>
            <textarea
              id="custom-voice-description"
              rows={3}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.customVoiceDescPlaceholder}
              className="w-full p-3.5 text-xs leading-relaxed bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 resize-y"
            />
          </div>

          {/* Best Used For */}
          <div>
            <label
              htmlFor="custom-voice-bestfor"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5"
            >
              {t.customVoiceBestForLabel}
            </label>
            <input
              id="custom-voice-bestfor"
              type="text"
              maxLength={80}
              value={bestFor}
              onChange={(e) => setBestFor(e.target.value)}
              placeholder={t.customVoiceBestForPlaceholder}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/30 dark:focus:ring-emerald-500/30 focus:border-teal-700 dark:focus:border-emerald-500 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={handleTest}
            disabled={isTesting}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-teal-800 dark:text-emerald-300 bg-teal-50 dark:bg-emerald-950/60 hover:bg-teal-100 dark:hover:bg-emerald-900/60 border border-teal-200 dark:border-emerald-800/70 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isTesting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlayingTest ? (
              <Square className="w-3.5 h-3.5" />
            ) : (
              <Headphones className="w-3.5 h-3.5" />
            )}
            <span>
              {isTesting
                ? t.previewing
                : isPlayingTest
                ? t.musicStopBtn
                : t.customVoiceTestBtn}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopTestPlayback();
                onClose();
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.customVoiceCancelBtn}
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {editingVoice ? t.customVoiceUpdateBtn : t.customVoiceSaveBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
