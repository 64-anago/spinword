const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");
const { buildSpellingQuestions, checkSpelling, normalizeSpellingAnswer, isCurrentSpellingQuestion } = load("lib/spelling-quiz.ts");
function word(id, spelling, meaning, partOfSpeech = "noun") {
  return { id, spelling, normalizedSpelling: spelling.toLowerCase(), tags: [], notes: [], relatedWords: [],
    createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
    senses: [{ id: id + "-s", meaning, partOfSpeech, learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }] };
}
test("全角英字・大小文字・前後の空白を正規化する", () => {
  assert.equal(normalizeSpellingAnswer("　ＣＡＴ  "), "cat");
  assert.equal(checkSpelling("　ＣＡＴ  ", ["cat"]).status, "correct");
  assert.equal(checkSpelling("  ICE   CREAM ", ["ice cream"]).status, "correct");
  assert.equal(checkSpelling("can’t", ["can't"]).status, "correct");
  assert.equal(checkSpelling("   ", ["cat"]).status, "empty");
  assert.equal(checkSpelling("ねこ", ["cat"]).status, "invalid");
  assert.equal(checkSpelling("cot", ["cat"]).status, "incorrect");
});
test("同じ訳と品詞の別綴りを正解候補に含め、対象の意味IDを保持する", () => {
  const words = [word("a", "car", "車"), word("b", "automobile", "車"), word("c", "drive", "車", "verb"), word("d", "empty", "")];
  const questions = buildSpellingQuestions(words, () => 0);
  const q = questions.find(q => q.wordId === "a");
  assert.equal(questions.length, 3);
  assert.deepEqual(q.accepted, ["automobile", "car"]);
  assert.equal(q.senseId, "a-s");
  assert.equal(checkSpelling("automobile", q.accepted).status, "correct");
  assert.equal(isCurrentSpellingQuestion(q, words), true);
  assert.equal(isCurrentSpellingQuestion(q, words.slice(1)), false);
});
test("意味の変更後は古い問題を記録しない", () => {
  const words = [word("a", "run", "走る", "verb")];
  const q = buildSpellingQuestions(words)[0];
  words[0].senses[0].meaning = "運営する";
  assert.equal(isCurrentSpellingQuestion(q, words), false);
  assert.equal(buildSpellingQuestions([word("b", "猫", "猫")]).length, 0);
});
