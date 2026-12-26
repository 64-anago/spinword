import type { Word, AnswerMode } from "./types";
import { migrateLearning } from "./learning";
import { localDay } from "./review-plan";

export type StatisticsMode = Exclude<AnswerMode, "legacy">;
export type DailyStat = { date: string; count: number; correct: number; accuracy: number | null };
export function studyStatistics(words: Word[], archived: Word[], range: number, mode: StatisticsMode | "all", today: string): DailyStat[] {
  const end = new Date(today + "T12:00:00");
  const days: DailyStat[] = Array.from({ length: range }, (_, i) => {
    const d = new Date(end); d.setDate(d.getDate() - range + 1 + i);
    return { date: localDay(d), count: 0, correct: 0, accuracy: null };
  });
  const byDay = new Map(days.map(day => [day.date, day]));
  const events = new Map<string, { date: string; correct: boolean; mode: string }>();
  for (const word of [...words, ...archived]) for (const sense of word.senses) {
    for (const event of migrateLearning(sense.learning, sense.id, word.createdAt).events ?? []) {
      if (event.mode === "legacy") continue;
      const id = event.id.endsWith(":" + sense.id) ? event.id.slice(0, -(sense.id.length + 1)) : event.id;
      const value = { date: localDay(new Date(event.answeredAt)), correct: event.correct, mode: event.mode };
      const previous = events.get(id);
      if (!previous || JSON.stringify(value) > JSON.stringify(previous)) events.set(id, value);
    }
  }
  for (const event of events.values()) {
    if (mode !== "all" && event.mode !== mode) continue;
    const day = byDay.get(event.date);
    if (day) { day.count++; if (event.correct) day.correct++; }
  }
  for (const day of days) day.accuracy = day.count ? day.correct / day.count * 100 : null;
  return days;
}
