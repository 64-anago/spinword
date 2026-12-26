import type { Word } from "./types";
import { migrateLearning } from "./learning";
import { localDay, type ReviewPlan } from "./review-plan";

export function calendarMonth(day: string, offset = 0): string[] {
  const [year, month] = day.split("-").map(Number);
  const first = new Date(year, month - 1 + offset, 1, 12);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return Array.from({ length: days }, (_, i) => localDay(new Date(first.getFullYear(), first.getMonth(), i + 1, 12)));
}

export function calendarEntries(words: Word[], plan: ReviewPlan, archived: Word[] = []) {
  const entries = new Map<string, {
    planned: Array<{ wordId: string; senseId: string }>;
    answers: Array<{ id: string; wordId: string; senseId: string; correct: boolean; mode: string; answeredAt: string }>;
  }>();
  function entry(day: string) {
    if (!entries.has(day)) entries.set(day, { planned: [], answers: [] });
    return entries.get(day)!;
  }
  const seen = new Set<string>();
  for (const word of [...words, ...archived]) for (const sense of word.senses) {
    for (const event of migrateLearning(sense.learning, sense.id, word.createdAt).events ?? []) {
      const key = sense.id + ":" + event.id;
      if (event.mode === "legacy" || seen.has(key)) continue;
      seen.add(key);
      entry(localDay(new Date(event.answeredAt))).answers.push({ ...event, wordId: word.id });
    }
  }
  for (const day of plan.days) entry(day.date).planned.push(...day.items);
  return entries;
}
