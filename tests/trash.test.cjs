const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const sync = load("lib/sync.ts");
const trash = load("lib/trash.ts");
const backup = load("lib/backup.ts");
const at = "2026-01-01T00:00:00.000Z";
const later = "2099-01-01T00:00:00.000Z";
const learning = { correctCount: 1, incorrectCount: 0, consecutiveCorrect: 1,
  events: [{ id: "answer", senseId: "s", mode: "card", correct: true, answeredAt: at, deviceId: "d" }] };
const word = { id: "w", spelling: "run", normalizedSpelling: "run", tags: ["school"], notes: ["note"],
  relatedWords: [{ id: "r", wordId: "v", type: "synonym" }], createdAt: at, updatedAt: at,
  senses: [{ id: "s", partOfSpeech: "verb", meaning: "走る", learning },
    { id: "s2", partOfSpeech: "noun", meaning: "走行", learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }] };
const other = { ...word, id: "v", spelling: "move", normalizedSpelling: "move",
  senses: [{ ...word.senses[1], id: "v-s" }], relatedWords: [{ id: "back", wordId: "w", type: "synonym" }] };
const initial = { id: "initial", wordId: "w", word, tombstones: [], createdAt: at };

test("意味の削除と復元が古い端末の再送後も一致する", () => {
  const deleted = sync.createLocalOperations([word], [{ ...word, senses: [word.senses[1]] }]);
  const marker = deleted.tombstones[0];
  assert.equal(marker.snapshot.senses[0].learning.events.length, 1);
  const restore = trash.trashOperation(marker, "restored", later, "restore");
  const merged = sync.mergeOperations([initial, ...deleted.operations, restore, initial]);
  assert.equal(merged.words[0].senses.length, 2);
  assert.equal(merged.tombstones[0].state, "restored");
  assert.deepEqual(sync.mergeOperations([restore, ...deleted.operations, initial]).words, merged.words);
});
test("単語復元はタグ・メモ・履歴・関連語と逆リンクを保持する", () => {
  const deleted = sync.createLocalOperations([word, other], [{ ...other, relatedWords: [] }]);
  const marker = deleted.tombstones[0];
  const restored = trash.restoreTrash(deleted.words, marker, later);
  assert.deepEqual(restored.find(w => w.id === "w").tags, ["school"]);
  assert.equal(restored.find(w => w.id === "w").senses[0].learning.events.length, 1);
  assert.equal(restored.find(w => w.id === "v").relatedWords[0].wordId, "w");
});
test("完全削除は終端状態となり、古い操作と復元では復活しない", () => {
  const deleted = sync.createLocalOperations([word], []);
  const marker = deleted.tombstones[0];
  const purge = trash.trashOperation(marker, "purged", later, "purge");
  const staleRestore = trash.trashOperation(marker, "restored", "2100-01-01T00:00:00.000Z", "stale");
  const merged = sync.mergeOperations([initial, ...deleted.operations, purge, staleRestore]);
  assert.equal(merged.words.length, 0);
  assert.equal(merged.tombstones[0].state, "purged");
  const cleaned = trash.scrubOperation(initial, purge.tombstones);
  assert.equal(cleaned.word, null);
  assert.equal(trash.scrubOperation(deleted.operations[0], purge.tombstones).tombstones[0].snapshot, undefined);
});
test("意味の完全削除は他の意味と単語を保持する", () => {
  const deleted = sync.createLocalOperations([word], [{ ...word, senses: [word.senses[1]] }]);
  const purge = trash.trashOperation(deleted.tombstones[0], "purged", later, "p");
  const cleaned = trash.scrubOperation(initial, purge.tombstones);
  assert.deepEqual(cleaned.word.senses.map(s => s.id), ["s2"]);
  assert.deepEqual(cleaned.word.tags, word.tags);
  assert.equal(trash.scrubMarkers([...deleted.tombstones, ...purge.tombstones])[0].state, "purged");
});
test("旧削除記録の復元情報を補い、期限とバックアップを扱う", () => {
  const legacy = { entity: "word", entityId: "w", wordId: "w", deletedAt: at };
  const merged = sync.mergeOperations([initial, { id: "del", wordId: "w", word: null, tombstones: [legacy], createdAt: at }]);
  assert.equal(merged.tombstones[0].snapshot.id, "w");
  assert.equal(trash.expiredTrash(merged.tombstones, 30, Date.parse(at) + 29 * 86400000).length, 0);
  assert.equal(trash.expiredTrash(merged.tombstones, 30, Date.parse(at) + 30 * 86400000).length, 1);
  const result = backup.readBackup(backup.exportBackup([], "json", merged.tombstones), "json");
  assert.equal(result.fatal, false);
  assert.equal(result.tombstones[0].snapshot.spelling, "run");
  assert.equal(trash.importTrash(result.tombstones, [], [], []).length, 1);
  assert.equal(trash.importTrash(result.tombstones, [], [], result.tombstones).length, 0);
});
