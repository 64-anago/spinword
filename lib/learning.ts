import type { AnswerEvent, AnswerMode, LearningState, Word } from "./types";

export const SCHEMA_VERSION = 6;
const modes = new Set<AnswerMode>(["card", "multiple-choice", "synonym", "spelling", "listening", "cloze", "legacy"]);
const validDate = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const validCount = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
const compare = (a: AnswerEvent, b: AnswerEvent) => a.answeredAt.localeCompare(b.answeredAt) || a.id.localeCompare(b.id);
const intervals = [1, 3, 7, 14, 30];

export function nextReviewDate(answeredAt: string, correct: boolean, previousStreak: number): string {
  const days = correct ? intervals[Math.min(Math.max(0, previousStreak), intervals.length - 1)] : 1;
  return new Date(Date.parse(answeredAt) + days * 86400000).toISOString();
}

export function mergeAnswerEvents(...groups: AnswerEvent[][]): AnswerEvent[] {
  const byId = new Map<string, AnswerEvent>();
  for (const event of groups.flat()) {
    const previous = byId.get(event.id);
    if (!previous || JSON.stringify(event) > JSON.stringify(previous)) byId.set(event.id, event);
  }
  return [...byId.values()].sort(compare);
}

export function projectLearning(events: AnswerEvent[], resetAt?: string): LearningState {
  const cutoff = validDate(resetAt) ? resetAt : undefined;
  const ordered = mergeAnswerEvents(events).filter(event => !cutoff || Date.parse(event.answeredAt) > Date.parse(cutoff));
  let correctCount = 0, incorrectCount = 0, consecutiveCorrect = 0;
  let nextReviewAt: string | undefined;
  for (const event of ordered) {
    nextReviewAt = event.legacyNextReviewAt ?? nextReviewDate(event.answeredAt, event.correct, consecutiveCorrect);
    if (event.correct) { correctCount++; consecutiveCorrect++; }
    else { incorrectCount++; consecutiveCorrect = 0; }
  }
  return { ...(cutoff ? { resetAt: cutoff } : {}), events: ordered, correctCount, incorrectCount, consecutiveCorrect,
    lastStudiedAt: ordered.at(-1)?.answeredAt, nextReviewAt };
}

// Stable IDs make repeated migration of old snapshots and backups idempotent.
export function migrateLearning(value: Partial<LearningState> | undefined, senseId: string, fallbackAt: string): LearningState {
  const old = value ?? {};
  if (Array.isArray(old.events)) {
    const events = old.events.filter(event => event && typeof event.id === "string" && event.id &&
      event.senseId === senseId && modes.has(event.mode) && typeof event.correct === "boolean" &&
      validDate(event.answeredAt) && typeof event.deviceId === "string");
    return projectLearning(events, old.resetAt);
  }
  const at = validDate(old.lastStudiedAt) ? old.lastStudiedAt : validDate(fallbackAt) ? fallbackAt : "1970-01-01T00:00:00.000Z";
  const events: AnswerEvent[] = [];
  const legacyId = (mode: string, time: string, correct: boolean, index: number) =>
    `legacy:${senseId}:${mode}:${time}:${correct}:${index}`;
  for (const [index, item] of (old.studyHistory ?? []).entries()) {
    if (!item || !validDate(item.answeredAt) || !modes.has(item.mode) || typeof item.correct !== "boolean") continue;
    events.push({ ...item, id: item.id || legacyId(item.mode, item.answeredAt, item.correct, index),
      senseId, deviceId: "legacy" });
  }
  for (const [index, item] of (old.quizHistory ?? []).entries()) {
    if (!item || !validDate(item.answeredAt) || !modes.has(item.mode) || typeof item.correct !== "boolean") continue;
    if (events.some(e => item.id ? e.id === item.id : e.mode === item.mode && e.answeredAt === item.answeredAt && e.correct === item.correct)) continue;
    events.push({ ...item, id: item.id || legacyId(item.mode, item.answeredAt, item.correct, index),
      senseId, deviceId: "legacy" });
  }
  const unique = mergeAnswerEvents(events);
  const missingWrong = Math.max(0, validCount(old.incorrectCount) - unique.filter(e => !e.correct).length);
  const missingRight = Math.max(0, validCount(old.correctCount) - unique.filter(e => e.correct).length);
  // Older versions sometimes stored only totals. Preserve these as undated legacy answers
  // using the available last-study or word timestamp.
  const firstAt = unique[0]?.answeredAt ?? at;
  for (const [correct, count] of [[false, missingWrong], [true, missingRight]] as const) {
    for (let i = 0; i < count; i++) unique.push({ id: `legacy:${senseId}:count:${correct}:${i}`,
      senseId, mode: "legacy", correct, answeredAt: firstAt, deviceId: "legacy" });
  }
  const ordered = mergeAnswerEvents(unique);
  if (ordered.length && validDate(old.nextReviewAt)) {
    ordered[ordered.length - 1] = { ...ordered[ordered.length - 1], legacyNextReviewAt: old.nextReviewAt };
  }
  return projectLearning(ordered, old.resetAt);
}

export function migrateWordLearning(word: Word): Word {
  return { ...word, schemaVersion: SCHEMA_VERSION, senses: word.senses.map(sense => ({ ...sense,
    learning: migrateLearning(sense.learning, sense.id, word.updatedAt || word.createdAt) })) };
}

export function addAnswer(learning: LearningState, event: AnswerEvent): LearningState {
  const current = migrateLearning(learning, event.senseId, event.answeredAt);
  return projectLearning(mergeAnswerEvents(current.events ?? [], [event]), current.resetAt);
}

export function latestLearningReset(...values: Array<string | undefined>): string | undefined {
  return values.filter((value): value is string => validDate(value)).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
}

export function resetWordLearning(word: Word, at: string): Word {
  return { ...word, updatedAt: at, senses: word.senses.map(sense => ({
    ...sense, learning: projectLearning(sense.learning.events ?? [], latestLearningReset(sense.learning.resetAt, at)),
  })) };
}
