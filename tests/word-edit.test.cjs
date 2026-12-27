const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const edit = load("lib/word-edit.ts");
const sync = load("lib/sync.ts");
const trash = load("lib/trash.ts");
const at = "2026-01-01T00:00:00.000Z";
const later = "2099-01-01T00:00:00.000Z";
const empty = { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 };
const mk = (id, spelling, extra = {}) => ({ id, spelling, normalizedSpelling: spelling.toLowerCase(), tags: ["t"], notes: ["n"],
  relatedWords: [], createdAt: at, updatedAt: at,
  senses: [{ id: id + "-s", partOfSpeech: "noun", meaning: "意味", audioUrl: "https://example.com/a.mp3", pronunciation: "/x/", learning: empty }], ...extra });
const recieve = mk("w", "recieve");
const other = mk("o", "give", { relatedWords: [{ id: "l", wordId: "w", type: "synonym" }] });

test("綴りの修正は空・不正・同一・重複を受け付けない", () => {
  assert.equal(edit.checkSpellingChange([recieve], "w", "  ").reason, "empty");
  assert.equal(edit.checkSpellingChange([recieve], "w", "rece1ve").reason, "invalid");
  assert.equal(edit.checkSpellingChange([recieve], "w", "recieve").reason, "unchanged");
  const dup = edit.checkSpellingChange([recieve, mk("r", "Receive")], "w", "receive");
  assert.equal(dup.reason, "duplicate");
  assert.equal(dup.duplicateId, "r");
});
test("綴りを直すと正規化綴りも更新され、旧綴りの音声URLだけ外れる", () => {
  const check = edit.checkSpellingChange([recieve], "w", " receive ");
  assert.equal(check.ok, true);
  const fixed = edit.applySpelling(recieve, check, later);
  assert.equal(fixed.spelling, "receive");
  assert.equal(fixed.normalizedSpelling, "receive");
  assert.equal(fixed.senses[0].audioUrl, undefined);
  assert.equal(fixed.senses[0].pronunciation, "/x/");
  assert.deepEqual(fixed.tags, ["t"]);
  assert.equal(fixed.id, "w");
});
test("大文字小文字だけの修正は音声URLを残す", () => {
  const check = edit.checkSpellingChange([mk("w", "paris")], "w", "Paris");
  assert.equal(check.changesNormalized, false);
  assert.equal(edit.applySpelling(mk("w", "paris"), check, later).senses[0].audioUrl, "https://example.com/a.mp3");
});
test("綴りの修正は新しい時刻が古い端末の再送より優先される", () => {
  const check = edit.checkSpellingChange([recieve], "w", "receive");
  const local = sync.createLocalOperations([recieve], [edit.applySpelling(recieve, check, later)]);
  const initial = sync.legacyWordOperation(recieve);
  const merged = sync.mergeOperations([local.operations[0], initial]);
  assert.equal(sync.mergeOperations([initial, local.operations[0]]).words[0].spelling, "receive");
  assert.equal(merged.words[0].spelling, "receive");
  assert.equal(merged.words[0].normalizedSpelling, "receive");
});
test("単語ごとの削除は逆リンクを外し、ゴミ箱から関連語つきで復元できる", () => {
  const after = edit.removeWord([recieve, other], "w");
  assert.equal(after.length, 1);
  assert.deepEqual(after[0].relatedWords, []);
  const result = sync.createLocalOperations([recieve, other], after);
  const marker = result.tombstones.find(t => t.entity === "word");
  assert.equal(marker.entityId, "w");
  assert.equal(marker.state, "deleted");
  const restored = trash.restoreTrash(result.words, marker, later);
  assert.equal(restored.find(w => w.id === "w").senses.length, 1);
  assert.equal(restored.find(w => w.id === "o").relatedWords[0].wordId, "w");
});
test("削除した単語は古い端末の再送で復活しない", () => {
  const initial = { id: "i", wordId: "w", word: recieve, tombstones: [], createdAt: at };
  const result = sync.createLocalOperations([recieve], edit.removeWord([recieve], "w"));
  const merged = sync.mergeOperations([initial, ...result.operations, initial]);
  assert.equal(merged.words.length, 0);
});
