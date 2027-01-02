const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { buildSenses } = load("lib/sense-add.ts");
let n = 0;
const id = () => "s" + ++n;
const d = (meaning, partOfSpeech = "verb", example = "") => ({ meaning, partOfSpeech, example });

test("複数の意味を順番どおりに作り、空欄は無視する", () => {
  const result = buildSenses([d("走る"), d("  "), d("経営する", "verb", " He runs a shop. "), d("走ること", "noun")], [], id);
  assert.equal(result.ok, true);
  assert.deepEqual(result.senses.map(s => s.meaning), ["走る", "経営する", "走ること"]);
  assert.equal(result.senses[1].example, "He runs a shop.");
  assert.equal(new Set(result.senses.map(s => s.id)).size, 3);
});
test("入力どうし・登録済みとの重複は受け付けない", () => {
  assert.equal(buildSenses([d("走る"), d(" 走る ")], [], id).ok, false);
  const existing = buildSenses([d("走る")], [], id).senses;
  assert.equal(buildSenses([d("走る")], existing, id).ok, false);
  assert.equal(buildSenses([d("走る", "noun")], existing, id).ok, true);
});
test("訳がなく例文だけの行はエラーにする", () => {
  assert.equal(buildSenses([d("", "verb", "He runs.")], [], id).ok, false);
});
