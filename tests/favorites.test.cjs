const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { exportBackup, readBackup, planImport } = load("lib/backup.ts");
const { mergeWords } = load("lib/sync.ts");
const at = "2026-01-01T00:00:00.000Z";
const word = { id: "w", spelling: "cat", normalizedSpelling: "cat", tags: [], notes: [], relatedWords: [],
  createdAt: at, updatedAt: at, senses: [{ id: "s", meaning: "猫", partOfSpeech: "noun", favorite: true,
    learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }] };
test("お気に入りはJSON・CSVと重複取り込みで保持する", () => {
  for (const format of ["json", "csv"]) {
    const result = readBackup(exportBackup([word], format), format);
    assert.equal(result.words[0].senses[0].favorite, true);
    const existing = structuredClone(word); existing.senses[0].favorite = false;
    assert.equal(planImport([existing], result.words).words[0].senses[0].favorite, true);
  }
});
test("お気に入り解除も更新時刻で同期する", () => {
  const next = structuredClone(word);
  next.senses[0].favorite = false; next.updatedAt = "2026-01-02T00:00:00.000Z";
  assert.equal(mergeWords(word, next).senses[0].favorite, false);
});
