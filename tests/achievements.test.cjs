const { test } = require("node:test");
const assert = require("node:assert/strict");
const { learningBadges } = require("./load-ts.cjs")("lib/achievements.ts");
function word(events) {
  return { id: "w", createdAt: "2026-01-01T00:00:00Z", senses: [{ id: "s", learning: { events: events.map(([id, answeredAt, mode = "card"]) => ({
    id, senseId: "s", answeredAt, mode, correct: true, deviceId: "d"
  })) } }] };
}
test("重複同期でも達成日は一度だけ決まり、連続日数は日本時間で判定する", () => {
  const w = word([["a", "2026-01-01T15:00:00Z"], ["b", "2026-01-02T15:00:00Z"],
    ["c", "2026-01-03T15:00:00Z"], ["d", "2026-01-03T16:00:00Z"]]);
  const badges = learningBadges([w], [w]);
  assert.equal(badges.find(b => b.id === "first-answer").earnedAt, "2026-01-01T15:00:00Z");
  assert.equal(badges.find(b => b.id === "days-3").earnedAt, "2026-01-03T15:00:00Z");
  assert.equal(badges.find(b => b.id === "answers-10").progress, 4);
  assert.equal(badges.find(b => b.id === "days-7").progress, 3);
});
test("間が空いた日と旧集計は連続日数に含めない", () => {
  const w = word([["a", "2026-01-01T00:00:00Z"], ["b", "2026-01-03T00:00:00Z"],
    ["old", "2026-01-02T00:00:00Z", "legacy"]]);
  const badge = learningBadges([w]).find(b => b.id === "days-3");
  assert.equal(badge.earnedAt, undefined);
  assert.equal(badge.progress, 1);
  assert.ok(learningBadges([]).every(b => !b.earnedAt && b.progress === 0));
});
