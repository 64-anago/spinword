const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("lib/quiz.ts", "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const bankJs = ts.transpileModule(fs.readFileSync("lib/quiz-word-bank.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;
const bank = {};
new Function("exports", bankJs)(bank);
const exportsObject = {};
new Function("exports", "require", js)(exportsObject, () => bank);
const { buildQuiz, synonymGroups } = exportsObject;
function word(id, meaning, pos = "noun") {
  return { id, spelling: id, normalizedSpelling: id, senses: [{ id: "s-" + id, meaning, partOfSpeech: pos,
    learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }],
    relatedWords: [], tags: [], notes: [], createdAt: "", updatedAt: "" };
}
function link(a, b) {
  a.relatedWords.push({ id: a.id + b.id, wordId: b.id, type: "synonym" });
}
const random = () => 0.37;

test("不足した候補や異なる品詞から問題を作らない", () => {
  assert.equal(buildQuiz([word("a", "犬"), word("b", "猫"), word("c", "鳥"), word("d", "走る", "verb")], "multiple-choice", random, []).length, 0);
  assert.equal(buildQuiz([word("a", ""), word("b", "猫", "other")], "multiple-choice", random).length, 0);
});
test("登録が1語でも同じ品詞の語彙から4択を補完する", () => {
  const qs = buildQuiz([word("cat", "猫")], "multiple-choice", random);
  assert.equal(qs.length, 1);
  assert.equal(new Set(qs[0].options).size, 4);
  assert.equal(qs[0].options.filter((option) => option === "猫").length, 1);
});
test("補完時に類語の意味を選択肢に入れない", () => {
  const qs = buildQuiz([word("fast", "速い", "adjective")], "multiple-choice", random);
  assert.equal(qs.length, 1);
  assert.ok(!qs[0].options.includes("素早い"));
});
test("4択は同じ品詞で重複せず、類語を誤答にしない", () => {
  const words = [word("a", "犬"), word("b", "犬、いぬ"), word("c", "猫"), word("d", "鳥"), word("e", "魚")];
  link(words[0], words[1]);
  const qs = buildQuiz(words, "multiple-choice", random);
  assert.ok(qs.length);
  for (const q of qs) {
    assert.equal(new Set(q.options).size, 4);
    assert.equal(q.options.filter((x) => x === q.answer).length, 1);
    if (q.source.wordId === "a") assert.ok(!q.options.includes("犬、いぬ"));
    if (q.source.wordId === "b") assert.ok(!q.options.includes("犬"));
  }
});
test("類語グループの外からのみ選択肢を作る", () => {
  const words = [word("a", "速い"), word("b", "迅速"), word("c", "素早い"), word("d", "遅い"), word("e", "静か"), word("f", "強い")];
  words.forEach((w) => { w.senses[0].partOfSpeech = "adjective"; });
  link(words[0], words[1]); link(words[1], words[2]);
  assert.equal(synonymGroups(words).get("a").size, 3);
  const qs = buildQuiz(words, "synonym", random);
  assert.equal(qs.length, 3);
  for (const q of qs) {
    assert.equal(q.options.length, 4);
    assert.equal(q.options.filter((x) => ["a", "b", "c"].includes(x)).length, 1);
    assert.ok(q.related);
  }
  assert.equal(buildQuiz(words.slice(0, 5), "synonym", random).length, 0);
});
test("意味が特定できない類語は出題しない", () => {
  const words = [word("a", "犬"), word("b", "犬科"), word("c", "猫"), word("d", "鳥"), word("e", "魚")];
  words[0].senses.push({ ...words[0].senses[0], id: "extra", meaning: "別の意味" });
  link(words[0], words[1]);
  assert.equal(buildQuiz(words, "synonym", random).length, 0);
});
