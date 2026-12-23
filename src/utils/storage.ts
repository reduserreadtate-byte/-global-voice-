import type {
  AcousticSpaceId,
  CustomVoiceSpec,
  PronunciationRule,
} from "../data/studioPresets";

export interface StudioSettings {
  theme: "dark" | "light";
  uiLang: "ar" | "en";
  language: string;
  mode: "single" | "dialogue";
  voicePersonaId: string;
  speaker2PersonaId: string;
  speaker1Name?: string;
  speaker2Name?: string;
  emotionId: string;
  paceId: string;
  customStyle: string;
  draftText: string;
  speaker2Text: string;
  translationEnabled: boolean;
  musicId: string;
  musicVolume: number;
  musicIntroSec?: number;
  autoDucking: boolean;
  voiceMastering: boolean;
  acousticSpace: AcousticSpaceId;
}

export interface StoredHistoryClip {
  id: string;
  timestamp: number;
  createdAt: string;
  language: string;
  mode: "single" | "dialogue";
  voicePersonaId: string;
  voiceLabel?: string;
  speaker2PersonaId?: string;
  emotionId: string;
  paceId: string;
  musicLabel?: string;
  text: string;
  speaker2Text?: string;
  audioBase64: string;
}

const SETTINGS_KEY = "sada-studio-settings-v1";
const CUSTOM_VOICES_KEY = "sada-custom-voices-v1";
const PRONUNCIATION_KEY = "sada-pronunciation-rules-v1";
const THEME_KEY = "sada-theme";
const DB_NAME = "sada-studio-db";
const DB_VERSION = 3;
const STORE_NAME = "clips";
const PREVIEW_STORE = "previews";
const SEGMENT_STORE = "segments";
const MAX_STORED_CLIPS = 20;
const MAX_CACHED_SEGMENTS = 60;

export function loadPronunciationRules(): PronunciationRule[] {
  try {
    const raw = localStorage.getItem(PRONUNCIATION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PronunciationRule =>
        Boolean(
          item &&
            typeof item.id === "string" &&
            typeof item.term === "string" &&
            typeof item.spokenAs === "string"
        )
    );
  } catch {
    return [];
  }
}

export function savePronunciationRules(rules: PronunciationRule[]): void {
  try {
    localStorage.setItem(PRONUNCIATION_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCustomVoices(): CustomVoiceSpec[] {
  try {
    const raw = localStorage.getItem(CUSTOM_VOICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomVoiceSpec =>
        Boolean(item && typeof item.id === "string" && typeof item.name === "string")
    );
  } catch {
    return [];
  }
}

export function saveCustomVoices(voices: CustomVoiceSpec[]): void {
  try {
    localStorage.setItem(CUSTOM_VOICES_KEY, JSON.stringify(voices));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): Partial<StudioSettings> {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const savedTheme = localStorage.getItem(THEME_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<StudioSettings>) : {};
    if (savedTheme === "light" || savedTheme === "dark") {
      parsed.theme = savedTheme;
    }
    return parsed;
  } catch {
    return {};
  }
}

export function saveSettings(settings: StudioSettings): void {
  try {
    localStorage.setItem(THEME_KEY, settings.theme);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function openClipsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(PREVIEW_STORE)) {
        db.createObjectStore(PREVIEW_STORE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(SEGMENT_STORE)) {
        db.createObjectStore(SEGMENT_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

export async function loadCachedPreview(key: string): Promise<string | null> {
  try {
    const db = await openClipsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(PREVIEW_STORE, "readonly");
      const req = tx.objectStore(PREVIEW_STORE).get(key);
      req.onsuccess = () => {
        const res = req.result as { key: string; audioBase64: string } | undefined;
        resolve(res?.audioBase64 ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveCachedPreview(key: string, audioBase64: string): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(PREVIEW_STORE, "readwrite");
      tx.objectStore(PREVIEW_STORE).put({ key, audioBase64 });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore cache write failures
  }
}

export async function loadCachedSpeechSegment(key: string): Promise<string | null> {
  try {
    const db = await openClipsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(SEGMENT_STORE, "readonly");
      const req = tx.objectStore(SEGMENT_STORE).get(key);
      req.onsuccess = () => {
        const res = req.result as
          | { key: string; audioBase64: string; updatedAt?: number }
          | undefined;
        resolve(res?.audioBase64 ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveCachedSpeechSegment(
  key: string,
  audioBase64: string
): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SEGMENT_STORE, "readwrite");
      const store = tx.objectStore(SEGMENT_STORE);
      store.put({ key, audioBase64, updatedAt: Date.now() });

      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const entries =
          (allReq.result as Array<{ key: string; updatedAt?: number }>) ?? [];
        if (entries.length > MAX_CACHED_SEGMENTS) {
          entries.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
          for (const old of entries.slice(MAX_CACHED_SEGMENTS)) {
            if (old.key !== key) {
              store.delete(old.key);
            }
          }
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore cache write failures
  }
}

export async function loadHistoryClips(): Promise<StoredHistoryClip[]> {
  try {
    const db = await openClipsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as StoredHistoryClip[]) ?? [];
        items.sort((a, b) => b.timestamp - a.timestamp);
        resolve(items.slice(0, MAX_STORED_CLIPS));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveHistoryClip(clip: StoredHistoryClip): Promise<void> {
  try {
    const db = await openClipsDb();
    const existing = await loadHistoryClips();
    const toDelete = existing.slice(MAX_STORED_CLIPS - 1);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(clip);
      for (const old of toDelete) {
        if (old.id !== clip.id) {
          store.delete(old.id);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IndexedDB persistence failures cleanly
  }
}

export async function deleteHistoryClip(id: string): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function clearAllHistoryClips(): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
