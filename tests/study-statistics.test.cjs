const { test } = require("node:test");
const assert = require("node:assert/strict");
const { studyStatistics } = require("./load-ts.cjs")("lib/study-statistics.ts");
const at = new Date(2026, 11, 20, 12).toISOString();
function word(id, senseId, eventId, mode = "synonym") {
  return { id, createdAt: at, senses: [{ id: senseId, learning: { events: [
    { id: eventId, senseId, mode, correct: true, answeredAt: at, deviceId: "d" }
  ] } }] };
}
test("同一回答の再送と複数意味への記録を一度だけ数える", () => {
  const a = word("a", "sa", "answer:sa"), b = word("b", "sb", "answer:sb");
  const days = studyStatistics([a,b], [a], 7, "all", "2026-12-20");
  assert.equal(days.length, 7);
  assert.equal(days.at(-1).count, 1);
  assert.equal(days.at(-1).accuracy, 100);
});
test("期間・種別の絞り込みと空の記録", () => {
  const days = studyStatistics([word("a", "s", "e", "card")], [], 30, "spelling", "2026-12-20");
  assert.equal(days.length, 30);
  assert.ok(days.every(d => d.count === 0 && d.accuracy === null));
});
test("独立した回答の正誤を集計する", () => {
  const a = word("a", "sa", "a", "card"), b = word("b", "sb", "b", "card");
  b.senses[0].learning.events[0].correct = false;
  const day = studyStatistics([a,b], [], 7, "card", "2026-12-20").at(-1);
  assert.equal(day.count, 2);
  assert.equal(day.accuracy, 50);
});
