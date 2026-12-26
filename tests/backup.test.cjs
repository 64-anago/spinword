const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function compile(path, requireFn = () => ({})) {
  const js = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const exports = {};
  new Function("exports", "require", js)(exports, requireFn);
  return exports;
}
const load = require("./load-ts.cjs");
const { exportBackup, readBackup, planImport, parseCsv } = load("lib/backup.ts");
const learning = { correctCount: 2, incorrectCount: 1, consecutiveCorrect: 1,
  quizHistory: [{ id: "q", correct: true, answeredAt: "2026-01-01T00:00:00.000Z", mode: "synonym" }] };
const sample = [
  { id: "a", spelling: "persist", normalizedSpelling: "persist", tags: ["学校", "英語"], notes: ['メモ,"引用"\n次の行'],
    createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z",
    senses: [{ id: "s1", partOfSpeech: "verb", meaning: "続く、固執する", pronunciation: "/pəˈsɪst/", example: 'It "persists".\nAgain.', learning },
      { id: "s2", partOfSpeech: "verb", meaning: "続ける", learning }],
    relatedWords: [{ id: "r", wordId: "b", type: "synonym" }] },
  { id: "b", spelling: "continue", normalizedSpelling: "continue", tags: [], notes: [],
    createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z",
    senses: [{ id: "s3", partOfSpeech: "other", meaning: "", learning }], relatedWords: [] }
];
for (const format of ["json", "csv"]) test(format + " で単語と関連語を復元する", () => {
  const parsed = readBackup(exportBackup(sample, format), format);
  assert.equal(parsed.fatal, false);
  assert.equal(parsed.words.length, 2);
  let id = 0;
  const plan = planImport([], parsed.words, () => "new-" + ++id);
  assert.equal(plan.added, 2);
  const a = plan.words.find(w => w.spelling === "persist");
  const b = plan.words.find(w => w.spelling === "continue");
  assert.deepEqual(a.tags, sample[0].tags);
  assert.deepEqual(a.notes, sample[0].notes);
  assert.equal(a.senses[0].pronunciation, "/pəˈsɪst/");
  assert.equal(a.senses[0].example, sample[0].senses[0].example);
  assert.equal(a.senses[0].learning.events.find(e => e.mode === "synonym").correct, true);
  assert.equal(a.senses[1].meaning, "続ける");
  assert.equal(a.relatedWords[0].wordId, b.id);
  assert.equal(b.senses[0].meaning, "");
});
test("既存の意味を保持して重複を省略する", () => {
  const incoming = structuredClone(sample);
  incoming[0].senses[0].pronunciation = "変更しない";
  let id = 0;
  const plan = planImport(sample, incoming, () => "new-" + ++id);
  assert.equal(plan.added, 0);
  assert.equal(plan.words[0].senses[0].pronunciation, "/pəˈsɪst/");
  assert.equal(plan.skippedSenses, 3);
  assert.deepEqual(sample[0].tags, ["学校", "英語"]);
});
test("形式不正と必須項目不足を報告する", () => {
  assert.equal(readBackup("{", "json").fatal, true);
  assert.equal(readBackup('spelling,meaning\n"unterminated', "csv").fatal, true);
  const result = readBackup("spelling,meaning\ncat,猫\ndog,\n", "csv");
  assert.equal(result.words.length, 1);
  assert.equal(result.issues.length, 1);
  assert.deepEqual(parseCsv('"a","b\nc","d""e"'), [["a", "b\nc", 'd"e']]);
});
