const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildListeningQuestions, currentListeningQuestion } = require("./load-ts.cjs")("lib/listening-quiz.ts");
const words = ["猫", "犬", "鳥", "魚"].map((meaning, i) => ({
  id: String(i), spelling: ["cat", "dog", "bird", "fish"][i], tags: [], notes: [], relatedWords: [],
  senses: [{ id: "s" + i, meaning, partOfSpeech: "noun", learning: {} }]
}));
test("音声手段と適切な4択がある場合だけ出題する", () => {
  assert.equal(buildListeningQuestions(words, false).length, 0);
  assert.equal(buildListeningQuestions(words.slice(0, 3), true).length, 0);
  const questions = buildListeningQuestions(words, true, () => 0);
  assert.equal(questions.length, 4);
  assert.ok(questions.every(q => new Set(q.options).size === 4 && q.options.includes(q.answer)));
  assert.equal(currentListeningQuestion(questions[0], []), false);
});
test("複数の意味や同じ発音で曖昧な語を除外する", () => {
  const copy = structuredClone(words);
  copy[0].senses.push({ ...copy[0].senses[0], id: "extra", meaning: "別の意味" });
  copy[1].senses[0].pronunciation = "/same/";
  copy[2].senses[0].pronunciation = "/same/";
  const questions = buildListeningQuestions(copy, true);
  assert.ok(questions.every(q => !["0", "1", "2"].includes(q.source.wordId)));
});
