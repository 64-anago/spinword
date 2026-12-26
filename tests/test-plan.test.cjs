const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildTestPlan } = require("./load-ts.cjs")("lib/test-plan.ts");
const now = new Date(2026, 11, 20, 12);
const list = { id: "l", name: "test", wordIds: ["a","b","c","d","e"], updatedAt: "",
  plan: { examDate: "2026-12-24", studyDays: ["2026-12-20","2026-12-22","2026-12-24"], startedAt: "2026-12-19T00:00:00.000Z" } };
test("残り語数を学習日に配分し正答で再計算する", () => {
  const words = [{ id: "a", createdAt: "", senses: [{ id: "s", learning: { events: [
    { id: "e", senseId: "s", mode: "card", correct: true, answeredAt: "2026-12-20T00:00:00.000Z", deviceId: "d" }
  ] } }] }];
  const plan = buildTestPlan(list, words, now);
  assert.equal(plan.completed, 1);
  assert.equal(plan.remaining, 4);
  assert.deepEqual(plan.days.map(d => d.count), [2,2]);
});
test("期限切れと学習日なしを案内する", () => {
  assert.equal(buildTestPlan(list, [], new Date(2026, 11, 25)).status, "past");
  assert.equal(buildTestPlan({ ...list, plan: { ...list.plan, studyDays: [] } }, [], now).status, "no-days");
});
