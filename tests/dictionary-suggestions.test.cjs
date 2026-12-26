const { test } = require("node:test");
const assert = require("node:assert/strict");
const { groupDictionarySuggestions } = require("./load-ts.cjs")("lib/dictionary-suggestions.ts");

test("品詞ごとに定義・関連語をまとめ、例文をN9と同じ条件で判定する", () => {
  const groups = groupDictionarySuggestions("light", [
    { meanings: [
      { partOfSpeech: "noun", definitions: [
        { definition: "illumination", example: "The light shines.", synonyms: ["glow"] },
        { definition: "lamp", example: "The lights shine.", antonyms: ["darkness"] },
      ], synonyms: ["glow"] },
      { partOfSpeech: "adjective", definitions: [{ definition: "not heavy", example: "A light bag." }], antonyms: ["heavy"] },
    ] },
    { meanings: [{ partOfSpeech: "noun", definitions: [{ definition: "illumination", example: "The light shines." }] }] },
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].synonyms, ["glow"]);
  assert.deepEqual(groups[0].antonyms, ["darkness"]);
  assert.deepEqual(groups[0].senses.map(s => s.clozeReady), [true, false]);
  assert.equal(groups[1].senses[0].clozeReady, true);
  assert.deepEqual(groups[1].antonyms, ["heavy"]);
});

test("欠損・複数回の出現・部分一致を穴埋め可能としない", () => {
  const [group] = groupDictionarySuggestions("art", [{ meanings: [{ definitions: [
    { definition: "creative work" },
    { definition: "repeated", example: "Art is art." },
    { definition: "partial", example: "The artist works." },
  ] }] }]);
  assert.equal(group.partOfSpeech, "other");
  assert.deepEqual(group.senses.map(s => s.clozeReady), [false, false, false]);
  assert.deepEqual(groupDictionarySuggestions("art", []), []);
});
