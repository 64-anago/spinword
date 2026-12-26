const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");

const { getSupabaseDashboardUrl } = load("lib/supabase.ts");

test("標準のSupabase URLから対象プロジェクトの管理画面を作る", () => {
  assert.equal(
    getSupabaseDashboardUrl("https://abc123.supabase.co"),
    "https://supabase.com/dashboard/project/abc123",
  );
});

test("ローカルやカスタムURLではSupabaseのダッシュボードを開く", () => {
  assert.equal(
    getSupabaseDashboardUrl("http://127.0.0.1:54321"),
    "https://supabase.com/dashboard",
  );
});
