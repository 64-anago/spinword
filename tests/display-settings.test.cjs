const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseDisplaySettings } = require("./load-ts.cjs")("lib/display-settings.ts");
test("表示設定を復元し、不正な値には既定値を使う", () => {
  assert.deepEqual(parseDisplaySettings('{"appearance":"dark","textSize":"extra"}'), { appearance: "dark", textSize: "extra" });
  assert.deepEqual(parseDisplaySettings("{"), { appearance: "system", textSize: "normal" });
  assert.deepEqual(parseDisplaySettings('{"appearance":"unknown","textSize":42}'), { appearance: "system", textSize: "normal" });
});
