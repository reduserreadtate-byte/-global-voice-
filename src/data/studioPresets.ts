export type UiLang = "ar" | "en";

export type LanguageId =
  | "arabic"
  | "english"
  | "french"
  | "spanish"
  | "german"
  | "turkish"
  | "urdu"
  | "hindi"
  | "chinese"
  | "japanese";

export type EmotionId =
  | "neutral"
  | "warm"
  | "excited"
  | "calm"
  | "serious"
  | "storyteller";

export type PaceId = "slow" | "normal" | "fast";

export type PolishGoal = "clarity" | "broadcast" | "concise" | "warm";

export interface StudioLanguage {
  id: LanguageId;
  code: string;
  labelAr: string;
  labelEn: string;
  nativeName: string;
  dir: "rtl" | "ltr";
  fontClass?: string;
}

export interface VoicePersona {
  id: string;
  geminiVoice: string;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  gender: "female" | "male";
  personaHint: string;
  isCustom?: boolean;
}

export interface EmotionOption {
  id: EmotionId;
  labelAr: string;
  labelEn: string;
}

export interface PaceOption {
  id: PaceId;
  labelAr: string;
  labelEn: string;
}

export interface PolishGoalOption {
  id: PolishGoal;
  labelAr: string;
  labelEn: string;
}

export interface SamplePhrase {
  id: string;
  language: LanguageId;
  titleAr: string;
  titleEn: string;
  text: string;
}

export interface HistoryItem {
  id: string;
  createdAt: string;
  title: string;
  text: string;
  language: LanguageId;
  voiceName: string;
  voiceLabel: string;
  emotion: EmotionId;
  pace: PaceId;
  mode: "single" | "dialogue";
  durationSec: number;
  audioBase64: string;
  mimeType: string;
}

export const STUDIO_LANGUAGES: StudioLanguage[] = [
  { id: "arabic", code: "ar", labelAr: "العربية", labelEn: "Arabic", nativeName: "العربية", dir: "rtl" },
  { id: "english", code: "en", labelAr: "الإنجليزية", labelEn: "English", nativeName: "English", dir: "ltr" },
  { id: "french", code: "fr", labelAr: "الفرنسية", labelEn: "French", nativeName: "Français", dir: "ltr" },
  { id: "spanish", code: "es", labelAr: "الإسبانية", labelEn: "Spanish", nativeName: "Español", dir: "ltr" },
  { id: "german", code: "de", labelAr: "الألمانية", labelEn: "German", nativeName: "Deutsch", dir: "ltr" },
  { id: "turkish", code: "tr", labelAr: "التركية", labelEn: "Turkish", nativeName: "Türkçe", dir: "ltr" },
  { id: "urdu", code: "ur", labelAr: "الأردية", labelEn: "Urdu", nativeName: "اردو", dir: "rtl", fontClass: "font-urdu" },
  { id: "hindi", code: "hi", labelAr: "الهندية", labelEn: "Hindi", nativeName: "हिन्दी", dir: "ltr" },
  { id: "chinese", code: "zh", labelAr: "الصينية", labelEn: "Chinese", nativeName: "中文", dir: "ltr" },
  { id: "japanese", code: "ja", labelAr: "اليابانية", labelEn: "Japanese", nativeName: "日本語", dir: "ltr" },
];

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: "kore",
    geminiVoice: "Kore",
    nameAr: "نور (Kore)",
    nameEn: "Kore",
    roleAr: "إلقاء واضح ومتزن",
    roleEn: "Clear & balanced",
    gender: "female",
    personaHint: "Clear, crisp, studio broadcast narration with natural pacing.",
  },
  {
    id: "aoede",
    geminiVoice: "Aoede",
    nameAr: "سلمى (Aoede)",
    nameEn: "Aoede",
    roleAr: "دافئ ووثائقي",
    roleEn: "Warm documentary",
    gender: "female",
    personaHint: "Warm, velvety documentary voice with gentle emotional nuance.",
  },
  {
    id: "zephyr",
    geminiVoice: "Zephyr",
    nameAr: "ليان (Zephyr)",
    nameEn: "Zephyr",
    roleAr: "حيوي وعصري",
    roleEn: "Bright & modern",
    gender: "female",
    personaHint: "Bright, approachable modern voice suited for explainers and videos.",
  },
  {
    id: "leda",
    geminiVoice: "Leda",
    nameAr: "رنا (Leda)",
    nameEn: "Leda",
    roleAr: "ناعم وسلس",
    roleEn: "Soft & conversational",
    gender: "female",
    personaHint: "Calm, soft conversational cadence ideal for storytelling and lessons.",
  },
  {
    id: "charon",
    geminiVoice: "Charon",
    nameAr: "طارق (Charon)",
    nameEn: "Charon",
    roleAr: "عميق وإذاعي",
    roleEn: "Deep broadcast",
    gender: "male",
    personaHint: "Deep, resonant authoritative voice ideal for news and documentaries.",
  },
  {
    id: "puck",
    geminiVoice: "Puck",
    nameAr: "عمر (Puck)",
    nameEn: "Puck",
    roleAr: "نشط وحماسي",
    roleEn: "Upbeat & expressive",
    gender: "male",
    personaHint: "Energetic, expressive storyteller with crisp articulation.",
  },
  {
    id: "fenrir",
    geminiVoice: "Fenrir",
    nameAr: "ماجد (Fenrir)",
    nameEn: "Fenrir",
    roleAr: "قوي ودرامي",
    roleEn: "Bold & dramatic",
    gender: "male",
    personaHint: "Rich, bold dramatic delivery for trailers and impactful intros.",
  },
  {
    id: "orus",
    geminiVoice: "Orus",
    nameAr: "خالد (Orus)",
    nameEn: "Orus",
    roleAr: "هادئ ورصين",
    roleEn: "Calm & measured",
    gender: "male",
    personaHint: "Measured, calm, trustworthy tone suited for corporate and educational content.",
  },
];

export const EMOTION_OPTIONS: EmotionOption[] = [
  { id: "neutral", labelAr: "متوازن", labelEn: "Balanced" },
  { id: "warm", labelAr: "دافئ", labelEn: "Warm" },
  { id: "excited", labelAr: "حماسي", labelEn: "Energetic" },
  { id: "calm", labelAr: "هادئ", labelEn: "Calm" },
  { id: "serious", labelAr: "جاد", labelEn: "Serious" },
  { id: "storyteller", labelAr: "سردي", labelEn: "Storyteller" },
];

export const PACE_OPTIONS: PaceOption[] = [
  { id: "slow", labelAr: "بطيء", labelEn: "Slow" },
  { id: "normal", labelAr: "طبيعي", labelEn: "Normal" },
  { id: "fast", labelAr: "سريع", labelEn: "Fast" },
];

export const POLISH_GOALS: PolishGoalOption[] = [
  { id: "clarity", labelAr: "تحسين الوضوح", labelEn: "Clarity" },
  { id: "broadcast", labelAr: "أسلوب إذاعي", labelEn: "Broadcast" },
  { id: "concise", labelAr: "اختصار ذكي", labelEn: "Concise" },
  { id: "warm", labelAr: "نبرة دافئة", labelEn: "Warm tone" },
];

export const SAMPLE_PHRASES: SamplePhrase[] = [
  {
    id: "ar-doc",
    language: "arabic",
    titleAr: "مقدمة وثائقية",
    titleEn: "Documentary intro",
    text: "في قلب الصحراء العربية، حيث يلتقي السكون بالتاريخ، تروي الرمال حكايات قوافل عبرت هذه الأرض منذ آلاف السنين.",
  },
  {
    id: "ar-tech",
    language: "arabic",
    titleAr: "إعلان تقني",
    titleEn: "Product launch",
    text: "مرحباً بكم في الجيل الجديد من أدوات الصوت والفيديو. حوّل نصوصك ومقاطعك إلى تجربة مسموعة ومرئية دقيقة خلال لحظات.",
  },
  {
    id: "en-explainer",
    language: "english",
    titleAr: "شرح باللغة الإنجليزية",
    titleEn: "Explainer script",
    text: "Welcome to Sada Studio. Turn any script into natural voice narration, or translate and caption video playback with pinpoint timing.",
  },
  {
    id: "fr-intro",
    language: "french",
    titleAr: "تحية بالفرنسية",
    titleEn: "French intro",
    text: "Bienvenue dans notre studio vocal. Transformez vos idées en narrations claires et naturelles en quelques secondes.",
  },
];

export const UI_COPY = {
  ar: {
    brand: "استوديو صدى",
    subtitle: "منصة الصوت وترجمة الفيديو",
    navStudio: "الاستوديو الصوتي",
    navVideo: "ترجمة الفيديو",
    navLibrary: "السجل المحفوظ",
    themeLight: "الوضع الفاتح",
    themeDark: "الوضع الداكن",
    editorTitle: "محرر النص والإلقاء",
    editorHint: "اكتب أو الصق النص ثم اختر الصوت والنبرة للتوليد الفوري",
    translate: "ترجمة النص",
    polish: "تحسين الصياغة",
    transcribe: "تفريغ ملف صوتي",
    singleMode: "صوت مفرد",
    dialogueMode: "حوار ثنائي",
    speaker1: "المتحدث الأول",
    speaker2: "المتحدث الثاني",
    languageLabel: "لغة الإلقاء",
    voiceLabel: "الصوت",
    emotionLabel: "النبرة",
    paceLabel: "السرعة",
    styleNote: "توجيه إضافي للأداء (اختياري)",
    stylePlaceholder: "مثال: توقف قليلاً بعد الفواصل، نبرة وثائقية هادئة...",
    generate: "توليد الصوت",
    generating: "جارٍ التوليد...",
    previewVoice: "معاينة الصوت",
    previewing: "جارٍ التحضير...",
    chars: "حرف",
    clear: "مسح",
    samples: "نصوص جاهزة",
    historyEmpty: "لا توجد تسجيلات محفوظة بعد. ولّد أول مقطع صوتي ليظهر هنا.",
    useInEditor: "فتح في المحرر",
    delete: "حذف",
    latestOutput: "أحدث تسجيل جاهز",
    exportWav: "تحميل WAV",
    download: "تحميل",
    play: "تشغيل",
    pause: "إيقاف",
  },
  en: {
    brand: "Sada Studio",
    subtitle: "Voice & Video Translation",
    navStudio: "Voice Studio",
    navVideo: "Video Translate",
    navLibrary: "Saved History",
    themeLight: "Light mode",
    themeDark: "Dark mode",
    editorTitle: "Script & Narration Editor",
    editorHint: "Write or paste a script, pick a voice and delivery style, then synthesize",
    translate: "Translate",
    polish: "Polish script",
    transcribe: "Transcribe audio",
    singleMode: "Single speaker",
    dialogueMode: "Dual dialogue",
    speaker1: "Speaker 1",
    speaker2: "Speaker 2",
    languageLabel: "Output language",
    voiceLabel: "Voice",
    emotionLabel: "Tone",
    paceLabel: "Pace",
    styleNote: "Performance direction (optional)",
    stylePlaceholder: "e.g., Slight pause after commas, calm documentary cadence...",
    generate: "Generate speech",
    generating: "Generating...",
    previewVoice: "Preview voice",
    previewing: "Preparing...",
    chars: "chars",
    clear: "Clear",
    samples: "Quick samples",
    historyEmpty: "No saved audio yet. Generate your first track to see it here.",
    useInEditor: "Load script",
    delete: "Delete",
    latestOutput: "Latest output",
    exportWav: "Download WAV",
    download: "Download",
    play: "Play",
    pause: "Pause",
  },
} as const;
