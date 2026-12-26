const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { comparisonGroup } = load("lib/comparison.ts");
const { mergeWords } = load("lib/sync.ts");
const { exportBackup, readBackup } = load("lib/backup.ts");
const at = "2026-01-01T00:00:00.000Z";
function word(id, links = []) {
  return { id, spelling: id, normalizedSpelling: id, tags: [], notes: [], createdAt: at, updatedAt: at,
    relatedWords: links.map(([wordId, type]) => ({ id: id + wordId, wordId, type })),
    senses: [{ id: id + "-s", meaning: id + " meaning", partOfSpeech: "noun", comparisonNote: "memo",
      learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }] };
}
test("類語の片方向リンクも比較し、対義語は含めない", () => {
  const words = [word("a", [["b", "synonym"], ["d", "antonym"]]), word("b"), word("c", [["b", "synonym"]]), word("d")];
  assert.deepEqual(comparisonGroup(words, "a").map(w => w.id).sort(), ["a", "b", "c"]);
});
test("意味別メモをバックアップと同期で保持する", () => {
  const a = word("a"), b = structuredClone(a);
  b.senses[0].comparisonNote = "new";
  b.updatedAt = "2026-01-02T00:00:00.000Z";
  assert.equal(mergeWords(a, b).senses[0].comparisonNote, "new");
  for (const format of ["json", "csv"]) {
    const result = readBackup(exportBackup([a], format), format);
    assert.equal(result.words[0].senses[0].comparisonNote, "memo");
  }
});
