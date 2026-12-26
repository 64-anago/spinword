const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { addAnswer, migrateLearning, mergeAnswerEvents, nextReviewDate } = load("lib/learning.ts");
const { readBackup, exportBackup, planImport } = load("lib/backup.ts");
const { mergeWords } = load("lib/sync.ts");
const { normalizeStudySettings } = load("lib/study-settings.ts");
const at = "2026-01-01T00:00:00.000Z";
const event = (id, correct = true, mode = "card") => ({ id, senseId: "s", correct, mode, answeredAt: at, deviceId: "device" });
const word = learning => ({ id: "w", spelling: "run", normalizedSpelling: "run", tags: [], notes: [], relatedWords: [],
  createdAt: at, updatedAt: at, senses: [{ id: "s", partOfSpeech: "verb", meaning: "走る", learning }] });

test("復習間隔は正答の連続数で延長し誤答で戻る", () => {
  assert.equal(nextReviewDate(at, true, 1), "2026-01-04T00:00:00.000Z");
  assert.equal(nextReviewDate(at, true, 99), "2026-01-31T00:00:00.000Z");
  assert.equal(nextReviewDate(at, false, 4), "2026-01-02T00:00:00.000Z");
});
test("同じ回答の再送と端末間のマージは冪等", () => {
  const a = addAnswer({}, event("a"));
  const repeated = addAnswer(a, event("a"));
  assert.equal(repeated.correctCount, 1);
  const b = addAnswer({}, { ...event("b", false, "multiple-choice"), deviceId: "other", answeredAt: "2026-01-02T00:00:00.000Z" });
  const merged = mergeWords(word(a), word(b)).senses[0].learning;
  assert.equal(merged.correctCount, 1);
  assert.equal(merged.incorrectCount, 1);
  assert.equal(merged.consecutiveCorrect, 0);
  assert.deepEqual(mergeWords(word(merged), word(a)).senses[0].learning, merged);
  assert.deepEqual(mergeAnswerEvents(a.events, b.events), mergeAnswerEvents(b.events, a.events));
});
test("旧履歴とクイズ履歴の重複を除き、集計のみの履歴も移行する", () => {
  const answer = { id: "q", correct: true, answeredAt: at, mode: "synonym" };
  const old = { correctCount: 2, incorrectCount: 1, consecutiveCorrect: 1, lastStudiedAt: at,
    nextReviewAt: "2026-01-04T00:00:00.000Z", studyHistory: [answer], quizHistory: [answer] };
  const migrated = migrateLearning(old, "s", at);
  assert.equal(migrated.events.length, 3);
  assert.equal(migrated.correctCount, 2);
  assert.equal(migrated.incorrectCount, 1);
  assert.equal(migrated.nextReviewAt, old.nextReviewAt);
  assert.deepEqual(migrateLearning(old, "s", at), migrated);
  assert.deepEqual(migrateLearning(migrated, "s", at), migrated);
});
test("旧JSONとCSVを移行し、新形式を往復しても回答が増えない", () => {
  const old = word({ correctCount: 1, incorrectCount: 0, consecutiveCorrect: 1,
    studyHistory: [{ id: "a", correct: true, answeredAt: at, mode: "card" }] });
  const imported = readBackup(JSON.stringify({ format: "spin-word", version: 1, words: [old] }), "json");
  assert.equal(imported.fatal, false);
  assert.equal(imported.words[0].senses[0].learning.events.length, 1);
  for (const format of ["json", "csv"]) {
    const output = exportBackup(imported.words, format);
    const again = readBackup(output, format);
    assert.equal(again.fatal, false);
    assert.deepEqual(again.words[0].senses[0].learning, imported.words[0].senses[0].learning);
    const plan = planImport(imported.words, again.words, () => "unused");
    assert.equal(plan.words[0].senses[0].learning.events.length, 1);
  }
  assert.equal(readBackup('{"format":"spin-word","schemaVersion":999,"words":[]}', "json").fatal, true);
});
test("不正なイベントを省き、設定値を範囲内に収める", () => {
  const result = migrateLearning({ events: [event("a"), { ...event("bad"), senseId: "other" }] }, "s", at);
  assert.equal(result.events.length, 1);
  assert.deepEqual(normalizeStudySettings({ dailyReviewLimit: -1, audioRate: 9, weakAccuracy: 200 }),
    { trashRetentionDays: 30, dailyReviewLimit: 1, audioRate: 2, weakWindow: 5, weakAccuracy: 100, weakStreak: 2 });
});
