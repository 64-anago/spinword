const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function compile(file, deps = {}) {
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const exports = {};
  new Function("exports", "require", js)(exports, name => deps[name]);
  return exports;
}
const load = require("./load-ts.cjs");
const sync = load("lib/sync.ts");
const { readPages } = load("lib/cloud-words.ts");
const t0 = "2026-01-01T00:00:00.000Z", t1 = "2026-01-02T00:00:00.000Z", t2 = "2026-01-03T00:00:00.000Z";
function word() {
  return { id: "w", spelling: "run", normalizedSpelling: "run", tags: [], notes: [], relatedWords: [],
    createdAt: t0, updatedAt: t0, senses: [{ id: "s", partOfSpeech: "verb", meaning: "走る",
      learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }] };
}
test("端末間の異なる項目の編集を保持する", () => {
  const a = word(), b = word();
  a.senses[0].meaning = "走る、運営する"; a.updatedAt = t1;
  a.senseFieldUpdatedAt = { s: { meaning: t1, example: t0 } };
  b.senses[0].example = "I run."; b.updatedAt = t2;
  b.senseFieldUpdatedAt = { s: { meaning: t0, example: t2 } };
  const merged = sync.mergeWords(a, b);
  assert.equal(merged.senses[0].meaning, "走る、運営する");
  assert.equal(merged.senses[0].example, "I run.");
  assert.deepEqual(sync.mergeWords(b, a).senses, merged.senses);
});
test("同一項目の競合は更新時刻で決める", () => {
  const a = word(), b = word();
  a.senses[0].meaning = "走る"; a.updatedAt = t1;
  b.senses[0].meaning = "運営する"; b.updatedAt = t2;
  assert.equal(sync.mergeWords(a, b).senses[0].meaning, "運営する");
});
test("別端末で追加した関連語を保持し、解除済みのリンクを復活させない", () => {
  const base = word();
  const first = { id: "l1", wordId: "one", type: "synonym" };
  const second = { id: "l2", wordId: "two", type: "antonym" };
  const a = { ...base, updatedAt: t1, relatedWords: [first],
    relatedWordChanges: { [JSON.stringify(["synonym", "one"])]: { at: t1, deleted: false } } };
  const b = { ...base, updatedAt: t2, relatedWords: [second],
    relatedWordChanges: { [JSON.stringify(["antonym", "two"])]: { at: t2, deleted: false } } };
  const merged = sync.mergeWords(a, b);
  assert.deepEqual(merged.relatedWords.map(x => x.wordId).sort(), ["one", "two"]);
  const removed = { ...merged, relatedWords: [second], relatedWordChanges: {
    ...merged.relatedWordChanges, [JSON.stringify(["synonym", "one"])]: { at: "2026-01-04T00:00:00.000Z", deleted: true }
  } };
  assert.deepEqual(sync.mergeWords(removed, a).relatedWords.map(x => x.wordId), ["two"]);
  assert.deepEqual(sync.mergeWords(a, removed).relatedWords.map(x => x.wordId), ["two"]);
});
test("ローカルの関連語解除を古い同期データにも適用する", () => {
  const base = word();
  const link = { id: "link", wordId: "other", type: "synonym" };
  const added = sync.createLocalOperations([base], [{ ...base, relatedWords: [link] }]).words[0];
  const removed = sync.createLocalOperations([added], [{ ...added, relatedWords: [] }]).words[0];
  assert.equal(removed.relatedWordChanges[JSON.stringify(["synonym", "other"])].deleted, true);
  assert.equal(sync.mergeWords(removed, added).relatedWords.length, 0);
});
test("旧形式の履歴では解除前の関連語を復活させない", () => {
  const before = { ...word(), relatedWords: [{ id: "l", wordId: "other", type: "synonym" }],
    fieldUpdatedAt: { relatedWords: t0 } };
  const after = { ...word(), updatedAt: t1, relatedWords: [], fieldUpdatedAt: { relatedWords: t1 } };
  assert.equal(sync.mergeWords(before, after).relatedWords.length, 0);
  assert.equal(sync.mergeWords(after, before).relatedWords.length, 0);
});
test("削除後に古い操作を再送しても復活しない", () => {
  const w = word();
  const ops = [
    { id: "a", wordId: "w", word: w, tombstones: [], createdAt: t0 },
    { id: "b", wordId: "w", word: null, tombstones: [{ entity: "word", entityId: "w", wordId: "w", deletedAt: t1 }], createdAt: t1 },
    { id: "a", wordId: "w", word: w, tombstones: [], createdAt: t0 }
  ];
  assert.equal(sync.mergeOperations(ops).words.length, 0);
});
test("別端末の復習とクイズを一度ずつ集計する", () => {
  const a = word(), b = word();
  a.updatedAt = t1; b.updatedAt = t2;
  a.senses[0].learning = { correctCount: 1, incorrectCount: 0, consecutiveCorrect: 1,
    studyHistory: [{ id: "a", correct: true, answeredAt: t1, mode: "card" }] };
  b.senses[0].learning = { correctCount: 0, incorrectCount: 1, consecutiveCorrect: 0,
    studyHistory: [{ id: "b", correct: false, answeredAt: t2, mode: "multiple-choice" }] };
  const merged = sync.mergeWords(a, b);
  assert.equal(merged.senses[0].learning.correctCount, 1);
  assert.equal(merged.senses[0].learning.incorrectCount, 1);
  assert.equal(merged.senses[0].learning.events.length, 2);
  assert.deepEqual(sync.mergeWords(merged, a).senses[0].learning, merged.senses[0].learning);
});
test("500件を超える履歴を取得し、失敗を伝える", async () => {
  const data = Array.from({ length: 1203 }, (_, i) => i);
  assert.deepEqual(await readPages(async (from, to) => ({ data: data.slice(from, to + 1), error: null })), data);
  await assert.rejects(readPages(async () => ({ data: null, error: new Error("retry") })), /retry/);
});
