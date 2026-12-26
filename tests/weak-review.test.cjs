const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { findWeakCandidates, weakReviewToday } = load("lib/weak-review.ts");
const { addAnswer } = load("lib/learning.ts");
const settings = { weakWindow: 5, weakAccuracy: 60, weakStreak: 2 };
const now = new Date(2026, 11, 20, 12);
function word(id, answers, mode = "multiple-choice") {
  const senseId = id + "-s";
  const events = answers.map((correct, i) => ({ id: id + i, senseId, correct, mode,
    answeredAt: new Date(2026, 11, 10 + i, 12).toISOString(), deviceId: "d" }));
  return { id, spelling: id, normalizedSpelling: id, tags: [], notes: [], relatedWords: [],
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
    senses: [{ id: senseId, meaning: "意味", partOfSpeech: "noun", learning: {
      correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0, events } }] };
}
test("直近正答率と連続誤答を意味ごとに判定し理由を返す", () => {
  const candidates = findWeakCandidates([word("a", [true, false, false]), word("b", [false]), word("c", [true, true, true])], settings);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].wordId, "a");
  assert.equal(candidates[0].incorrectStreak, 2);
  assert.equal(candidates[0].reasons.length, 2);
  assert.match(candidates[0].reasons[0], /1\/3/);
});
test("履歴不足と旧集計だけの意味は正答率で判定しない", () => {
  const legacy = word("legacy", []);
  legacy.senses[0].learning = { correctCount: 0, incorrectCount: 5, consecutiveCorrect: 0 };
  assert.equal(findWeakCandidates([word("a", [false]), legacy], settings).length, 0);
});
test("設定変更と新しい回答で判定が更新される", () => {
  const a = word("a", [false, false, false]);
  assert.equal(findWeakCandidates([a], settings).length, 1);
  assert.equal(findWeakCandidates([a], { weakWindow: 5, weakAccuracy: 0, weakStreak: 5 }).length, 0);
  const sense = a.senses[0];
  for (let i = 0; i < 5; i++) sense.learning = addAnswer(sense.learning, {
    id: "new" + i, senseId: sense.id, correct: true, mode: "card", deviceId: "d",
    answeredAt: new Date(2026, 11, 16 + i, 12).toISOString() });
  assert.equal(findWeakCandidates([a], settings).length, 0);
});
test("集中復習も今日の残り枠を守り、回答済みの意味を除く", () => {
  const a = word("a", [false, false], "card"), b = word("b", [false, false]);
  a.senses[0].learning.events[1].answeredAt = now.toISOString();
  const candidates = findWeakCandidates([a, b], settings);
  assert.deepEqual(weakReviewToday(candidates, [a, b], 1, now), [{ wordId: "b", senseId: "b-s" }]);
  assert.deepEqual(weakReviewToday(candidates, [a, b], 0, now), []);
});
