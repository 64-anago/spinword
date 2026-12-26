import type { Word } from "./types";
import { migrateLearning } from "./learning";

export type ReviewRef = { wordId: string; senseId: string };
export type ReviewDay = { date: string; items: ReviewRef[] };
export type ReviewPlan = {
  today: ReviewRef[];
  completedToday: number;
  deferred: number;
  days: ReviewDay[];
};

// Use local calendar dates so midnight and daylight-saving changes follow the device.
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}

function followingDay(day: string): string {
  const date = dayDate(day);
  date.setDate(date.getDate() + 1);
  return localDay(date);
}

export function buildReviewPlan(words: Word[], limit: number, now = new Date(), archivedWords: Word[] = []): ReviewPlan {
  const cap = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 50;
  const today = localDay(now);
  const reviewed = new Set<string>();
  const candidates: Array<ReviewRef & { due: string; priority: string }> = [];
  for (const word of [...words, ...archivedWords]) for (const sense of word.senses) {
    const learning = migrateLearning(sense.learning, sense.id, word.createdAt);
    if (learning.events?.some(event => event.mode === "card" && localDay(new Date(event.answeredAt)) === today)) {
      reviewed.add(sense.id);
    }
  }
  for (const word of words) for (const sense of word.senses) {
    const learning = migrateLearning(sense.learning, sense.id, word.createdAt);
    if (!sense.meaning.trim()) continue;
    const next = learning.nextReviewAt && Number.isFinite(Date.parse(learning.nextReviewAt))
      ? localDay(new Date(learning.nextReviewAt)) : undefined;
    const due = next ?? today;
    candidates.push({ wordId: word.id, senseId: sense.id, due,
      priority: next ?? "9999-12-31" });
  }
  // A sense answered today receives no second card today, even if its date is stale.
  const eligible = candidates.filter(item => !reviewed.has(item.senseId) || item.due > today)
    .sort((a, b) => a.due.localeCompare(b.due) || a.priority.localeCompare(b.priority)
      || a.wordId.localeCompare(b.wordId) || a.senseId.localeCompare(b.senseId));
  const days: ReviewDay[] = [];
  let cursor = today;
  let used = reviewed.size;
  let deferred = 0;
  for (const item of eligible) {
    const earliest = item.due < today ? today : item.due;
    if (earliest > cursor) { cursor = earliest; used = 0; }
    while (used >= cap) { cursor = followingDay(cursor); used = 0; }
    let day = days[days.length - 1];
    if (!day || day.date !== cursor) { day = { date: cursor, items: [] }; days.push(day); }
    day.items.push({ wordId: item.wordId, senseId: item.senseId });
    used++;
    if (item.due <= today && cursor > today) deferred++;
  }
  return { today: days.find(day => day.date === today)?.items ?? [], completedToday: reviewed.size, deferred, days };
}
