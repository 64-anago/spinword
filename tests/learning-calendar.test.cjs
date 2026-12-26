const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calendarMonth, calendarEntries } = require("./load-ts.cjs")("lib/learning-calendar.ts");
test("月末と年越しを正しく表示する", () => {
  assert.equal(calendarMonth("2028-02-10").length, 29);
  assert.equal(calendarMonth("2026-12-20", 1)[0], "2027-01-01");
});
test("予定と回答を別々に集計し履歴の重複を除く", () => {
  const at = new Date(2026, 11, 20, 12).toISOString();
  const word = { id: "w", senses: [{ id: "s", learning: { events: [
    { id: "e", senseId: "s", mode: "card", correct: true, answeredAt: at, deviceId: "d" }
  ] } }] };
  const entries = calendarEntries([word], { days: [{ date: "2026-12-21", items: [{ wordId: "w", senseId: "s" }] }] }, [word]);
  assert.equal(entries.get("2026-12-20").answers.length, 1);
  assert.equal(entries.get("2026-12-20").planned.length, 0);
  assert.equal(entries.get("2026-12-21").planned.length, 1);
});
