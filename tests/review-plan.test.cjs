const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { buildReviewPlan, localDay } = load("lib/review-plan.ts");
const now = new Date(2026, 11, 20, 12);
const date = (offset, hour = 12) => new Date(2026, 11, 20 + offset, hour).toISOString();
function word(id, due, events = []) {
  const senseId = "s" + id;
  return { id, spelling: id, normalizedSpelling: id, createdAt: date(-10), updatedAt: date(-10),
    tags: [], notes: [], relatedWords: [], senses: [{ id: senseId, meaning: "意味", partOfSpeech: "noun",
      learning: { correctCount: due !== undefined && !events.length ? 1 : 0, incorrectCount: 0, consecutiveCorrect: 0,
        ...(due !== undefined && !events.length ? { lastStudiedAt: date(-10) } : {}),
        ...(due === undefined ? {} : { nextReviewAt: date(due) }),
        ...(events.length ? { events: events.map((offset, i) => ({ id: id + offset, senseId, mode: "card",
          correct: true, answeredAt: date(offset), deviceId: "d" })) } : {}) } }] };
}
test("積み上がった復習を期限順に日ごとの上限で分散する", () => {
  const words = [word("a", -5), word("b", -4), word("c", -3), word("d", -2), word("e", -1), word("f", 1)];
  const plan = buildReviewPlan(words, 2, now);
  assert.deepEqual(plan.today.map(r => r.wordId), ["a", "b"]);
  assert.equal(plan.deferred, 3);
  assert.deepEqual(plan.days.map(d => d.items.length), [2, 2, 2]);
  assert.deepEqual(plan.days[1].items.map(r => r.wordId), ["c", "d"]);
  assert.equal(words[2].senses[0].learning.nextReviewAt, date(-3));
});
test("今日のカード回答を上限に含め、再起動や再送で二重に数えない", () => {
  const words = [word("a", 1, [0, 0]), word("b", -2), word("c", -1), word("d", 0)];
  const plan = buildReviewPlan(words, 2, now);
  assert.equal(plan.completedToday, 1);
  assert.deepEqual(plan.today.map(r => r.wordId), ["b"]);
  assert.equal(plan.deferred, 2);
  assert.ok(plan.days.every(day => day.items.length <= 2));
  assert.ok(plan.days.some(day => day.date >= localDay(new Date(date(1))) && day.items.some(r => r.wordId === "a")));
});
test("上限変更と翌日への移行で予定を再計算する", () => {
  const words = [word("a", -4), word("b", -3), word("c", -2), word("d", -1)];
  assert.equal(buildReviewPlan(words, 1, now).deferred, 3);
  assert.equal(buildReviewPlan(words, 3, now).deferred, 1);
  assert.equal(buildReviewPlan(words, 2, new Date(2026, 11, 21, 0)).today.length, 2);
});
test("未学習と複数の意味を個別に扱い、空の意味は除外する", () => {
  const a = word("a");
  a.senses.push({ ...a.senses[0], id: "second" }, { ...a.senses[0], id: "empty", meaning: "" });
  assert.equal(buildReviewPlan([a], 5, now).today.length, 2);
  assert.deepEqual(buildReviewPlan([], 5, now).today, []);
});
test("翌月をまたいでも日付順を保つ", () => {
  const words = Array.from({ length: 15 }, (_, i) => word(String(i), -1));
  const days = buildReviewPlan(words, 1, now).days;
  assert.equal(days[12].date, "2027-01-01");
  assert.equal(days[14].date, "2027-01-03");
});
