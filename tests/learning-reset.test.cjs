const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { projectLearning, resetWordLearning, addAnswer, migrateLearning } = load("lib/learning.ts");
const { mergeWords } = load("lib/sync.ts");
const { learningResetTimes, scrubLearningOperation } = load("lib/learning-reset.ts");

const oldAt = "2026-01-01T00:00:00.000Z", resetAt = "2026-01-02T00:00:00.000Z", newAt = "2026-01-03T00:00:00.000Z";
const event = (id, answeredAt) => ({ id, senseId: "s", mode: "card", correct: true, answeredAt, deviceId: "d" });
const word = () => ({ id: "w", spelling: "test", normalizedSpelling: "test", tags: [], notes: [], relatedWords: [],
  createdAt: oldAt, updatedAt: oldAt, senses: [{ id: "s", meaning: "試験", partOfSpeech: "noun", favorite: true,
    learning: projectLearning([event("old", oldAt)]) }] });

test("履歴削除後に古い端末を同期しても復活せず、新しい回答は保持する", () => {
  const before = word(), cleared = resetWordLearning(before, resetAt);
  assert.equal(cleared.senses[0].favorite, true);
  assert.equal(cleared.senses[0].meaning, "試験");
  assert.equal(cleared.senses[0].learning.correctCount, 0);
  for (const merged of [mergeWords(before, cleared), mergeWords(cleared, before)]) {
    assert.equal(merged.senses[0].learning.events.length, 0);
    assert.equal(merged.senses[0].learning.resetAt, resetAt);
  }
  const next = addAnswer(cleared.senses[0].learning, event("new", newAt));
  assert.deepEqual(next.events.map(e => e.id), ["new"]);
  assert.equal(migrateLearning(next, "s", oldAt).resetAt, resetAt);
});

test("同期履歴とゴミ箱のスナップショットから対象回答を取り除く", () => {
  const before = word(), cleared = resetWordLearning(before, resetAt);
  const op = { id: "op", wordId: "w", word: before, tombstones: [
    { entity: "sense", entityId: "s", wordId: "w", deletedAt: oldAt, snapshot: before }
  ], createdAt: oldAt };
  const clean = scrubLearningOperation(op, learningResetTimes([cleared]));
  assert.equal(clean.word.senses[0].learning.events.length, 0);
  assert.equal(clean.tombstones[0].snapshot.senses[0].learning.events.length, 0);
});
