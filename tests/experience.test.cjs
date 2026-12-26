const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { learningExperience } = load("lib/experience.ts");
const { resetWordLearning } = load("lib/learning.ts");
const at = "2026-01-01T00:00:00.000Z";
function word(senseId, ids) {
  return { id: senseId, createdAt: at, senses: [{ id: senseId, learning: { events: ids.map(id => ({
    id, senseId, mode: "card", correct: false, answeredAt: at, deviceId: "d"
  })) } }] };
}
test("回答の再送、ゴミ箱との重複、複数意味への記録を一度だけ数える", () => {
  const a = word("a", ["one", "two:a"]), b = word("b", ["one", "two:b"]);
  assert.deepEqual(learningExperience([a, b], [a]), { xp: 20, level: 1, progress: 20, remaining: 80, goal: 100 });
});
test("レベル境界と履歴削除を反映する", () => {
  const a = word("a", Array.from({ length: 10 }, (_, i) => "e" + i));
  assert.equal(learningExperience([a]).level, 2);
  assert.equal(learningExperience([a]).remaining, 100);
  assert.equal(learningExperience([resetWordLearning(a, "2026-01-02T00:00:00.000Z")]).xp, 0);
  assert.equal(learningExperience([]).level, 1);
});
test("移行用の旧集計は経験値に加算しない", () => {
  const a = word("a", ["old"]);
  a.senses[0].learning.events[0].mode = "legacy";
  assert.equal(learningExperience([a]).xp, 0);
});
