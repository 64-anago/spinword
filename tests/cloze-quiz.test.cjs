const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildClozeQuestions, checkCloze } = require("./load-ts.cjs")("lib/cloze-quiz.ts");
function word(spelling, example) {
  return { id: spelling, spelling, senses: [{ id: spelling + "-s", meaning: "意味", example }] };
}
test("対象語を一度だけ含む例文から出題し活用形を推測しない", () => {
  const questions = buildClozeQuestions([word("run", "I run daily."), word("go", "I went home."),
    word("cat", "The cat sees a cat."), word("art", "The artist works."), word("dog", "")]);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].before, "I ");
  assert.equal(questions[0].after, " daily.");
  assert.equal(checkCloze(" ＲＵＮ ", questions[0]).status, "correct");
  assert.equal(checkCloze("ran", questions[0]).status, "incorrect");
  assert.equal(checkCloze("", questions[0]).status, "empty");
});
test("大文字と句読点に対応し、所有格や複合語の部分一致を除外する", () => {
  const q = buildClozeQuestions([word("cat", "Cat!"), word("dog", "The dog's bowl."),
    word("ice", "An ice-cream.")]);
  assert.equal(q.length, 1);
  assert.equal(q[0].spelling, "Cat");
});
