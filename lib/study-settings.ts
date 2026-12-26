export type StudySettings = {
  trashRetentionDays: number;
  dailyReviewLimit: number;
  audioRate: number;
  weakWindow: number;
  weakAccuracy: number;
  weakStreak: number;
};

export const defaultStudySettings: StudySettings = {
  trashRetentionDays: 30, dailyReviewLimit: 50, audioRate: 1, weakWindow: 5, weakAccuracy: 60, weakStreak: 2,
};

export function normalizeStudySettings(value: Partial<StudySettings> | null): StudySettings {
  const clamp = (n: unknown, fallback: number, min: number, max: number, integer = true) => {
    if (typeof n !== "number" || !Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, integer ? Math.round(n) : n));
  };
  return {
    trashRetentionDays: clamp(value?.trashRetentionDays, 30, 1, 365),
    dailyReviewLimit: clamp(value?.dailyReviewLimit, 50, 1, 500),
    audioRate: clamp(value?.audioRate, 1, 0.5, 2, false),
    weakWindow: clamp(value?.weakWindow, 5, 1, 50),
    weakAccuracy: clamp(value?.weakAccuracy, 60, 0, 100),
    weakStreak: clamp(value?.weakStreak, 2, 1, 50),
  };
}

const settingsKey = "spin-word:study-settings:v1";
const deviceKey = "spin-word:device-id";
let fallbackDeviceId: string | undefined;

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(deviceKey);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(deviceKey, id);
    return id;
  } catch {
    return fallbackDeviceId ??= crypto.randomUUID();
  }
}

export function readStudySettings(): StudySettings {
  try { return normalizeStudySettings(JSON.parse(localStorage.getItem(settingsKey) ?? "null")); }
  catch { return { ...defaultStudySettings }; }
}

export function saveStudySettings(settings: StudySettings): boolean {
  try { localStorage.setItem(settingsKey, JSON.stringify(normalizeStudySettings(settings))); return true; }
  catch { return false; }
}
