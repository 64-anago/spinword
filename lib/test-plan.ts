import type { Word } from "./types";
import { migrateLearning } from "./learning";
import { localDay } from "./review-plan";
import type { TestList } from "./test-lists";

export type TestPlan = { examDate: string; studyDays: string[]; startedAt: string };

export function buildTestPlan(list: TestList, words: Word[], now = new Date()) {
  const plan = list.plan;
  if (!plan?.examDate) return { status: "unset" as const, remaining: list.wordIds.length, completed: 0, days: [] as Array<{ date: string; count: number }> };
  const ids = [...new Set(list.wordIds)];
  const byId = new Map(words.map(w => [w.id, w]));
  const completed = ids.filter(id => {
    const word = byId.get(id);
    return word?.senses.some(s => (migrateLearning(s.learning, s.id, word.createdAt).events ?? [])
      .some(e => e.mode !== "legacy" && e.correct && e.answeredAt >= plan.startedAt));
  }).length;
  const remaining = ids.length - completed;
  const today = localDay(now);
  const days = [...new Set(plan.studyDays)].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today && d < plan.examDate).sort();
  const status = plan.examDate < today ? "past" as const : !days.length ? "no-days" as const : "ready" as const;
  const base = days.length ? Math.floor(remaining / days.length) : 0;
  const extra = days.length ? remaining % days.length : 0;
  return { status, remaining, completed, days: status === "ready" ? days.map((date, i) => ({ date, count: base + (i < extra ? 1 : 0) })) : [] };
}
