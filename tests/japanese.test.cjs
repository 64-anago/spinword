const test = require("node:test");
const assert = require("node:assert/strict");
const { parseJapaneseWiktionary, parseMachineTranslation } = require("./load-ts.cjs")("lib/japanese.ts");

test("英語の節の語義だけを取り出す", () => {
  const text = "=={{L|fr}}==\n# [[別]]の言語\n=={{L|en}}==\n==={{noun}}===\n# {{tag|果物}} {{ふりがな|林檎|りんご}}。\n#: 例文\n===動詞===\n# [[送る|おくる]]";
  assert.deepEqual(parseJapaneseWiktionary(text), [{ meaning: "林檎。", partOfSpeech: "noun" }, { meaning: "おくる", partOfSpeech: "verb" }]);
});

test("日本語でない機械翻訳は使わない", () => {
  assert.deepEqual(parseMachineTranslation({ responseStatus: 200, responseData: { translatedText: "apple" } }), []);
  assert.equal(parseMachineTranslation({ responseStatus: 200, responseData: { translatedText: "りんご" } })[0].meaning, "りんご");
});
