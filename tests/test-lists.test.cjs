const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const js = ts.transpileModule(fs.readFileSync("lib/test-lists.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;
const api = {};
new Function("exports", js)(api);

test("リストの並べ替えは元の配列を変更しない", () => {
  const ids = ["a", "b", "c"];
  assert.deepEqual(api.moveWord(ids, 1, -1), ["b", "a", "c"]);
  assert.deepEqual(api.moveWord(ids, 2, 1), ids);
  assert.deepEqual(ids, ["a", "b", "c"]);
});
test("古い変更で編集や削除が上書きされない", () => {
  const old = { id: "1", name: "旧", wordIds: ["a"], updatedAt: "2026-01-01T00:00:00.000Z" };
  const edited = { ...old, name: "新", wordIds: ["b", "a"], updatedAt: "2026-01-02T00:00:00.000Z" };
  const deleted = { ...edited, deleted: true, updatedAt: "2026-01-03T00:00:00.000Z" };
  assert.deepEqual(api.mergeTestLists([old], [edited]), [edited]);
  assert.deepEqual(api.mergeTestLists([deleted], [old, edited]), [deleted]);
});
