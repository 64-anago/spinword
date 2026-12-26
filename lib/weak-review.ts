import type { Word } from "./types";
import { migrateLearning } from "./learning";
import type { StudySettings } from "./study-settings";
import { localDay, type ReviewRef } from "./review-plan";

export type WeakCandidate = ReviewRef & {
  spelling: string;
  meaning: string;
  attempts: number;
  accuracy: number;
  incorrectStreak: number;
  reasons: string[];
};

// Legacy aggregate entries lack individual answers and are excluded from accuracy.
export function findWeakCandidates(words: Word[], settings: Pick<StudySettings, "weakWindow" | "weakAccuracy" | "weakStreak">): WeakCandidate[] {
  const windowSize = Math.max(1, Math.floor(settings.weakWindow));
  const streakLimit = Math.max(1, Math.floor(settings.weakStreak));
  const minimum = Math.min(3, windowSize);
  const candidates: WeakCandidate[] = [];
  for (const word of words) for (const sense of word.senses) {
    if (!sense.meaning.trim()) continue;
    const events = (migrateLearning(sense.learning, sense.id, word.createdAt).events ?? [])
      .filter(event => event.mode !== "legacy");
    const recent = events.slice(-windowSize);
    const accuracy = recent.length ? recent.filter(event => event.correct).length / recent.length * 100 : 0;
    let incorrectStreak = 0;
    for (let i = events.length - 1; i >= 0 && !events[i].correct; i--) incorrectStreak++;
    const reasons: string[] = [];
    if (recent.length >= minimum && accuracy < settings.weakAccuracy) {
      reasons.push(`直近 ${recent.length} 回の正答率 ${Math.floor(accuracy * 10) / 10}%（${recent.filter(event => event.correct).length}/${recent.length}）`);
    }
    if (incorrectStreak >= streakLimit) reasons.push(`連続誤答 ${incorrectStreak} 回`);
    if (reasons.length) candidates.push({ wordId: word.id, senseId: sense.id, spelling: word.spelling,
      meaning: sense.meaning, attempts: recent.length, accuracy, incorrectStreak, reasons });
  }
  return candidates.sort((a, b) => b.incorrectStreak - a.incorrectStreak || a.accuracy - b.accuracy
    || b.attempts - a.attempts || a.wordId.localeCompare(b.wordId) || a.senseId.localeCompare(b.senseId));
}

export function weakReviewToday(candidates: WeakCandidate[], words: Word[], remaining: number, now = new Date()): ReviewRef[] {
  const today = localDay(now);
  const reviewed = new Set<string>();
  for (const word of words) for (const sense of word.senses) {
    if ((migrateLearning(sense.learning, sense.id, word.createdAt).events ?? []).some(event =>
      event.mode === "card" && localDay(new Date(event.answeredAt)) === today)) reviewed.add(sense.id);
  }
  return candidates.filter(candidate => !reviewed.has(candidate.senseId)).slice(0, Math.max(0, Math.floor(remaining)))
    .map(({ wordId, senseId }) => ({ wordId, senseId }));
}
