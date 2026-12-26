const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { duplicateGroups, makeMergeOperation } = load("lib/word-merge.ts");
const { mergeOperations } = load("lib/sync.ts");
const at = "2026-01-01T00:00:00.000Z";
function word(id, correct) {
  return { id, spelling: "Run", normalizedSpelling: "run", tags: [id], notes: [], relatedWords: [],
    createdAt: at, updatedAt: at, senses: [{ id: id + "s", meaning: "走る", partOfSpeech: "verb", favorite: correct,
      learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0,
        events: [{ id: id + "e", senseId: id + "s", mode: "card", correct, answeredAt: at, deviceId: id }] } }] };
}
const a = word("a", true), b = word("b", false);
const initial = [a,b].map(w => ({ id: w.id, wordId: w.id, word: w, tombstones: [], createdAt: at }));
test("重複を検出し、履歴とお気に入りを保持して統合する", () => {
  assert.equal(duplicateGroups([a,b]).length, 1);
  const op = makeMergeOperation(a,b,{ bs: "as" }, "2026-01-02T00:00:00.000Z", "merge");
  const result = mergeOperations([...initial, op, op]);
  assert.equal(result.words.length, 1);
  assert.equal(result.words[0].senses[0].learning.events.length, 2);
  assert.equal(result.words[0].senses[0].favorite, true);
  assert.deepEqual(result.words[0].tags.sort(), ["a","b"]);
});
test("逆方向の同時統合は同じ統合先に収束する", () => {
  const x = makeMergeOperation(a,b,{ bs: "as" }, at, "x");
  const y = makeMergeOperation(b,a,{ as: "bs" }, at, "y");
  const first = mergeOperations([...initial,x,y]).words;
  const second = mergeOperations([y,x,...initial].reverse()).words;
  assert.equal(first.length, 1);
  assert.equal(first[0].id, "a");
  assert.deepEqual(first, second);
});
