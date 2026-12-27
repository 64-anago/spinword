const { test } = require("node:test");
const assert = require("node:assert/strict");
const { splitSpellingSyllables, stressedIpaSyllableIndex, stressedSpellingSyllable } = require("./load-ts.cjs")("lib/pronunciation.ts");

test("綴りを音節候補に分割する", () => {
  assert.deepEqual(splitSpellingSyllables("gather"), ["gat", "her"]);
  assert.deepEqual(splitSpellingSyllables("common"), ["com", "mon"]);
  assert.deepEqual(splitSpellingSyllables("bright"), ["bright"]);
  assert.deepEqual(splitSpellingSyllables(""), []);
  // 「子音 + le」で終わる語は "le" が音節になる
  assert.deepEqual(splitSpellingSyllables("apple"), ["app", "le"]);
  assert.deepEqual(splitSpellingSyllables("table"), ["tab", "le"]);
  assert.deepEqual(splitSpellingSyllables("simple"), ["simp", "le"]);
  // "ch" 等の2文字1音の子音（digraph）は分断せず次の音節にまとめる
  assert.deepEqual(splitSpellingSyllables("machine"), ["ma", "chine"]);
  assert.deepEqual(splitSpellingSyllables("teacher"), ["tea", "cher"]);
  // "th" は語により前後どちらの音節にも付きうるため従来通り中間で分割する
  assert.deepEqual(splitSpellingSyllables("gather"), ["gat", "her"]);
  assert.deepEqual(splitSpellingSyllables("weather"), ["weat", "her"]);
});

test("IPA発音記号から第一強勢の音節インデックスを求める", () => {
  assert.equal(stressedIpaSyllableIndex("/ˈɡæð.ər/"), 0);
  assert.equal(stressedIpaSyllableIndex("/ˈkɑː.mən/"), 0);
  assert.equal(stressedIpaSyllableIndex("/pəˈsɪst/"), 1);
  assert.equal(stressedIpaSyllableIndex("/braɪt/"), null);
  assert.equal(stressedIpaSyllableIndex(""), null);
});

test("見出し語の中で第一強勢の音節の範囲を返す", () => {
  assert.deepEqual(stressedSpellingSyllable("gather", "/ˈɡæð.ər/"), { text: "gat", start: 0, end: 3 });
  assert.deepEqual(stressedSpellingSyllable("persist", "/pəˈsɪst/"), { text: "sist", start: 3, end: 7 });
  // 1音節語は強勢表示しない
  assert.equal(stressedSpellingSyllable("bright", "/braɪt/"), null);
  // 発音記号が未登録なら強勢表示しない
  assert.equal(stressedSpellingSyllable("gather", undefined), null);
  assert.equal(stressedSpellingSyllable("gather", ""), null);
  // 「子音 + le」で終わる語でも強勢音節を求められる
  assert.deepEqual(stressedSpellingSyllable("apple", "/ˈæpəl/"), { text: "app", start: 0, end: 3 });
  assert.deepEqual(stressedSpellingSyllable("table", "/ˈteɪbəl/"), { text: "tab", start: 0, end: 3 });
  assert.deepEqual(stressedSpellingSyllable("example", "/ɪɡˈzæmpəl/"), { text: "amp", start: 2, end: 5 });
  // digraphを正しく後続音節にまとめた上で強勢音節を求められる
  assert.deepEqual(stressedSpellingSyllable("machine", "/məˈʃiːn/"), { text: "chine", start: 2, end: 7 });
});
