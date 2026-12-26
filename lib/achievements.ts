import type { Word } from "./types";
import { migrateLearning } from "./learning";

type LearningAnswer = { id: string; answeredAt: string };

// Shared answer IDs can appear on several senses or in archived snapshots.
export function learningAnswers(words: Word[], archived: Word[] = []): LearningAnswer[] {
  const answers = new Map<string, LearningAnswer>();
  for (const word of [...words, ...archived]) for (const sense of word.senses) {
    for (const event of migrateLearning(sense.learning, sense.id, word.createdAt).events ?? []) {
      if (event.mode === "legacy") continue;
      const id = event.id.endsWith(":" + sense.id) ? event.id.slice(0, -(sense.id.length + 1)) : event.id;
      const previous = answers.get(id);
      if (!previous || Date.parse(event.answeredAt) < Date.parse(previous.answeredAt)) {
        answers.set(id, { id, answeredAt: event.answeredAt });
      }
    }
  }
  return [...answers.values()].sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt) || a.id.localeCompare(b.id));
}

type BadgeRule = { id: string; name: string; condition: string; kind: "answers" | "days"; target: number };
export const badgeRules: BadgeRule[] = [
  { id: "first-answer", name: "最初の一歩", condition: "回答を1回記録する", kind: "answers", target: 1 },
  { id: "answers-10", name: "学習10回", condition: "回答を10回記録する", kind: "answers", target: 10 },
  { id: "answers-50", name: "学習50回", condition: "回答を50回記録する", kind: "answers", target: 50 },
  { id: "days-3", name: "3日連続", condition: "3日連続で学習する", kind: "days", target: 3 },
  { id: "days-7", name: "7日連続", condition: "7日連続で学習する", kind: "days", target: 7 },
];

// Use Japan time for day boundaries on every device.
function studyDay(time: string): number {
  return Math.floor((Date.parse(time) + 9 * 3600000) / 86400000);
}

export function learningBadges(words: Word[], archived: Word[] = []) {
  const answers = learningAnswers(words, archived);
  const earned = new Map<string, string>();
  let previousDay: number | undefined;
  let streak = 0, bestStreak = 0;
  for (const [index, answer] of answers.entries()) {
    const day = studyDay(answer.answeredAt);
    if (day !== previousDay) {
      streak = previousDay !== undefined && day === previousDay + 1 ? streak + 1 : 1;
      previousDay = day;
      bestStreak = Math.max(bestStreak, streak);
    }
    for (const rule of badgeRules) {
      const value = rule.kind === "answers" ? index + 1 : streak;
      if (value >= rule.target && !earned.has(rule.id)) earned.set(rule.id, answer.answeredAt);
    }
  }
  return badgeRules.map(rule => ({ ...rule, earnedAt: earned.get(rule.id),
    progress: Math.min(rule.target, rule.kind === "answers" ? answers.length : bestStreak) }));
}
