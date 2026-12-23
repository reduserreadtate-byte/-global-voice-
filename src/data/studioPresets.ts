export type LanguageId =
  | "arabic"
  | "turkish"
  | "english"
  | "french"
  | "spanish"
  | "urdu"
  | "german"
  | "italian"
  | "portuguese"
  | "russian"
  | "japanese"
  | "korean";

export type BaseVoiceId = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";
export type UiLang = "ar" | "en";
export type EmotionId =
  | "touching"
  | "sad"
  | "calm"
  | "enthusiastic"
  | "documentary"
  | "news"
  | "poetry";
export type PaceId = "very_slow" | "slow" | "normal" | "fast";
export type BuiltInMusicId = "none" | "sad" | "touching" | "documentary" | "calm" | "custom";
export type AcousticSpaceId = "dry" | "studio" | "hall";

export interface LanguageOption {
  id: LanguageId;
  dir: "rtl" | "ltr";
  useUrduFont: boolean;
  nativeName: string;
  arName: string;
  enName: string;
  defaultSample: string;
  speaker2DefaultSample: string;
}

export type VoiceAge = "young" | "adult" | "mature";
export type VoicePitch = "deep" | "balanced" | "bright";
export type VoiceTexture = "warm" | "crisp" | "raspy" | "soft" | "authoritative";

export interface CustomVoiceSpec {
  id: string;
  name: string;
  gender: "female" | "male";
  baseVoice: BaseVoiceId;
  age: VoiceAge;
  pitch: VoicePitch;
  texture: VoiceTexture;
  description: string;
  bestFor?: string;
}

export interface VoicePersona {
  id: string;
  baseVoice: BaseVoiceId;
  gender: "female" | "male";
  arName: string;
  enName: string;
  arDescription: string;
  enDescription: string;
  arBestFor: string;
  enBestFor: string;
  personaHint: string;
  isCustom?: boolean;
  customSpec?: CustomVoiceSpec;
}

export interface EmotionOption {
  id: EmotionId;
  arLabel: string;
  enLabel: string;
}

export interface PaceOption {
  id: PaceId;
  arLabel: string;
  enLabel: string;
  multiplierLabel: string;
}

export interface PausePreset {
  seconds: number;
  arLabel: string;
  enLabel: string;
  token: string;
}

export interface MusicPreset {
  id: BuiltInMusicId;
  arLabel: string;
  enLabel: string;
}

export interface SamplePhrase {
  id: string;
  language: LanguageId;
  emotion: EmotionId;
  mode: "single" | "dialogue";
  arTitle: string;
  enTitle: string;
  arTranslation: string;
  enTranslation: string;
  text: string;
  speaker2Text?: string;
}

export interface PronunciationRule {
  id: string;
  term: string;
  spokenAs: string;
  enabled: boolean;
}

export function applyPronunciationRules(
  text: string,
  rules: PronunciationRule[]
): string {
  let result = text;
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const term = rule.term.trim();
    if (!term) continue;
    result = result.split(term).join(rule.spokenAs);
  }
  return result;
}

export const MAX_CHAR_LIMIT = 25000;
export const CHUNK_SIZE_CHARS = 3400;

export const PAUSE_PRESETS: PausePreset[] = [
  { seconds: 0.5, arLabel: "وقفة 0.5 ث", enLabel: "0.5s Pause", token: "[pause:0.5s]" },
  { seconds: 1, arLabel: "وقفة 1 ث", enLabel: "1s Pause", token: "[pause:1s]" },
  { seconds: 2, arLabel: "وقفة 2 ث", enLabel: "2s Pause", token: "[pause:2s]" },
  { seconds: 3, arLabel: "وقفة 3 ث", enLabel: "3s Pause", token: "[pause:3s]" },
  { seconds: 5, arLabel: "وقفة 5 ث", enLabel: "5s Pause", token: "[pause:5s]" },
];

export interface ExpressionCuePreset {
  token: string;
  arLabel: string;
  enLabel: string;
}

export const EXPRESSION_CUES: ExpressionCuePreset[] = [
  { token: "<breath>", arLabel: "نَفَس طبيعي", enLabel: "Breath" },
  { token: "<laugh>", arLabel: "ضحكة خفيفة", enLabel: "Laugh" },
  { token: "<gasp>", arLabel: "شهقة دهشة", enLabel: "Gasp" },
];

export interface AcousticSpaceOption {
  id: AcousticSpaceId;
  arLabel: string;
  enLabel: string;
}

export const ACOUSTIC_SPACE_OPTIONS: AcousticSpaceOption[] = [
  { id: "dry", arLabel: "استوديو معزول", enLabel: "Dry Booth" },
  { id: "studio", arLabel: "غرفة دافئة", enLabel: "Warm Room" },
  { id: "hall", arLabel: "قاعة سينمائية", enLabel: "Cinematic Hall" },
];

export const MUSIC_PRESETS: MusicPreset[] = [
  { id: "none", arLabel: "بدون موسيقى", enLabel: "No Music" },
  { id: "sad", arLabel: "موسيقى حزينة", enLabel: "Sad" },
  { id: "touching", arLabel: "موسيقى مؤثرة", enLabel: "Touching" },
  { id: "documentary", arLabel: "موسيقى وثائقية", enLabel: "Documentary" },
  { id: "calm", arLabel: "موسيقى هادئة", enLabel: "Calm" },
  { id: "custom", arLabel: "رفع ملف موسيقي", enLabel: "Custom File" },
];

export const STUDIO_LANGUAGES: LanguageOption[] = [
  {
    id: "arabic",
    dir: "rtl",
    useUrduFont: false,
    nativeName: "العربية",
    arName: "العربية",
    enName: "Arabic",
    defaultSample:
      "في صمت الليل تتجلى الذكريات، [pause:1s] وتبقى الكلمات الصادقة جسراً يربط القلوب مهما باعدت بينها المسافات.",
    speaker2DefaultSample:
      "صدقت، فالصوت الدافئ يمنح الحكاية روحاً تجعل المستمع يعيش كل تفصيلها.",
  },
  {
    id: "turkish",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "Türkçe",
    arName: "التركية",
    enName: "Turkish",
    defaultSample:
      "Bazı hikâyeler kelimelere sığmaz; [pause:1s] ancak kalpten gelen bir sesle anlatıldığında yüzyıllar boyunca yaşamaya devam eder.",
    speaker2DefaultSample:
      "Haklısın, özellikle sabah sessizliğinde bu satırları dinlemek insana derin bir huzur veriyor.",
  },
  {
    id: "english",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "English",
    arName: "الإنجليزية",
    enName: "English",
    defaultSample:
      "Across distant valleys and quiet oceans, [pause:1s] every human voice carries a memory waiting to be heard and remembered.",
    speaker2DefaultSample:
      "And when told with honesty and warmth, even the simplest story can move people everywhere.",
  },
  {
    id: "french",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "Français",
    arName: "الفرنسية",
    enName: "French",
    defaultSample:
      "Dans le silence du matin, [pause:1s] chaque mot prononcé avec sincérité éclaire l'histoire et touche profondément le cœur.",
    speaker2DefaultSample:
      "C'est vrai, une narration calme et expressive donne immédiatement vie aux images.",
  },
  {
    id: "spanish",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "Español",
    arName: "الإسبانية",
    enName: "Spanish",
    defaultSample:
      "Hay momentos en la historia que solo cobran vida [pause:1s] cuando una voz serena nos recuerda lo que realmente importa.",
    speaker2DefaultSample:
      "Totalmente de acuerdo, la emoción en la voz convierte cualquier relato en un recuerdo inolvidable.",
  },
  {
    id: "urdu",
    dir: "rtl",
    useUrduFont: true,
    nativeName: "اردو",
    arName: "الأردية",
    enName: "Urdu",
    defaultSample:
      "کچھ کہانیاں وقت کے ساتھ خاموش ہو جاتی ہیں، [pause:1s] مگر سچے جذبے سے بیان کی گئی آواز صدیوں تک دلوں میں زندہ رہتی ہے۔",
    speaker2DefaultSample:
      "بالکل درست، پرخلوص لہجہ ہر جملے کو ایک نئی روح اور گہرائی عطا کرتا ہے۔",
  },
  {
    id: "german",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "Deutsch",
    arName: "الألمانية",
    enName: "German",
    defaultSample:
      "In der Stille des Augenblicks [pause:1s] trägt jede ruhige Stimme eine Geschichte, die weit über die Zeit hinausreicht.",
    speaker2DefaultSample:
      "Genau das verleiht dokumentarischen Erzählungen ihre besondere Tiefe und Glaubwürdigkeit.",
  },
  {
    id: "italian",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "Italiano",
    arName: "الإيطالية",
    enName: "Italian",
    defaultSample:
      "Nel silenzio della sera, [pause:1s] ogni parola pronunciata con sincerità diventa un ponte tra le emozioni e la memoria.",
    speaker2DefaultSample:
      "È vero, il tono giusto trasforma una semplice frase in un racconto indimenticabile.",
  },
  {
    id: "portuguese",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "Português",
    arName: "البرتغالية",
    enName: "Portuguese",
    defaultSample:
      "No silêncio do amanhecer, [pause:1s] uma voz serena e verdadeira consegue despertar lembranças que o tempo não apagou.",
    speaker2DefaultSample:
      "Sem dúvida, a emoção na narração aproxima o ouvinte de cada detalhe da história.",
  },
  {
    id: "russian",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "Русский",
    arName: "الروسية",
    enName: "Russian",
    defaultSample:
      "В тишине уходящего дня [pause:1s] искренний голос оживляет воспоминания и делает каждую историю по-настоящему близкой.",
    speaker2DefaultSample:
      "Согласен, выразительная интонация помогает прочувствовать каждое слово.",
  },
  {
    id: "japanese",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "日本語",
    arName: "اليابانية",
    enName: "Japanese",
    defaultSample:
      "静かな夜の中で、 [pause:1s] 心から語られる言葉は時代を超えて人々の記憶に深く響き続けます。",
    speaker2DefaultSample:
      "そうですね、落ち着いた語り口が物語に温かみを与えてくれます。",
  },
  {
    id: "korean",
    dir: "ltr",
    useUrduFont: false,
    nativeName: "한국어",
    arName: "الكورية",
    enName: "Korean",
    defaultSample:
      "고요한 새벽의 공기 속에서 [pause:1s] 진심을 담은 목소리는 오랜 시간이 지나도 잊히지 않는 울림을 남깁니다.",
    speaker2DefaultSample:
      "맞아요, 차분하고 따뜻한 어조가 이야기에 깊은 여운을 더해줍니다.",
  },
];

export const BASE_VOICE_OPTIONS: {
  id: BaseVoiceId;
  gender: "male" | "female";
  arLabel: string;
  enLabel: string;
}[] = [
  { id: "Charon", gender: "male", arLabel: "Charon — رخيم ووقور", enLabel: "Charon — Deep & Grounded" },
  { id: "Fenrir", gender: "male", arLabel: "Fenrir — دافئ ووجداني", enLabel: "Fenrir — Warm & Expressive" },
  { id: "Puck", gender: "male", arLabel: "Puck — حيوي ومشرق", enLabel: "Puck — Crisp & Energetic" },
  { id: "Kore", gender: "female", arLabel: "Kore — رصين وواضح", enLabel: "Kore — Poised & Clear" },
  { id: "Zephyr", gender: "female", arLabel: "Zephyr — ناعم وشجي", enLabel: "Zephyr — Soft & Lyrical" },
];

export const VOICE_AGE_OPTIONS: {
  id: VoiceAge;
  arLabel: string;
  enLabel: string;
  promptHint: string;
}[] = [
  { id: "young", arLabel: "شبابي", enLabel: "Young", promptHint: "young adult" },
  { id: "adult", arLabel: "متوسط العمر", enLabel: "Adult", promptHint: "adult" },
  { id: "mature", arLabel: "ناضج ووقور", enLabel: "Mature", promptHint: "mature, seasoned" },
];

export const VOICE_PITCH_OPTIONS: {
  id: VoicePitch;
  arLabel: string;
  enLabel: string;
  promptHint: string;
}[] = [
  { id: "deep", arLabel: "عميق / رخيم", enLabel: "Deep", promptHint: "deep resonant low-register" },
  { id: "balanced", arLabel: "متوازن", enLabel: "Balanced", promptHint: "balanced natural mid-register" },
  { id: "bright", arLabel: "مشرق / حاد", enLabel: "Bright", promptHint: "bright, clear upper-register" },
];

export const VOICE_TEXTURE_OPTIONS: {
  id: VoiceTexture;
  arLabel: string;
  enLabel: string;
  promptHint: string;
}[] = [
  { id: "warm", arLabel: "دافئ", enLabel: "Warm", promptHint: "warm and heartfelt timbre" },
  { id: "authoritative", arLabel: "رصين / فخم", enLabel: "Authoritative", promptHint: "commanding, cinematic gravitas" },
  { id: "crisp", arLabel: "صافي وإذاعي", enLabel: "Crisp", promptHint: "crisp broadcast-clarity diction" },
  { id: "soft", arLabel: "ناعم وهادئ", enLabel: "Soft", promptHint: "soft, gentle, intimate breathiness" },
  { id: "raspy", arLabel: "ببحّة درامية", enLabel: "Textured / Raspy", promptHint: "subtle dramatic gravelly texture" },
];

export function buildCustomVoicePersonaHint(spec: {
  gender: "male" | "female";
  age: VoiceAge;
  pitch: VoicePitch;
  texture: VoiceTexture;
  description: string;
}): string {
  const ageHint =
    VOICE_AGE_OPTIONS.find((a) => a.id === spec.age)?.promptHint ?? "adult";
  const pitchHint =
    VOICE_PITCH_OPTIONS.find((p) => p.id === spec.pitch)?.promptHint ?? "balanced";
  const textureHint =
    VOICE_TEXTURE_OPTIONS.find((t) => t.id === spec.texture)?.promptHint ?? "warm timbre";
  const genderWord = spec.gender === "male" ? "male" : "female";
  const baseProfile = `Custom voice persona design: ${ageHint} ${genderWord} narrator with ${pitchHint} pitch and ${textureHint}`;
  const notes = spec.description.trim();
  return notes ? `${baseProfile}. Character description: ${notes}` : baseProfile;
}

export function customSpecToVoicePersona(spec: CustomVoiceSpec): VoicePersona {
  const ageMeta = VOICE_AGE_OPTIONS.find((a) => a.id === spec.age);
  const pitchMeta = VOICE_PITCH_OPTIONS.find((p) => p.id === spec.pitch);
  const textureMeta = VOICE_TEXTURE_OPTIONS.find((t) => t.id === spec.texture);

  const arTraits = [ageMeta?.arLabel, pitchMeta?.arLabel, textureMeta?.arLabel]
    .filter(Boolean)
    .join(" · ");
  const enTraits = [ageMeta?.enLabel, pitchMeta?.enLabel, textureMeta?.enLabel]
    .filter(Boolean)
    .join(" · ");

  const desc = spec.description.trim();
  const bestFor = spec.bestFor?.trim();

  return {
    id: spec.id,
    baseVoice: spec.baseVoice,
    gender: spec.gender,
    arName: `${spec.name} — صوت مخصص`,
    enName: `${spec.name} — Custom Voice`,
    arDescription: desc || arTraits,
    enDescription: desc || enTraits,
    arBestFor: bestFor || arTraits,
    enBestFor: bestFor || enTraits,
    personaHint: buildCustomVoicePersonaHint(spec),
    isCustom: true,
    customSpec: spec,
  };
}

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: "tariq-doc",
    baseVoice: "Charon",
    gender: "male",
    arName: "طارق — صوت رجولي وثائقي عميق",
    enName: "Tariq — Deep Documentary Male",
    arDescription: "صوت رجولي رخيم ووقور يمنح المشاهد الوثائقية والتاريخية هيبة وعمقاً",
    enDescription: "Deep, grounded male timbre crafted for documentary narration",
    arBestFor: "الوثائقيات · التاريخ · السرد الملحمي",
    enBestFor: "Documentaries · History · Narration",
    personaHint: "Mature male documentary narrator with deep resonant chest tone and measured gravitas",
  },
  {
    id: "omar-story",
    baseVoice: "Fenrir",
    gender: "male",
    arName: "عمر — صوت رجولي وجداني مؤثر",
    enName: "Omar — Emotional Storyteller Male",
    arDescription: "نبرة دافئة ومؤثرة تناسب القصص الإنسانية والمقاطع الحزينة",
    enDescription: "Warm, empathetic male voice ideal for poignant human stories",
    arBestFor: "القصص المؤثرة · الحزن · الدراما",
    enBestFor: "Emotional Stories · Sad · Drama",
    personaHint: "Compassionate male storyteller with soft breathy warmth and heartfelt emotion",
  },
  {
    id: "bilal-calm",
    baseVoice: "Charon",
    gender: "male",
    arName: "بلال — صوت رجولي هادئ ومتزن",
    enName: "Bilal — Calm Reflective Male",
    arDescription: "نبرة هادئة صافية تناسب القراءة التعليمية والخواطر الليلية",
    enDescription: "Gentle, composed male voice suited for calm reflection and teaching",
    arBestFor: "الهدوء · التأمل · البودكاست",
    enBestFor: "Calm · Mindfulness · Podcasts",
    personaHint: "Gentle, calm adult male voice with soothing even pacing and soft edges",
  },
  {
    id: "karim-host",
    baseVoice: "Puck",
    gender: "male",
    arName: "كريم — صوت رجولي حماسي ومشرق",
    enName: "Karim — Enthusiastic Presenter Male",
    arDescription: "صوت شبابي واضح ونشيط للمحتوى الحماسي والحوارات",
    enDescription: "Bright, energetic young male voice for inspiring videos and hosts",
    arBestFor: "الحماس · التقديم · الإعلانات",
    enBestFor: "Enthusiastic · Hosting · Promos",
    personaHint: "Crisp, vibrant young adult male presenter with engaging upward energy",
  },
  {
    id: "salma-doc",
    baseVoice: "Kore",
    gender: "female",
    arName: "سلمى — صوت نسائي عميق للوثائقيات",
    enName: "Salma — Deep Documentary Female",
    arDescription: "صوت نسائي دافئ ومتزن بوضوح عالٍ للسرد الوثائقي المؤثر",
    enDescription: "Warm, poised female narrator built for heartfelt documentaries",
    arBestFor: "الوثائقيات · السرد · الثقافة",
    enBestFor: "Documentaries · Culture · Narration",
    personaHint: "Warm, poised adult female documentary narrator with rich clarity",
  },
  {
    id: "layla-poem",
    baseVoice: "Zephyr",
    gender: "female",
    arName: "ليلى — صوت نسائي هادئ وشجي",
    enName: "Layla — Calm Poetic Female",
    arDescription: "نبرة ناعمة ورقيقة مناسبة للشعر والمشاهد الحزينة والوجدانية",
    enDescription: "Soft, tender female timbre tailored for poetry and emotional scenes",
    arBestFor: "الحزن · الهدوء · الخواطر المؤثرة",
    enBestFor: "Sad · Calm · Poetic Reflection",
    personaHint: "Soft, delicate female voice with tender emotional vulnerability and lyrical flow",
  },
  {
    id: "noor-news",
    baseVoice: "Kore",
    gender: "female",
    arName: "نور — صوت نسائي إعلامي رصين",
    enName: "Noor — Crisp Broadcast Female",
    arDescription: "صوت إذاعي دقيق وواضح المخارج للتقارير الإخبارية والشروحات",
    enDescription: "Crisp, authoritative female broadcast voice for news and explainers",
    arBestFor: "الأخبار · التقارير · الشروحات",
    enBestFor: "News · Reports · Explainers",
    personaHint: "Articulate, confident female broadcast journalist with crisp diction",
  },
  {
    id: "yasmin-vivid",
    baseVoice: "Zephyr",
    gender: "female",
    arName: "ياسمين — صوت نسائي حماسي ومشرق",
    enName: "Yasmin — Enthusiastic Bright Female",
    arDescription: "صوت نسائي حيوي ومعبّر للحكايات المشوقة والمقدمات الحماسية",
    enDescription: "Lively, expressive female voice for uplifting intros and storytelling",
    arBestFor: "الحماس · الحوارات · القصص",
    enBestFor: "Enthusiastic · Dialogue · Storytelling",
    personaHint: "Bright, expressive female voice with warm enthusiasm and lively inflection",
  },
];

export const EMOTION_OPTIONS: EmotionOption[] = [
  { id: "touching", arLabel: "مؤثر ووجداني", enLabel: "Touching" },
  { id: "documentary", arLabel: "وثائقي عميق", enLabel: "Documentary" },
  { id: "sad", arLabel: "حزين وشجي", enLabel: "Sad" },
  { id: "calm", arLabel: "هادئ وتأملي", enLabel: "Calm" },
  { id: "enthusiastic", arLabel: "حماسي وملهم", enLabel: "Enthusiastic" },
  { id: "news", arLabel: "إخباري رسمي", enLabel: "News" },
  { id: "poetry", arLabel: "إلقاء أدبي", enLabel: "Poetry" },
];

export const PACE_OPTIONS: PaceOption[] = [
  { id: "very_slow", arLabel: "بطيء جداً", enLabel: "Very Slow", multiplierLabel: "0.80x" },
  { id: "slow", arLabel: "بطيء", enLabel: "Slow", multiplierLabel: "0.90x" },
  { id: "normal", arLabel: "طبيعي", enLabel: "Normal", multiplierLabel: "1.00x" },
  { id: "fast", arLabel: "سريع", enLabel: "Fast", multiplierLabel: "1.15x" },
];

export const SAMPLE_PHRASES: SamplePhrase[] = [
  {
    id: "ar-touching",
    language: "arabic",
    emotion: "touching",
    mode: "single",
    arTitle: "سرد عربي وثائقي مؤثر",
    enTitle: "Touching Arabic Documentary",
    arTranslation: "نص عربي تأملي مع وقفات درامية جاهز للتعليق الصوتي.",
    enTranslation: "Reflective Arabic narration with dramatic pauses.",
    text: "حين يمرّ الزمن بصمت، [pause:1s] ندرك أن اللحظات البسيطة والقلوب الرحيمة هي الأثر الأبقى في ذاكرة الإنسان.",
  },
  {
    id: "tr-doc",
    language: "turkish",
    emotion: "documentary",
    mode: "single",
    arTitle: "مقدمة وثائقية باللغة التركية",
    enTitle: "Turkish Documentary Intro",
    arTranslation:
      "بعض الحكايات لا تتسع لها الكلمات، لكنها حين تُروى بصوت صادق تبقى حية عبر القرون.",
    enTranslation:
      "Some stories cannot fit into words alone, yet when told with a voice from the heart they live for centuries.",
    text: "Bazı hikâyeler kelimelere sığmaz; [pause:1s] ancak kalpten gelen bir sesle anlatıldığında yüzyıllar boyunca yaşamaya devam eder.",
  },
  {
    id: "en-doc",
    language: "english",
    emotion: "sad",
    mode: "single",
    arTitle: "مشهد وثائقي إنجليزي حزين",
    enTitle: "Poignant English Documentary",
    arTranslation:
      "تحت سماء الخريف الهادئة، لا تزال البيوت الحجرية الخالية تحتفظ بأصداء من سكنوا هذا الوادي يوماً.",
    enTranslation:
      "Beneath the quiet autumn sky, the empty stone houses still hold the echoes of those who once called this valley home.",
    text: "Beneath the quiet autumn sky, [pause:1s] the empty stone houses still hold the echoes of those who once called this valley home.",
  },
  {
    id: "fr-calm",
    language: "french",
    emotion: "calm",
    mode: "single",
    arTitle: "تأمل هادئ بالفرنسية",
    enTitle: "Calm French Narration",
    arTranslation: "في هدوء الفجر تتنفس الطبيعة ببطء، ويذكرنا كل شعاع أن البداية الجديدة ممكنة دائماً.",
    enTranslation: "In the quiet dawn, nature breathes slowly and every ray reminds us a new beginning is possible.",
    text: "Dans la douceur de l'aube, [pause:1s] la nature respire lentement et chaque rayon rappelle qu'un nouveau départ reste toujours possible.",
  },
  {
    id: "es-enthusiastic",
    language: "spanish",
    emotion: "enthusiastic",
    mode: "single",
    arTitle: "رسالة ملهمة بالإسبانية",
    enTitle: "Inspiring Spanish Narration",
    arTranslation: "كل خطوة شجاعة تفتح طريقاً جديداً نحو المستقبل الذي نحلم ببنائه معاً.",
    enTranslation: "Every brave step opens a new path toward the future we dream of building together.",
    text: "Cada paso valiente abre un camino nuevo [pause:0.5s] hacia el futuro que soñamos construir juntos, con pasión y esperanza.",
  },
  {
    id: "ur-poetry",
    language: "urdu",
    emotion: "poetry",
    mode: "single",
    arTitle: "إلقاء أدبي باللغة الأردية",
    enTitle: "Literary Urdu Recitation",
    arTranslation: "بعض الأصوات تمنح الكلمات حياةً وعمقاً يبقى أثره في الوجدان طويلاً.",
    enTranslation: "Some voices breathe timeless life and depth into words.",
    text: "خودی کو کر بلند اتنا کہ ہر تقدیر سے پہلے، [pause:1s] خدا بندے سے خود پوچھے بتا تیری رضا کیا ہے۔",
  },
  {
    id: "ar-dialogue-doc",
    language: "arabic",
    emotion: "documentary",
    mode: "dialogue",
    arTitle: "حوار ثنائي وثائقي بالعربية",
    enTitle: "Arabic Documentary Dialogue",
    arTranslation: "حوار صوتي ثنائي بين راوٍ ومحللة ثقافية جاهز للتشغيل المباشر.",
    enTranslation: "Two-speaker Arabic documentary exchange ready to synthesize.",
    text: "حين ننظر إلى المخطوطات القديمة في هذه المكتبة، نكتشف أن كل سطر يحكي رحلة مدينة بأكملها.",
    speaker2Text: "صحيح، والأجمل أن حفظ هذه النصوص رقمياً يمنح الأجيال الجديدة فرصة لسماع التاريخ حياً.",
  },
  {
    id: "en-dialogue-podcast",
    language: "english",
    emotion: "enthusiastic",
    mode: "dialogue",
    arTitle: "حوار بودكاست إنجليزي تفاعلي",
    enTitle: "English Podcast Dialogue",
    arTranslation: "نموذج حوار إذاعي حيوي بين مضيف وضيفة باللغة الإنجليزية.",
    enTranslation: "Lively English podcast conversation between two distinct voices.",
    text: "Welcome back to the studio! Today we are exploring how sound design transforms simple narration into cinema.",
    speaker2Text: "Thanks for having me. When a pause hits at the right moment, the listener leans right into the story.",
  },
];

export const UI_COPY = {
  ar: {
    brand: "استوديو الصوت العالمي",
    navStudio: "الاستوديو",
    navVideoTranslate: "ترجمة الفيديو المباشرة",
    navExamples: "نماذج",
    navVoices: "الأصوات",
    navHistory: "السجل",
    navCta: "توليد الصوت",
    themeToLight: "الوضع النهاري",
    themeToDark: "الوضع الليلي",
    heroTitle: "استوديو التعليق الصوتي العالمي بجميع اللغات",
    heroSubtitle:
      "حوّل نصوصك حتى 25,000 حرف إلى تعليق صوتي احترافي باللغة التي تختارها، مع وقفات الصمت الدرامية، ضبط المشاعر، ودمج الموسيقى الخلفية في ملف واحد.",
    modeSingle: "متحدث واحد",
    modeDialogue: "حوار ثنائي",
    languageLabel: "لغة التوليد الصوتي",
    translateToggleLabel: "تفعيل الترجمة الفورية",
    translatePlaceholder:
      "اكتب بأي لغة وسيتم ترجمتها فوراً إلى اللغة المختارة أدناه مع الحفاظ على وقفات الصمت...",
    translateBtn: "ترجمة فورية",
    translating: "جاري الترجمة...",
    transliterationLabel: "النطق الصوتي التقريبي",
    detectedLabel: "اللغة المكتشفة",
    textLabel: "النص الصوتي",
    speaker1Label: "المتحدث الأول",
    speaker2Label: "المتحدث الثاني",
    pausesLabel: "إدراج وقفة صمت عند المؤشر (اختياري):",
    cuesToggleBtn: "تعبيرات صوتية",
    cuesLabel: "إدراج تعبير صوتي عند المؤشر:",
    findReplaceBtn: "بحث واستبدال",
    findPlaceholder: "بحث عن كلمة أو نطق...",
    replacePlaceholder: "استبدال بـ...",
    replaceAllBtn: "استبدال الكل",
    polishToggleBtn: "تنسيق ذكي",
    polishGoalPauses: "إضافة وقفات درامية",
    polishGoalDoc: "تحسين أسلوبي وثائقي",
    polishGoalDiacritics: "ضبط التشكيل والنطق",
    polishRunBtn: "تطبيق التنسيق",
    polishingBtn: "جاري التنسيق...",
    undoBtn: "تراجع",
    pronunciationBtn: "قاموس النطق",
    pronunciationTitle: "قاموس النطق المخصص",
    pronunciationSubtitle:
      "استبدل المصطلحات الأجنبية أو الاختصارات بنطقها الصوتي الصحيح تلقائياً أثناء التوليد مع بقاء النص الأصلي نظيفاً للترجمة.",
    pronunciationTermLabel: "الكلمة أو الاختصار في النص",
    pronunciationSpokenLabel: "النطق الصوتي البديل",
    pronunciationTermPlaceholder: "مثال: AI Studio أو UNESCO",
    pronunciationSpokenPlaceholder: "مثال: إيه آي ستوديو أو اليونِسكو",
    pronunciationAddBtn: "إضافة قاعدة",
    pronunciationEmpty: "لا توجد قواعد نطق مخصصة بعد. أضف أي كلمة أو اختصار لتحسين نطقه تلقائياً.",
    pronunciationRulesActive: "قواعد نطق",
    speaker1NamePlaceholder: "اسم المتحدث الأول",
    speaker2NamePlaceholder: "اسم المتحدث الثاني",
    swapSpeakersBtn: "تبديل المتحدثين",
    importFileBtn: "استيراد ملف",
    importTruncatedNotice: "تم استيراد النص واقتصاره على الحد الأقصى (25,000 حرف).",
    transcribeBtn: "تفريغ MP4 / صوت",
    transcribeModalTitle: "استخراج النص من الفيديو والصوت (MP4 وغيرها)",
    transcribeModalSubtitle:
      "ارفع ملف فيديو (MP4 / MOV / WebM) أو ملفاً صوتياً (MP3 / WAV / M4A / OGG) لاستخراج الكلام بدقة عالية وتحويله فوراً لنص قابل للدبلجة والترجمة.",
    transcribeDropPrompt: "اضغط لاختيار ملف MP4 أو ملف صوتي من جهازك",
    transcribeFormatsHint: "يدعم MP4 · MOV · WebM · MP3 · WAV · M4A · OGG · AAC · FLAC",
    transcribeChangeFile: "تغيير الملف",
    transcribeModeLabel: "صيغة الاستخراج",
    transcribeModeClean: "نص متكامل نقي",
    transcribeModeTimestamps: "مع التوقيت الزمني",
    transcribeModeSpeakers: "تمييز المتحدثين",
    transcribeLangLabel: "لغة الملف الصوتي",
    transcribeLangAuto: "كشف تلقائي لجميع اللغات",
    transcribeStartBtn: "استخراج النص الآن",
    transcribeExtractingAudio: "جاري استخلاص المسار الصوتي من الملف...",
    transcribeProcessingChunk: "جاري تفريغ الجزء",
    transcribeResultLabel: "النص المستخرج (قابل للتعديل)",
    transcribeUseInEditorBtn: "استخدام في المحرر",
    transcribeUseDialogueBtn: "تحميل كحوار ثنائي",
    transcribeSendTranslateBtn: "إرسال للترجمة",
    transcribeDownloadTxt: "تنزيل TXT",
    transcribeDownloadSrt: "تنزيل SRT",
    transcribeNoAudioErr: "لم يتم العثور على مسار صوتي قابل للاستخراج داخل هذا الملف.",
    transcribeLargeUnsupportedErr:
      "تعذر استخلاص الصوت من هذا الملف كبير الحجم في المتصفح. جرّب صيغة MP4/MP3/WAV قياسية.",
    transcribeEnhanceAudioLabel: "تنقية الصوت ورفع الوضوح قبل الاستخراج",
    transcribeEnhanceAudioHint:
      "يزيل الضوضاء المنخفضة ويوازن الصوت الضعيف ويقسم المقاطع عند وقفات الصمت تلقائياً",
    transcribeTermsLabel: "أسماء أو مصطلحات خاصة (اختياري لرفع الدقة)",
    transcribeTermsPlaceholder:
      "مثال: أسماء أشخاص، شركات، مصطلحات تقنية أو علامات تجارية...",
    transcribeDownloadAudioBtn: "استخراج الصوت (WAV)",
    transcribeDownloadingAudioBtn: "جاري استخراج الصوت...",
    transcribeAudioReadyNotice: "تم استخراج المسار الصوتي الصافي وتنزيله بصيغة WAV.",
    transcribeStageDecoding: "جاري فك تشفير الصوت من الملف...",
    transcribeStageEnhancing: "جاري تنقية الصوت وموازنة الوضوح...",
    transcribeStageChunking: "جاري تقسيم الصوت عند وقفات الصمت...",
    transcribeEmptySpeechErr: "لم يتم رصد كلام واضح قابل للتفريغ في هذا الملف.",
    transcribeCancelledNotice: "تم إيقاف التفريغ مع الاحتفاظ بالنص المستخرج حتى الآن.",
    videoLiveTitle: "ترجمة صوت الفيديو أثناء التشغيل",
    videoLiveSubtitle:
      "ارفع فيديو محلياً (MP4 / WebM / MOV) أو أدخل رابطاً يدعم CORS، واختر أي لغة عالمية أو اكتب لغة مخصصة لتتبع الترجمة الفورية ومتابعة النص متزامناً مع التشغيل.",
    videoLiveSourceLocalBtn: "رفع ملف فيديو (MP4 / WebM)",
    videoLiveSourceUrlBtn: "رابط فيديو خارجي",
    videoLiveDropPrompt: "اضغط لاختيار ملف فيديو من جهازك (MP4 / WebM / MOV)",
    videoLiveDropActivePrompt: "أفلت ملف الفيديو هنا للبدء...",
    videoLiveChangeVideoBtn: "تغيير الفيديو",
    videoLiveUrlPlaceholder: "الصق رابط فيديو مباشر (https://example.com/video.mp4) أو رابط YouTube...",
    videoLiveLoadUrlBtn: "تحميل الرابط",
    videoLiveLoadingUrlBtn: "جاري الفحص...",
    videoLiveTargetLangLabel: "اللغة المستهدفة للترجمة",
    videoLiveOtherLangOption: "لغة أخرى (اكتبها يدوياً)...",
    videoLiveCustomLangPlaceholder: "اكتب اسم اللغة المطلوبة (مثال: الأمازيغية، التاميلية، النرويجية...)",
    videoLiveDetectedSource: "لغة المتحدث المكتشفة",
    videoLiveAutoDetectNote: "كشف تلقائي للغة المتحدث",
    videoLiveModeLabel: "وضع الترجمة",
    videoLiveModeLive: "فوري أثناء التشغيل",
    videoLiveModeLiveHint: "يلتقط صوت المشغّل مباشرة ويرسله على دفعات قصيرة فور التحدث.",
    videoLiveModeAccurate: "دقة عالية",
    videoLiveModeAccurateHint: "يحلل الصوت كاملاً بطوابع زمنية دقيقة أو عند تعذّر البث الفوري.",
    videoLiveAnalyzeBtn: "بدء التحليل الدقيق",
    videoLiveAnalyzingBtn: "جاري التحليل الدقيق...",
    videoLiveRestartLiveBtn: "تحديث البث الفوري",
    videoLiveToggleBarShow: "إظهار شريط الترجمة",
    videoLiveToggleBarHide: "إخفاء شريط الترجمة",
    videoLiveShowOriginalLabel: "عرض النص الأصلي",
    videoLiveAutoFollow: "تتبع تلقائي",
    videoLiveClearBtn: "مسح السجل",
    videoLiveCopyBtn: "نسخ الترجمة",
    videoLiveSendToStudioBtn: "دبلجة في الاستوديو",
    videoLiveStatusIdle: "جاهز — شغّل الفيديو لبدء الترجمة",
    videoLiveStatusListening: "يستمع ويترجم مباشرة أثناء التشغيل",
    videoLiveStatusPaused: "متوقف مؤقتاً — التتبع متزامن",
    videoLiveStatusAnalyzing: "جاري التحليل الدقيق للصوت...",
    videoLiveStatusTranslating: "جاري تحديث الترجمة إلى اللغة الجديدة...",
    videoLiveStatusReady: "الترجمة متزامنة وجاهزة",
    videoLiveStatusFallback: "تعذّر الالتقاط الفوري — تم التحويل لوضع الدقة العالية تلقائياً",
    videoLiveStatusError: "تعذّر إكمال الترجمة",
    videoLiveCaptionWaiting: "شغّل الفيديو ليظهر شريط الترجمة المباشرة متزامناً هنا...",
    videoLiveCaptionSilent: "بانتظار صوت المتحدث في المشهد الحالي...",
    videoLiveTranscriptTitle: "سجل الجمل المتزامنة",
    videoLiveTranscriptHint: "انقر على أي جملة للانتقال مباشرة إلى وقتها في الفيديو",
    videoLiveTranscriptEmpty: "عند بدء التشغيل أو التحليل ستظهر كل جملة مع توقيتها هنا وتتميّز تلقائياً أثناء التحدث.",
    videoLiveCorsAlertTitle: "تعذر قراءة صوت هذا الفيديو بسبب قيود المصدر (CORS)",
    videoLiveCorsYouTubeBody:
      "منصات البث الخارجية مثل YouTube وVimeo تمنع المتصفح من التقاط مسار الصوت. يرجى رفع ملف فيديو محلي (MP4 / WebM / MOV) لتعمل الترجمة الفورية وعالية الدقة مباشرة.",
    videoLiveCorsBlockedBody:
      "الخادم الخارجي يمنع المتصفح من قراءة بيانات الصوت بسبب سياسة CORS. يرجى تحميل الفيديو ورفعه كملف محلي للحصول على ترجمة متزامنة.",
    videoLiveUploadLocalCta: "رفع ملف فيديو محلي",
    videoLiveFallbackNotice: "تعذر التقاط البث الصوتي المباشر من المشغّل؛ تم التبديل تلقائياً إلى وضع «دقة عالية».",
    videoLiveNoSpeechErr: "لم يتم رصد كلام بشري واضح في هذا الفيديو.",
    videoLiveSmartBarTitle: "الترجمة الفورية أسفل الفيديو · التتبع الذكي",
    videoLiveWordFollowLabel: "تتبع الكلمات",
    videoLiveNextCueLabel: "التالي:",
    videoLivePrevBtn: "الجملة السابقة",
    videoLiveReplayBtn: "إعادة الجملة",
    videoLiveNextBtn: "الجملة التالية",
    videoLiveJumpActiveBtn: "العودة للجملة الحالية",
    videoLiveSearchPlaceholder: "ابحث داخل سجل الجمل...",
    videoLiveNoSearchMatch: "لا توجد جمل مطابقة لبحثك.",
    videoLiveSyncLabel: "التزامن",
    videoLiveTextSizeSmall: "صغير",
    videoLiveTextSizeMedium: "متوسط",
    videoLiveTextSizeLarge: "كبير",
    videoLiveTimelineLabel: "خريطة الجمل الزمنية",
    videoLiveRepairTimelineBtn: "معالجة الفجوات والمراجعة",
    videoLiveRepairingBtn: "جاري المعالجة...",
    videoLiveRepairTimelineHint: "معالجة الأماكن الفارغة المتقطعة أو الجمل التي تتطلب إعادة مراجعة وترجمة",
    videoLiveRepairDoneNotice: "تمت معالجة الأماكن الفارغة والجمل التي تتطلب مراجعة بنجاح.",
    videoLiveRepairCleanNotice: "تم فحص الشريط الزمني: لا توجد فراغات كلامية أو جمل تتطلب مراجعة.",
    videoLiveNeedsReviewLabel: "تتطلب مراجعة",
    videoLiveFilterAllBtn: "الكل",
    videoLiveFilterReviewBtn: "تتطلب مراجعة",
    videoLiveRepairSegmentBtn: "إصلاح هذه الجملة",
    videoLiveGapTooltipPrefix: "فجوة غير مترجمة",
    videoLiveRepairStageExtracting: "جاري فك تشفير الصوت لفحص الفجوات...",
    videoLiveRepairStageWindow: "جاري معالجة النطاق الصوتي",
    videoLiveRepairStageRetranslate: "جاري مراجعة وتصحيح ترجمة الجمل...",
    videoLiveDisplayOnVideo: "على الفيديو",
    videoLiveDisplayBelow: "أسفل الفيديو",
    videoLiveDisplayBoth: "كلاهما",
    videoLivePosBottom: "أسفل الإطار",
    videoLivePosTop: "أعلى الإطار",
    videoLiveFullscreenBtn: "ملء الشاشة مع الترجمة",
    videoLiveExitFullscreenBtn: "إنهاء ملء الشاشة",
    videoLiveDownloadVideoBtn: "تنزيل الفيديو مع الترجمة",
    videoLiveExportingBtn: "جاري تجهيز الفيديو...",
    videoLiveCancelExportBtn: "إلغاء التصدير",
    videoLiveExportProgressHint: "جاري دمج الترجمة مباشرة على إطارات الفيديو مع الصوت الأصلي",
    videoLiveExportReadyNotice: "تم تنزيل الفيديو المترجم بنجاح.",
    videoLiveExportNeedsSegments: "يرجى تشغيل الفيديو أو استخدام وضع الدقة العالية لتوليد الترجمة أولاً قبل التنزيل.",
    videoLiveExportUnsupportedErr: "المتصفح الحالي لا يدعم تصدير الفيديو المباشر أو تعذر قراءة ملف الفيديو.",
    videoLiveCaptionStyleBox: "صندوق داكن",
    videoLiveCaptionStyleCinema: "سينمائي",
    videoLiveCaptionStyleOutline: "بظلال فقط",
    videoLiveSpeedLabel: "السرعة",
    videoLiveLoopSentenceBtn: "تكرار الجملة",
    videoLiveEditSegmentBtn: "تعديل الترجمة",
    videoLiveSaveSegmentBtn: "حفظ",
    videoLiveCancelEditBtn: "إلغاء",
    videoLiveDeleteSegmentBtn: "حذف الجملة",
    videoLiveSegmentsCountLabel: "جملة مترجمة",
    videoLiveOriginalQualityBadge: "الجودة الأصلية محفوظة",
    videoLiveTimingStartLabel: "البداية",
    videoLiveTimingEndLabel: "النهاية",
    videoLiveDownloadTxtBtn: "تنزيل TXT",
    videoLiveDownloadSrtBtn: "تنزيل ملف ترجمة SRT",
    videoLiveClearSearchBtn: "مسح البحث",
    videoLiveRetranslateBtn: "تحديث الترجمة",
    videoLiveImportSrtBtn: "استيراد ملف ترجمة",
    videoLiveImportSrtErr: "تعذر قراءة ملف الترجمة أو لم يتم العثور على سطور زمنية صالحة (SRT / VTT / ASS).",
    videoLiveImportedBadge: "ملف ترجمة مستورد · مضاف للفيديو بدون أي تعديل",
    videoLiveImportedResumeAiBtn: "استئناف الترجمة التلقائية",
    videoLiveImportedStatus: "ملف ترجمة مستورد — يظهر ويُدمج مع الفيديو بدون تعديل",
    videoLiveAlignNowBtn: "محاذاة مع اللحظة الحالية",
    videoLiveShortcutsHint: "اختصارات: مسافة تشغيل/إيقاف · ←/→ تقديم/رجوع · [ / ] التنقل بين الجمل · R تكرار · F ملء الشاشة",
    videoLiveAppearanceSettingsBtn: "مظهر الترجمة والتزامن",
    videoLiveMutedWarning: "صوت الفيديو مكتوم حالياً — فعّل الصوت لاستمرار الالتقاط الفوري أو بدّل لوضع الدقة العالية.",
    videoLiveUnmuteBtn: "إلغاء كتم الصوت",
    videoLiveAddCueBtn: "إضافة جملة",
    videoLiveAddCuePlaceholder: "اكتب نص الجملة عند هذا التوقيت...",
    videoLiveOrDropSubtitles: "يمكنك أيضاً إفلات ملف ترجمة (.srt / .vtt / .ass) مباشرة",
    videoLiveDisplayModeLabel: "العرض",
    videoLiveCaptionPositionLabel: "الموضع",
    videoLiveCaptionStyleLabel: "النمط",
    videoLiveCaptionSizeLabel: "الحجم",
    clearPausesBtn: "إزالة الوقفات",
    clearBtn: "مسح",
    copyBtn: "نسخ",
    copied: "تم النسخ",
    wordsUnit: "كلمة",
    estDurationLabel: "المدة التقريبية",
    pausesSummaryLabel: "وقفات صمت",
    secondsUnit: "ث",
    shortcutHint: "Ctrl + Enter للتوليد",
    charsLimitNotice: "سيتم معالجة النص الطويل تلقائياً عبر",
    chunksUnit: "أجزاء مدمجة بسلاسة",
    tabVoice: "الأصوات",
    tabEmotion: "المشاعر والسرعة",
    tabMusic: "الهندسة والموسيقى",
    voiceSectionTitle: "الأصوات والمشاعر وسرعة النطق",
    genderAll: "الكل",
    genderMale: "أصوات رجالية",
    genderFemale: "أصوات نسائية",
    voiceLabel: "قائمة الأصوات المتنوعة",
    voice2Label: "صوت المتحدث الثاني",
    customVoicesGroup: "الأصوات المخصصة",
    builtInVoicesGroup: "الأصوات المدمجة",
    addCustomVoiceBtn: "صوت مخصص",
    editCustomVoiceBtn: "تعديل",
    deleteCustomVoiceBtn: "حذف",
    customVoiceModalTitleCreate: "تصميم صوت مخصص جديد",
    customVoiceModalTitleEdit: "تعديل الصوت المخصص",
    customVoiceModalSubtitle:
      "حدّد الخصائص الصوتية ووصف الشخصية ليقوم المحرك بتوليد نبرة مخصصة بدقة في جميع اللغات.",
    customVoiceNameLabel: "اسم الصوت",
    customVoiceNamePlaceholder: "مثال: صوت راوٍ تاريخي هادئ",
    customVoiceGenderLabel: "النوع",
    customVoiceBaseLabel: "النواة الصوتية الأساسية",
    customVoiceAgeLabel: "الفئة العمرية",
    customVoicePitchLabel: "طبقة الصوت",
    customVoiceTextureLabel: "خامة الصوت",
    customVoiceDescLabel: "وصف الشخصية والأداء (اختياري)",
    customVoiceDescPlaceholder:
      "صف أسلوب النطق المطلوب بحرية (مثال: صوت حكيم وقور بنبرة دافئة عميقة تناسب الأفلام الوثائقية والقصص المؤثرة)",
    customVoiceBestForLabel: "مجال الاستخدام (اختياري)",
    customVoiceBestForPlaceholder: "مثال: وثائقيات · قصص · بودكاست",
    customVoiceTestBtn: "معاينة قبل الحفظ",
    customVoiceSaveBtn: "حفظ الصوت",
    customVoiceUpdateBtn: "حفظ التعديلات",
    customVoiceCancelBtn: "إلغاء",
    customVoiceNameRequired: "يرجى إدخال اسم للصوت المخصص.",
    previewBtn: "معاينة الصوت",
    previewing: "جاري المعاينة...",
    emotionLabel: "نبرة المشاعر",
    paceLabel: "سرعة النطق",
    customStylePlaceholder: "توجيه إضافي للأداء (اختياري، مثل: نبرة هامسة دافئة)",
    musicSectionTitle: "الموسيقى الخلفية والدمج الصوتي",
    musicPresetLabel: "اختر نغمة مدمجة أو ارفع ملفك",
    musicUploadBtn: "اختيار ملف صوتي (MP3 / WAV / OGG)",
    musicUploadedLabel: "الملف المرفوع:",
    musicVolumeLabel: "مستوى صوت الموسيقى",
    musicIntroLabel: "مقدمة موسيقية قبل الكلام",
    musicIntroNone: "فوري (0 ث)",
    musicIntroShort: "1.5 ث",
    musicIntroMedium: "3 ث",
    autoDuckingLabel: "خفض تلقائي للموسيقى أثناء الكلام",
    autoDuckingHint: "يخفض الموسيقى بلطف عند النطق ويرفعها في وقفات الصمت",
    voiceMasteringLabel: "تحسين الصوت الإذاعي (Mastering)",
    voiceMasteringHint: "يوازن ديناميكية الصوت ويضيف دفئاً ووضوحاً استوديو فورياً",
    acousticSpaceLabel: "العمق والمساحة الصوتية",
    musicPreviewBtn: "معاينة الموسيقى",
    musicStopBtn: "إيقاف",
    musicMixingLabel: "جاري معالجة الصوت ودمج الموسيقى...",
    summaryMusicNone: "بدون موسيقى",
    summaryMastered: "محسّن",
    generateBtn: "توليد التعليق الصوتي",
    generatingBtn: "جاري التوليد...",
    cancelBtn: "إلغاء",
    progressLabel: "جاري معالجة الجزء",
    ofWord: "من",
    mergingLabel: "جاري دمج المقاطع الصوتية ووقفات الصمت...",
    outputTitle: "المقطع الصوتي النهائي",
    previewAudioTitle: "معاينة صوت المتحدث",
    outputEmpty:
      "اكتب النص وأضف وقفات الصمت أو الموسيقى الخلفية حسب رغبتك، ثم اضغط «توليد التعليق الصوتي» للاستماع والتحميل.",
    downloadWav: "تحميل WAV",
    downloadSrt: "ترجمة SRT",
    monitorFinalMix: "المزيج النهائي",
    monitorRawVoice: "الصوت الخام",
    loopToggle: "تكرار التشغيل",
    play: "تشغيل",
    pause: "إيقاف مؤقت",
    skipBack5: "رجوع 5 ثوانٍ",
    skipForward5: "تقديم 5 ثوانٍ",
    examplesTitle: "نماذج عالمية جاهزة للتجربة",
    examplesSubtitle: "انقر على أي نموذج لتحميله في الاستوديو وتجربة النبرة ووقفات الصمت مباشرة.",
    useExample: "تحميل في الاستوديو",
    voicesShowcaseTitle: "مكتبة الأصوات المتنوعة (رجال ونساء)",
    voicesShowcaseSubtitle: "معاينة فورية لأي صوت باللغة والمشاعر المختارة قبل التوليد الكامل، مع إمكانية تصميم أصواتك الخاصة.",
    voicesSearchPlaceholder: "ابحث بالاسم أو الأسلوب...",
    voicesNoMatches: "لا توجد أصوات مطابقة لخيارات البحث.",
    selectVoice: "اختيار",
    selectedVoice: "مختار",
    historyTitle: "السجل المحفوظ",
    historySubtitle: "يتم حفظ آخر 20 مقطعاً مع نصوصها وإعداداتها محلياً في متصفحك.",
    historySearchPlaceholder: "ابحث في النصوص المحفوظة...",
    historyNoMatches: "لا توجد نتائج مطابقة في السجل.",
    historyEmpty: "لا توجد مقاطع محفوظة بعد. سيظهر كل مقطع تولده هنا تلقائياً.",
    clearHistory: "مسح السجل",
    replay: "استماع",
    loadToEditor: "استعادة النص",
    deleteItem: "حذف",
    footerNote: "استوديو الصوت العالمي · جميع اللغات · وقفات صمت دقيقة · هندسة ودمج صوتي مدمج",
  },
  en: {
    brand: "Global Voice Studio",
    navStudio: "Studio",
    navVideoTranslate: "Live Video Translation",
    navExamples: "Samples",
    navVoices: "Voices",
    navHistory: "History",
    navCta: "Generate Voice",
    themeToLight: "Light Mode",
    themeToDark: "Dark Mode",
    heroTitle: "Universal Multi-Language Voice-Over Studio",
    heroSubtitle:
      "Convert up to 25,000 characters into expressive speech in any language with timed dramatic pauses, emotional controls, and integrated background music.",
    modeSingle: "Single Voice",
    modeDialogue: "Dual Dialogue",
    languageLabel: "Voice Language",
    translateToggleLabel: "Enable Instant Translation",
    translatePlaceholder:
      "Write in any language to translate instantly into the selected target language while keeping pause markers...",
    translateBtn: "Translate",
    translating: "Translating...",
    transliterationLabel: "Phonetic Guide",
    detectedLabel: "Detected Language",
    textLabel: "Script Input",
    speaker1Label: "Speaker 1",
    speaker2Label: "Speaker 2",
    pausesLabel: "Insert timed pause at cursor (optional):",
    cuesToggleBtn: "Vocal Cues",
    cuesLabel: "Insert expressive vocal cue at cursor:",
    findReplaceBtn: "Find & Replace",
    findPlaceholder: "Find word or pronunciation...",
    replacePlaceholder: "Replace with...",
    replaceAllBtn: "Replace All",
    polishToggleBtn: "Smart Polish",
    polishGoalPauses: "Add Dramatic Pauses",
    polishGoalDoc: "Documentary Polish",
    polishGoalDiacritics: "Pronunciation Marks",
    polishRunBtn: "Apply Polish",
    polishingBtn: "Polishing...",
    undoBtn: "Undo",
    pronunciationBtn: "Pronunciation",
    pronunciationTitle: "Custom Pronunciation Glossary",
    pronunciationSubtitle:
      "Map brand names, acronyms, or foreign words to phonetic spellings for speech synthesis while keeping your script & SRT captions clean.",
    pronunciationTermLabel: "Written Term / Acronym",
    pronunciationSpokenLabel: "Spoken Replacement",
    pronunciationTermPlaceholder: "e.g., AI Studio or UNESCO",
    pronunciationSpokenPlaceholder: "e.g., A.I. Studio or You-nes-co",
    pronunciationAddBtn: "Add Rule",
    pronunciationEmpty: "No custom pronunciation rules yet. Add terms or acronyms above.",
    pronunciationRulesActive: "pronunciation rules",
    speaker1NamePlaceholder: "Speaker 1 Name",
    speaker2NamePlaceholder: "Speaker 2 Name",
    swapSpeakersBtn: "Swap Speakers",
    importFileBtn: "Import File",
    importTruncatedNotice: "File imported and trimmed to the 25,000 character limit.",
    transcribeBtn: "Transcribe MP4 / Audio",
    transcribeModalTitle: "Extract Text from Video & Audio (MP4 & More)",
    transcribeModalSubtitle:
      "Upload an MP4, MOV, WebM video or MP3, WAV, M4A, OGG audio file to extract accurate speech text ready for voice-over or translation.",
    transcribeDropPrompt: "Click to choose an MP4 video or audio file",
    transcribeFormatsHint: "Supports MP4 · MOV · WebM · MP3 · WAV · M4A · OGG · AAC · FLAC",
    transcribeChangeFile: "Change File",
    transcribeModeLabel: "Extraction Format",
    transcribeModeClean: "Clean Script",
    transcribeModeTimestamps: "With Timestamps",
    transcribeModeSpeakers: "Speaker Labels",
    transcribeLangLabel: "Spoken Language",
    transcribeLangAuto: "Auto-detect any language",
    transcribeStartBtn: "Extract Text",
    transcribeExtractingAudio: "Extracting audio track from media...",
    transcribeProcessingChunk: "Transcribing segment",
    transcribeResultLabel: "Extracted Transcript (editable)",
    transcribeUseInEditorBtn: "Use in Studio",
    transcribeUseDialogueBtn: "Load as Dialogue",
    transcribeSendTranslateBtn: "Send to Translator",
    transcribeDownloadTxt: "Download TXT",
    transcribeDownloadSrt: "Export SRT",
    transcribeNoAudioErr: "No playable audio track was found inside this file.",
    transcribeLargeUnsupportedErr:
      "Could not decode this large media file in the browser. Try standard MP4, MP3, or WAV.",
    transcribeEnhanceAudioLabel: "Speech Clarity Enhancement & Smart Splitting",
    transcribeEnhanceAudioHint:
      "Filters low rumble, levels quiet voices, and splits chunks cleanly at natural pauses",
    transcribeTermsLabel: "Names & Specialized Terms Hint (optional)",
    transcribeTermsPlaceholder:
      "e.g., speaker names, brands, technical or domain vocabulary...",
    transcribeDownloadAudioBtn: "Extract Audio (WAV)",
    transcribeDownloadingAudioBtn: "Extracting Audio...",
    transcribeAudioReadyNotice: "Clean audio track extracted and downloaded as WAV.",
    transcribeStageDecoding: "Decoding media audio track...",
    transcribeStageEnhancing: "Applying speech clarity & noise filtering...",
    transcribeStageChunking: "Finding natural pause boundaries...",
    transcribeEmptySpeechErr: "No clear spoken speech was detected in this file.",
    transcribeCancelledNotice: "Extraction stopped. Partial transcript was preserved.",
    videoLiveTitle: "Live Video Playback Audio Translation",
    videoLiveSubtitle:
      "Upload a local video (MP4 / WebM / MOV) or paste a CORS-enabled URL, choose any world language or enter a custom one, and track translations synced in real time with playback.",
    videoLiveSourceLocalBtn: "Upload Video (MP4 / WebM)",
    videoLiveSourceUrlBtn: "External Video URL",
    videoLiveDropPrompt: "Click to select a local video file (MP4 / WebM / MOV)",
    videoLiveDropActivePrompt: "Drop your video file here...",
    videoLiveChangeVideoBtn: "Change Video",
    videoLiveUrlPlaceholder: "Paste a direct video link (https://example.com/video.mp4) or YouTube link...",
    videoLiveLoadUrlBtn: "Load URL",
    videoLiveLoadingUrlBtn: "Checking...",
    videoLiveTargetLangLabel: "Target Translation Language",
    videoLiveOtherLangOption: "Other language (type custom)...",
    videoLiveCustomLangPlaceholder: "Type any target language (e.g., Amazigh, Tamil, Norwegian...)",
    videoLiveDetectedSource: "Detected Speaker Language",
    videoLiveAutoDetectNote: "Auto-detect speaker language",
    videoLiveModeLabel: "Translation Mode",
    videoLiveModeLive: "Live During Playback",
    videoLiveModeLiveHint: "Captures player audio directly and translates short speech batches live.",
    videoLiveModeAccurate: "High Accuracy",
    videoLiveModeAccurateHint: "Analyzes audio with exact start/end timestamps or as live fallback.",
    videoLiveAnalyzeBtn: "Run High Accuracy",
    videoLiveAnalyzingBtn: "Analyzing Audio...",
    videoLiveRestartLiveBtn: "Refresh Live Buffer",
    videoLiveToggleBarShow: "Show Caption Bar",
    videoLiveToggleBarHide: "Hide Caption Bar",
    videoLiveShowOriginalLabel: "Show Original",
    videoLiveAutoFollow: "Auto-scroll",
    videoLiveClearBtn: "Clear Log",
    videoLiveCopyBtn: "Copy Translation",
    videoLiveSendToStudioBtn: "Dub in Studio",
    videoLiveStatusIdle: "Ready — Press play to start live translation",
    videoLiveStatusListening: "Listening & translating live with playback",
    videoLiveStatusPaused: "Paused — Tracking synchronized",
    videoLiveStatusAnalyzing: "Running high-accuracy timestamp analysis...",
    videoLiveStatusTranslating: "Updating sentences into selected language...",
    videoLiveStatusReady: "Synchronized and ready",
    videoLiveStatusFallback: "Live capture unavailable — switched to High Accuracy",
    videoLiveStatusError: "Translation interrupted",
    videoLiveCaptionWaiting: "Play the video to see the synced live translation strip here...",
    videoLiveCaptionSilent: "Listening for speech in the current scene...",
    videoLiveTranscriptTitle: "Synced Sentence Transcript",
    videoLiveTranscriptHint: "Click any sentence to jump straight to that moment in the video",
    videoLiveTranscriptEmpty: "As speech is translated or analyzed, timed sentences appear here and auto-highlight during playback.",
    videoLiveCorsAlertTitle: "Cannot read audio from this video link (CORS)",
    videoLiveCorsYouTubeBody:
      "External streaming sites like YouTube and Vimeo prevent browsers from capturing audio streams. Please upload a local video file (MP4 / WebM / MOV) for live and high-accuracy translation.",
    videoLiveCorsBlockedBody:
      "The external host blocks browser audio access via CORS policy. Please upload a local video file to enable live synced translation.",
    videoLiveUploadLocalCta: "Upload Local Video",
    videoLiveFallbackNotice: "Live player audio capture was unavailable; automatically switched to High Accuracy mode.",
    videoLiveNoSpeechErr: "No clear human speech was detected in this video.",
    videoLiveSmartBarTitle: "Live Caption Bar · Smart Tracking",
    videoLiveWordFollowLabel: "Word Follow",
    videoLiveNextCueLabel: "Up next:",
    videoLivePrevBtn: "Previous sentence",
    videoLiveReplayBtn: "Replay sentence",
    videoLiveNextBtn: "Next sentence",
    videoLiveJumpActiveBtn: "Jump to active",
    videoLiveSearchPlaceholder: "Search translated sentences...",
    videoLiveNoSearchMatch: "No sentences match your search.",
    videoLiveSyncLabel: "Sync",
    videoLiveTextSizeSmall: "Small",
    videoLiveTextSizeMedium: "Medium",
    videoLiveTextSizeLarge: "Large",
    videoLiveTimelineLabel: "Speech Timeline",
    videoLiveRepairTimelineBtn: "Repair Gaps & Review",
    videoLiveRepairingBtn: "Repairing...",
    videoLiveRepairTimelineHint: "Process empty speech gaps and segments flagged for review on the timeline",
    videoLiveRepairDoneNotice: "Empty gaps and flagged segments have been repaired and updated.",
    videoLiveRepairCleanNotice: "Timeline checked: no speech gaps or segments need repair.",
    videoLiveNeedsReviewLabel: "Needs review",
    videoLiveFilterAllBtn: "All",
    videoLiveFilterReviewBtn: "Needs Review",
    videoLiveRepairSegmentBtn: "Repair this cue",
    videoLiveGapTooltipPrefix: "Empty gap",
    videoLiveRepairStageExtracting: "Decoding audio to inspect timeline gaps...",
    videoLiveRepairStageWindow: "Processing audio window",
    videoLiveRepairStageRetranslate: "Refining flagged sentence translations...",
    videoLiveDisplayOnVideo: "On Video",
    videoLiveDisplayBelow: "Below Video",
    videoLiveDisplayBoth: "Both",
    videoLivePosBottom: "Bottom",
    videoLivePosTop: "Top",
    videoLiveFullscreenBtn: "Fullscreen + Captions",
    videoLiveExitFullscreenBtn: "Exit Fullscreen",
    videoLiveDownloadVideoBtn: "Download Video + Captions",
    videoLiveExportingBtn: "Rendering Video...",
    videoLiveCancelExportBtn: "Cancel Export",
    videoLiveExportProgressHint: "Burning translated captions onto video frames with original audio",
    videoLiveExportReadyNotice: "Subtitled video downloaded successfully.",
    videoLiveExportNeedsSegments: "Play the video or run High Accuracy analysis first before exporting.",
    videoLiveExportUnsupportedErr: "Direct video export is not supported in this browser or failed to read the stream.",
    videoLiveCaptionStyleBox: "Dark Box",
    videoLiveCaptionStyleCinema: "Cinema",
    videoLiveCaptionStyleOutline: "Text Shadow",
    videoLiveSpeedLabel: "Speed",
    videoLiveLoopSentenceBtn: "Loop Cue",
    videoLiveEditSegmentBtn: "Edit caption",
    videoLiveSaveSegmentBtn: "Save",
    videoLiveCancelEditBtn: "Cancel",
    videoLiveDeleteSegmentBtn: "Delete cue",
    videoLiveSegmentsCountLabel: "translated cues",
    videoLiveOriginalQualityBadge: "Original Quality Preserved",
    videoLiveTimingStartLabel: "Start",
    videoLiveTimingEndLabel: "End",
    videoLiveDownloadTxtBtn: "Download TXT",
    videoLiveDownloadSrtBtn: "Download SRT Subtitles",
    videoLiveClearSearchBtn: "Clear search",
    videoLiveRetranslateBtn: "Retranslate All",
    videoLiveImportSrtBtn: "Import Subtitles",
    videoLiveImportSrtErr: "Could not read the subtitle file or no valid timed cues were found (SRT / VTT / ASS).",
    videoLiveImportedBadge: "Imported subtitle file · added verbatim without modification",
    videoLiveImportedResumeAiBtn: "Resume AI Translation",
    videoLiveImportedStatus: "Imported subtitles loaded — preserved verbatim on video",
    videoLiveAlignNowBtn: "Align to playhead",
    videoLiveShortcutsHint: "Shortcuts: Space Play/Pause · ←/→ ±5s · [ / ] Prev/Next cue · R Loop · F Fullscreen",
    videoLiveAppearanceSettingsBtn: "Appearance & Sync",
    videoLiveMutedWarning: "Video audio is muted — unmute for live capture or switch to High Accuracy.",
    videoLiveUnmuteBtn: "Unmute Video",
    videoLiveAddCueBtn: "Add Cue",
    videoLiveAddCuePlaceholder: "Type caption text for current timestamp...",
    videoLiveOrDropSubtitles: "You can also drop a subtitle file (.srt / .vtt / .ass) directly",
    videoLiveDisplayModeLabel: "Display",
    videoLiveCaptionPositionLabel: "Position",
    videoLiveCaptionStyleLabel: "Style",
    videoLiveCaptionSizeLabel: "Size",
    clearPausesBtn: "Clear Pauses",
    clearBtn: "Clear",
    copyBtn: "Copy",
    copied: "Copied",
    wordsUnit: "words",
    estDurationLabel: "Est. Duration",
    pausesSummaryLabel: "Pauses",
    secondsUnit: "s",
    shortcutHint: "Ctrl + Enter to generate",
    charsLimitNotice: "Long script will automatically process across",
    chunksUnit: "seamless segments",
    tabVoice: "Voices",
    tabEmotion: "Emotion & Pace",
    tabMusic: "Mastering & Music",
    voiceSectionTitle: "Voices, Emotion & Speech Pace",
    genderAll: "All",
    genderMale: "Male Voices",
    genderFemale: "Female Voices",
    voiceLabel: "Voice Selection",
    voice2Label: "Second Speaker Voice",
    customVoicesGroup: "Custom Voices",
    builtInVoicesGroup: "Built-in Voices",
    addCustomVoiceBtn: "Custom Voice",
    editCustomVoiceBtn: "Edit",
    deleteCustomVoiceBtn: "Delete",
    customVoiceModalTitleCreate: "Design Custom Voice",
    customVoiceModalTitleEdit: "Edit Custom Voice",
    customVoiceModalSubtitle:
      "Configure vocal traits and persona notes so the synthesis engine crafts your custom voice across all languages.",
    customVoiceNameLabel: "Voice Name",
    customVoiceNamePlaceholder: "e.g., Calm Historical Narrator",
    customVoiceGenderLabel: "Gender",
    customVoiceBaseLabel: "Base Vocal Core",
    customVoiceAgeLabel: "Age Profile",
    customVoicePitchLabel: "Pitch Register",
    customVoiceTextureLabel: "Vocal Texture",
    customVoiceDescLabel: "Persona & Delivery Description (optional)",
    customVoiceDescPlaceholder:
      "Describe the vocal personality freely (e.g., Wise, resonant documentary narrator with warm breathing and unhurried pauses)",
    customVoiceBestForLabel: "Best Used For (optional)",
    customVoiceBestForPlaceholder: "e.g., Documentaries · Stories · Podcasts",
    customVoiceTestBtn: "Test Preview",
    customVoiceSaveBtn: "Save Voice",
    customVoiceUpdateBtn: "Save Changes",
    customVoiceCancelBtn: "Cancel",
    customVoiceNameRequired: "Please enter a name for the custom voice.",
    previewBtn: "Preview Voice",
    previewing: "Previewing...",
    emotionLabel: "Emotional Tone",
    paceLabel: "Speech Pace",
    customStylePlaceholder: "Optional delivery note (e.g., Soft reflective whisper)",
    musicSectionTitle: "Background Music & Mixing",
    musicPresetLabel: "Choose built-in score or upload audio",
    musicUploadBtn: "Choose Audio File (MP3 / WAV / OGG)",
    musicUploadedLabel: "Uploaded file:",
    musicVolumeLabel: "Music Volume",
    musicIntroLabel: "Music Intro Lead-In",
    musicIntroNone: "Immediate (0s)",
    musicIntroShort: "1.5s Intro",
    musicIntroMedium: "3s Intro",
    autoDuckingLabel: "Auto-duck music during speech",
    autoDuckingHint: "Smoothly lowers music under spoken phrases and swells in pauses",
    voiceMasteringLabel: "Broadcast Voice Mastering",
    voiceMasteringHint: "Adds crisp vocal presence, warmth, and balanced loudness",
    acousticSpaceLabel: "Room Acoustics",
    musicPreviewBtn: "Audition Music",
    musicStopBtn: "Stop",
    musicMixingLabel: "Processing studio mastering & audio mix...",
    summaryMusicNone: "No music",
    summaryMastered: "Mastered",
    generateBtn: "Generate Voice-Over",
    generatingBtn: "Synthesizing...",
    cancelBtn: "Cancel",
    progressLabel: "Processing segment",
    ofWord: "of",
    mergingLabel: "Assembling audio segments and timed pauses...",
    outputTitle: "Final Audio Output",
    previewAudioTitle: "Speaker Voice Preview",
    outputEmpty:
      "Enter your script, add optional dramatic pauses or background music, and click Generate Voice-Over to listen and download WAV.",
    downloadWav: "Download WAV",
    downloadSrt: "Export SRT",
    monitorFinalMix: "Final Mix",
    monitorRawVoice: "Raw Voice",
    loopToggle: "Loop playback",
    play: "Play",
    pause: "Pause",
    skipBack5: "Rewind 5s",
    skipForward5: "Forward 5s",
    examplesTitle: "Global Sample Scripts",
    examplesSubtitle: "Click any sample to load its language, emotional tone, and pause timing into the studio.",
    useExample: "Load into Studio",
    voicesShowcaseTitle: "Voice Catalog (Male & Female)",
    voicesShowcaseSubtitle: "Preview any speaker live in your currently chosen language and emotion, or design your own custom voice.",
    voicesSearchPlaceholder: "Search voices by name or style...",
    voicesNoMatches: "No voices match your current search.",
    selectVoice: "Select",
    selectedVoice: "Selected",
    historyTitle: "Saved Browser History",
    historySubtitle: "Your latest 20 generated clips and scripts are saved locally in your browser.",
    historySearchPlaceholder: "Search saved scripts...",
    historyNoMatches: "No saved clips match your search.",
    historyEmpty: "No saved clips yet. Every clip you generate appears here automatically.",
    clearHistory: "Clear History",
    replay: "Play",
    loadToEditor: "Load Script",
    deleteItem: "Delete",
    footerNote: "Global Voice Studio · Multi-Language · Exact Pauses · Studio Mastering & Mixing",
  },
} as const;
