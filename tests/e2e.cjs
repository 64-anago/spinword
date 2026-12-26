const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

const tables = { wordbook_words: new Map(), wordbook_changes: new Map(), wordbook_test_list_changes: new Map() };
let failWrites = false;
const userId = "11111111-1111-4111-8111-111111111111";
const user = { id: userId, email: "test@example.com", aud: "authenticated", role: "authenticated",
  app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const exp = Math.floor(Date.now() / 1000) + 86400;
const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url"),
  Buffer.from(JSON.stringify({ sub: userId, exp, aud: "authenticated" })).toString("base64url"), "test"].join(".");
const session = { access_token: token, refresh_token: "test", expires_at: exp, expires_in: 86400, token_type: "bearer", user };
const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "content-range");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url, "http://localhost");
  res.setHeader("Content-Type", "application/json");
  if (url.pathname === "/auth/v1/user") { res.end(JSON.stringify(user)); return; }
  const table = tables[url.pathname.split("/").pop()];
  if (!table) { res.writeHead(404); res.end("{}"); return; }
  if (req.method === "PATCH" || req.method === "DELETE") {
    const id = (url.searchParams.get("id") || "").replace(/^eq\./, "");
    if (req.method === "DELETE") table.delete(id);
    else {
      let body = ""; for await (const chunk of req) body += chunk;
      if (table.has(id)) table.set(id, { ...table.get(id), ...JSON.parse(body) });
    }
    res.end("null"); return;
  }
  if (req.method === "POST") {
    if (failWrites) { res.writeHead(503); res.end(JSON.stringify({ message: "temporary failure" })); return; }
    let body = ""; for await (const chunk of req) body += chunk;
    const rows = JSON.parse(body);
    for (const row of Array.isArray(rows) ? rows : [rows]) table.set(row.id, row);
    res.end("null"); return;
  }
  const rows = [...table.values()].sort((a,b) => a.id.localeCompare(b.id));
  const offset = Number(url.searchParams.get("offset") || 0);
  const limit = Number(url.searchParams.get("limit") || rows.length || 500);
  res.setHeader("content-range", `${offset}-${Math.max(offset, Math.min(rows.length, offset + limit) - 1)}/*`);
  res.end(JSON.stringify(rows.slice(offset, offset + limit)));
});
async function freePort() {
  const s = http.createServer(); s.listen(0, "127.0.0.1"); await once(s, "listening");
  const port = s.address().port; await new Promise(r => s.close(r)); return port;
}
async function until(fn, message, timeout = 30000) {
  const start = Date.now(); let last;
  while (Date.now() - start < timeout) {
    try { if (await fn()) return; } catch (e) { last = e; }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error(message + (last ? ": " + last.message : ""));
}
async function main() {
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const apiPort = server.address().port, port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spinword-e2e-"));
  for (const item of ["app", "lib", "tsconfig.json", "next-env.d.ts", "package.json"])
    fs.cpSync(path.resolve(item), path.join(dir, item), { recursive: true });
  fs.symlinkSync(path.resolve("node_modules"), path.join(dir, "node_modules"), "dir");
  const child = spawn(process.execPath, [path.resolve("node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: dir, env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${apiPort}`,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key", NEXT_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "pipe"]
  });
  let logs = ""; child.stdout.on("data", d => logs += d); child.stderr.on("data", d => logs += d);
  let browser;
  try {
    const base = `http://127.0.0.1:${port}`;
    await until(async () => (await fetch(base)).ok, "Next server did not start", 60000);
    const executablePath = process.env.CHROME_PATH || (process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined);
    browser = await chromium.launch({ executablePath, headless: true });
    const errors = [];
    async function device(viewport, mobile = false) {
      const context = await browser.newContext({ viewport, acceptDownloads: true, hasTouch: mobile, isMobile: mobile });
      await context.addInitScript(({ session }) => localStorage.setItem("sb-127-auth-token", JSON.stringify(session)), { session });
      await context.route("**/api/dictionary/**", route => route.request().url().endsWith("/remain")
        ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
          pronunciation: "/rɪˈmeɪn/", audioUrl: "", groups: [{ partOfSpeech: "verb", senses: [{ definition: "remain in place", example: "", clozeReady: false }],
            synonyms: ["persist"], antonyms: [] }]
        }) })
        : route.fulfill({ status: 502, contentType: "application/json",
          body: JSON.stringify({ error: "辞書サービスに接続できませんでした。" }) }));
      const page = await context.newPage();
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", message => {
        if (/same key|hydration failed|uncaught/i.test(message.text())) errors.push(message.text());
      });
      await page.goto(base);
      await page.getByRole("heading", { name: "マイ単語帳" }).waitFor({ timeout: 30000 });
      return { context, page };
    }
    const a = await device({ width: 1024, height: 768 });
    const b = await device({ width: 768, height: 1024 });
    for (const [label, theme] of [["スプラトゥーン3風", "ink"], ["スプラトゥーンレイダース風", "raiders"], ["Minecraft風", "voxel"], ["現行", "classic"]]) {
      await a.page.getByRole("button", { name: "デザインを変更" }).click();
      await a.page.getByRole("button", { name: new RegExp(label) }).click();
      assert.equal(await a.page.locator("html").getAttribute("data-theme"), theme);
      if (theme === "voxel") {
        await a.page.reload();
        await a.page.locator('html[data-theme="voxel"]').waitFor();
      }
    }
    async function add(page, spelling, meaning) {
      await page.getByPlaceholder("例: create").fill(spelling);
      await page.getByRole("button", { name: "辞書を検索" }).click();
      await page.getByText("辞書サービスに接続できませんでした。").waitFor();
      await page.getByPlaceholder("例: 作る、創造する").fill(meaning);
      await page.locator("form.word-form select").first().selectOption("verb");
      await page.getByRole("button", { name: /単語帳に追加/ }).click();
      await page.getByRole("button", { name: spelling + "の詳細を開く" }).waitFor();
    }
    await add(a.page, "trashcheck", "確認");
    await a.page.getByRole("button", { name: "trashcheckの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "削除" }).first().click();
    const trash = a.page.getByRole("region", { name: "ゴミ箱" });
    await trash.locator("summary").click();
    await trash.getByRole("button", { name: "復元", exact: true }).click();
    await a.page.getByRole("button", { name: "trashcheckの詳細を開く" }).waitFor();
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    await b.page.reload();
    await b.page.getByRole("button", { name: "trashcheckの詳細を開く" }).waitFor();
    await a.page.getByRole("button", { name: "trashcheckの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "削除" }).first().click();
    await trash.getByRole("button", { name: "完全に削除", exact: true }).click();
    await trash.getByRole("button", { name: "完全に削除する" }).click();
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    await add(a.page, "persist", "続く");
    await until(async () => { await b.page.getByRole("button", { name: "再試行", exact: true }).count();
      return tables.wordbook_changes.size > 0; }, "first save missing");
    await b.page.getByRole("button", { name: "再試行", exact: true }).count();
    await b.page.reload();
    await b.page.getByRole("button", { name: "persistの詳細を開く" }).waitFor();
    await a.page.getByRole("button", { name: "persistの詳細を開く" }).click();
    const dialog = a.page.getByRole("dialog");
    await dialog.getByRole("button", { name: "編集" }).click();
    await dialog.getByLabel("意味", { exact: true }).fill("続く、固執する");
    await dialog.getByRole("button", { name: "保存" }).click();
    await dialog.getByText("続く、固執する").waitFor();
    await dialog.getByRole("button", { name: "閉じる" }).last().click();
    await a.page.getByPlaceholder("単語・意味・例文・タグを検索").fill("persist");
    assert.equal(await a.page.locator(".word-card").count(), 1);
    await a.page.getByPlaceholder("単語・意味・例文・タグを検索").fill("");
    await a.page.getByRole("button", { name: "学習をはじめる" }).click();
    await a.page.getByRole("button", { name: "答えを表示" }).click();
    await a.page.getByRole("button", { name: "覚えた" }).click();
    await a.page.getByText("今日の学習おつかれさま。").waitFor();
    await a.page.getByRole("button", { name: "テストをはじめる →", exact: true }).click();
    assert.equal(await a.page.locator(".quiz-options button").count(), 4);
    await a.page.locator(".quiz-options button").first().click();
    await a.page.getByRole("button", { name: "結果を見る" }).click();
    await a.page.getByText("テスト完了").waitFor();
    await until(() => [...tables.wordbook_changes.values()].some((row) =>
      row.payload.word?.spelling === "persist" && row.payload.word.senses.some((sense) =>
        sense.learning.nextReviewAt && sense.learning.events?.some((answer) => answer.mode === "card") &&
        sense.learning.events?.some((answer) => answer.mode === "multiple-choice"))),
      "review dates and answers were not saved");

    await a.context.setOffline(true);
    await add(a.page, "continue", "続ける");
    await a.page.getByText(/オフライン・変更は端末に保存/).waitFor();
    failWrites = true;
    await a.context.setOffline(false);
    await a.page.getByText("同期に失敗しました。", { exact: true }).waitFor({ timeout: 30000 });
    const resumeLink = a.page.getByRole("link", { name: "Supabase管理画面で再開" });
    assert.equal(await resumeLink.getAttribute("href"), "https://supabase.com/dashboard");
    assert.equal(await resumeLink.getAttribute("target"), "_blank");
    failWrites = false;
    await a.page.getByRole("button", { name: "再試行", exact: true }).click();
    await a.page.getByText("同期完了").waitFor({ timeout: 30000 });
    await b.page.reload();
    await b.page.getByRole("button", { name: "continueの詳細を開く" }).waitFor();
    // Edit different fields of the same word on two disconnected devices.
    await a.page.getByRole("button", { name: "persistの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "編集" }).click();
    await b.page.getByRole("button", { name: "persistの詳細を開く" }).click();
    await b.page.getByRole("dialog").getByRole("button", { name: "編集" }).click();
    await a.context.setOffline(true);
    await b.context.setOffline(true);
    await a.page.getByRole("dialog").getByLabel("意味", { exact: true }).fill("続く、固執する");
    await a.page.getByRole("dialog").getByRole("button", { name: "保存" }).click();
    await b.page.getByRole("dialog").getByLabel("例文", { exact: true }).fill("It will persist.");
    await b.page.getByRole("dialog").getByRole("button", { name: "保存" }).click();
    await a.context.setOffline(false);
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    await b.context.setOffline(false);
    await b.page.getByText("同期完了", { exact: true }).waitFor();
    await b.page.getByRole("dialog").getByText("続く、固執する", { exact: true }).waitFor();
    await b.page.getByRole("dialog").getByText("“It will persist.”").waitFor();
    await a.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    await b.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    await a.page.getByPlaceholder("例: create").fill("persist");
    await a.page.getByRole("button", { name: "辞書を検索" }).click();
    await a.page.getByText("辞書サービスに接続できませんでした。").waitFor();
    await a.page.getByRole("button", { name: "別の意味を追加" }).click();
    await a.page.getByPlaceholder("例: 作る、創造する").fill("固執する");
    await a.page.locator("form.word-form select").first().selectOption("verb");
    await a.page.getByRole("button", { name: /単語帳に追加/ }).click();
    await a.page.getByRole("button", { name: "persistの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByText("固執する", { exact: true }).waitFor();
    await a.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    await a.page.getByPlaceholder("例: create").fill("remain");
    await a.page.getByRole("button", { name: "辞書を検索" }).click();
    await a.page.getByRole("button", { name: "英語の定義を意味欄に反映" }).click();
    await a.page.locator(".related-suggestions").getByRole("button", { name: /persist/ }).click();
    await a.page.getByRole("button", { name: /単語帳に追加/ }).click();
    await a.page.getByRole("button", { name: "remainの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "persist 類語", exact: true }).waitFor();
    await a.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    await a.page.getByRole("button", { name: "continueの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    // Link the two words through the dictionary candidate UI is unavailable with a failed lookup.
    // Import a linked backup to exercise the same stored relationship.
    const backup = JSON.stringify({ format: "spin-word", version: 1, words: [
      { id: "x", spelling: "endure", senses: [{ id: "sx", partOfSpeech: "verb", meaning: "耐える" }],
        tags: ["test"], notes: [], relatedWords: [{ id: "l", wordId: "y", type: "synonym" }] },
      { id: "y", spelling: "last", senses: [{ id: "sy", partOfSpeech: "verb", meaning: "続く" }],
        tags: [], notes: [], relatedWords: [] },
      ...[["walk", "歩く"], ["sleep", "眠る"], ["jump", "跳ぶ"]].map(([spelling, meaning]) => ({
        id: spelling, spelling, senses: [{ id: spelling + "-sense", partOfSpeech: "verb", meaning }],
        tags: [], notes: [], relatedWords: []
      }))
    ] });
    const backupPanel = a.page.getByRole("region", { name: "バックアップとデータ移行" });
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    await backupPanel.locator('input[type="file"]').setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(backup) });
    await backupPanel.getByText("取り込み内容の確認").waitFor();
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    await backupPanel.getByLabel("内容を確認しました").check();
    await backupPanel.getByRole("button", { name: "確認して取り込む" }).click();
    await a.page.getByRole("button", { name: "endureの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "last 類語", exact: true }).waitFor();
    await a.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    await a.page.getByRole("button", { name: "persistの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "編集" }).first().click();
    await a.page.getByRole("dialog").getByRole("button", { name: "キャンセル" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "削除" }).first().click();
    await a.page.getByRole("dialog").getByRole("button", { name: "削除" }).first().click();
    await a.page.getByRole("button", { name: "persistの詳細を開く" }).waitFor({ state: "detached" });

    const quiz = a.page.getByRole("region", { name: "クイズで学習" });
    await quiz.getByRole("button", { name: "類語まとめテスト" }).click();
    await quiz.getByRole("button", { name: "テストをはじめる →", exact: true }).click();
    assert.equal(await quiz.locator(".quiz-options button").count(), 4);
    await quiz.locator(".quiz-options button").first().click();
    await quiz.getByRole("button", { name: "終了する" }).click();

    const lists = a.page.getByRole("region", { name: "定期テスト用リスト" });
    await lists.getByPlaceholder("例：12月 英語定期テスト").fill("確認用");
    await lists.getByRole("button", { name: "endure ＋" }).click();
    await lists.getByRole("button", { name: "last ＋" }).click();
    await lists.getByRole("button", { name: "リストを保存" }).click();
    await lists.getByRole("button", { name: "新規作成" }).click();
    await lists.getByLabel("保存済みリスト").selectOption({ label: "確認用" });
    await lists.getByRole("button", { name: "上へ移動" }).last().click();
    await lists.getByRole("button", { name: "リストを保存" }).click();
    await lists.getByRole("button", { name: "印刷・PDF保存" }).waitFor();
    await a.page.evaluate(() => { window.print = () => {}; });
    await lists.getByRole("button", { name: "印刷・PDF保存" }).click();
    await a.page.locator(".print-root").waitFor({ state: "attached" });
    const pdf = await a.page.pdf({ format: "A4", preferCSSPageSize: true });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    assert.ok(pdf.length > 5000);
    await a.page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    for (const format of ["JSON", "CSV"]) {
      await a.page.getByText("同期完了", { exact: true }).waitFor();
      const download = a.page.waitForEvent("download");
      await backupPanel.getByRole("button", { name: format + "を出力" }).click();
      const file = await download;
      assert.ok(file.suggestedFilename().endsWith("." + format.toLowerCase()));
      await backupPanel.locator('input[type="file"]').setInputFiles({
        name: file.suggestedFilename(), mimeType: format === "JSON" ? "application/json" : "text/csv",
        buffer: fs.readFileSync(await file.path())
      });
      await backupPanel.getByText("取り込み内容の確認").waitFor();
      await a.page.getByText("同期完了", { exact: true }).waitFor();
      await backupPanel.getByLabel("内容を確認しました").check();
      await backupPanel.getByRole("button", { name: "確認して取り込む" }).click();
    }
    await a.page.getByRole("button", { name: "学習をはじめる" }).click();
    const currentWord = await a.page.locator(".flashcard-front strong").innerText();
    await a.page.getByRole("button", { name: currentWord + "の詳細を開く", exact: true }).click();
    const studyDialog = a.page.getByRole("dialog");
    while (await studyDialog.getByRole("button", { name: "削除" }).count()) {
      await studyDialog.getByRole("button", { name: "削除" }).first().click();
    }
    await until(async () => {
      const front = a.page.locator(".flashcard-front strong");
      return (await front.count() && await front.innerText() !== currentWord) ||
        await a.page.getByText("今日の学習おつかれさま。").count();
    }, "study queue did not advance after deletion");
    const settings = a.page.getByRole("region", { name: "学習設定" });
    await settings.locator("summary").click();
    await settings.getByLabel("1日の復習上限").fill("1");
    await settings.getByRole("button", { name: "設定を保存" }).click();
    await a.page.getByText(/分散で先送り .*上限 1 件/).waitFor();
    assert.equal(await a.page.getByRole("button", { name: "学習をはじめる" }).isDisabled(), true);
    await settings.getByLabel("1日の復習上限").fill("500");
    await settings.getByRole("button", { name: "設定を保存" }).click();
    await a.page.getByText(/分散で先送り .*上限 500 件/).waitFor();
    assert.equal(await a.page.getByRole("button", { name: "学習をはじめる" }).isEnabled(), true);
    const weakAt = new Date(Date.now() - 86400000 * 4).toISOString();
    const weakWord = { id: "weak-word", spelling: "weakcheck", normalizedSpelling: "weakcheck",
      tags: [], notes: [], relatedWords: [], createdAt: weakAt, updatedAt: weakAt,
      senses: [{ id: "weak-sense", meaning: "苦手確認", partOfSpeech: "noun", learning: {
        correctCount: 0, incorrectCount: 3, consecutiveCorrect: 0,
        events: [0, 1, 2].map(i => ({ id: "weak-" + i, senseId: "weak-sense", mode: "multiple-choice",
          correct: false, answeredAt: new Date(Date.now() - 86400000 * (4 - i)).toISOString(), deviceId: "test" }))
      } }] };
    await backupPanel.locator('input[type="file"]').setInputFiles({ name: "weak.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ format: "spin-word", schemaVersion: 3, words: [weakWord] })) });
    await backupPanel.getByLabel("内容を確認しました").check();
    await backupPanel.getByRole("button", { name: "確認して取り込む" }).click();
    const weak = a.page.getByRole("region", { name: "苦手単語集中モード" });
    await weak.locator("summary").click();
    await weak.getByText(/連続誤答 3 回/).waitFor();
    await weak.getByRole("button", { name: "苦手の復習をはじめる" }).click();
    await a.page.getByRole("button", { name: "答えを表示" }).click();
    await a.page.getByRole("button", { name: "覚えた" }).click();
    await weak.getByText(/今日の集中復習 0 件/).waitFor();
    const spelling = a.page.getByRole("region", { name: "スペル入力テスト" });
    await spelling.getByRole("button", { name: "スペルテストをはじめる" }).click();
    const answer = spelling.getByLabel("英単語を入力");
    assert.equal(await answer.getAttribute("autocapitalize"), "none");
    assert.equal(await answer.getAttribute("autocorrect"), "off");
    assert.equal(await answer.getAttribute("autocomplete"), "off");
    assert.equal(await answer.getAttribute("spellcheck"), "false");
    await spelling.getByRole("button", { name: "答え合わせ" }).click();
    await spelling.getByText("英単語を入力してください。").waitFor();
    await answer.fill("ねこ");
    await spelling.getByRole("button", { name: "答え合わせ" }).click();
    await spelling.getByText(/英字で入力してください/).waitFor();
    await answer.fill("zzzzzzzzzz");
    await spelling.getByRole("button", { name: "答え合わせ" }).click();
    await spelling.getByText("不正解です。", { exact: true }).waitFor();
    await spelling.getByText(/出題語の正解/).waitFor();
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    assert.ok([...tables.wordbook_changes.values()].some(row =>
      row.payload.word?.senses.some(sense => sense.learning.events?.some(event => event.mode === "spelling" && !event.correct))));
    await spelling.getByRole("button", { name: "終了する" }).click();
    await a.page.getByPlaceholder("例: create").fill("audiocheck");
    await a.page.getByRole("button", { name: "辞書を検索" }).click();
    await a.page.getByText("辞書サービスに接続できませんでした。").waitFor();
    await a.page.getByPlaceholder("例: 作る、創造する").fill("音声確認");
    await a.page.getByPlaceholder("辞書から取得", { exact: true }).fill("https://example.com/audio.mp3");
    await a.page.getByRole("button", { name: /単語帳に追加/ }).click();
    await a.page.getByRole("button", { name: "audiocheckの詳細を開く" }).click();
    await a.page.evaluate(() => {
      window.audioCalls = [];
      window.Audio = class {
        constructor(src) { this.src = src; this.playbackRate = 1; }
        play() { window.audioCalls.push({ src: this.src, rate: this.playbackRate }); return Promise.resolve(); }
        pause() {}
      };
      window.speechSynthesis.speak = speech => { window.audioCalls.push({ text: speech.text, rate: speech.rate }); };
      window.speechSynthesis.cancel = () => {};
    });
    const audioDialog = a.page.getByRole("dialog");
    await audioDialog.getByLabel("速度").selectOption("0.75");
    await audioDialog.getByRole("button", { name: "audiocheckの発音を再生" }).click();
    assert.equal(await a.page.evaluate(() => window.audioCalls[0].rate), 0.75);
    await audioDialog.getByRole("button", { name: "audiocheckの発音を停止" }).click();
    await audioDialog.getByRole("button", { name: "端末の読み上げ" }).click();
    assert.equal(await a.page.evaluate(() => window.audioCalls[1].rate), 0.75);
    await audioDialog.getByRole("button", { name: "audiocheckの発音を停止" }).click();
    await audioDialog.getByRole("button", { name: "閉じる" }).last().click();
    const listeningWords = ["猫", "犬", "鳥", "魚"].map((meaning, i) => ({
      id: "listen-" + i, spelling: ["cat", "dog", "bird", "fish"][i],
      normalizedSpelling: ["cat", "dog", "bird", "fish"][i], tags: [], notes: [], relatedWords: [],
      createdAt: weakAt, updatedAt: weakAt, senses: [{ id: "listen-s" + i, meaning, partOfSpeech: "noun",
        learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }]
    }));
    await backupPanel.locator('input[type="file"]').setInputFiles({ name: "listen.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ format: "spin-word", schemaVersion: 3, words: listeningWords })) });
    await backupPanel.getByLabel("内容を確認しました").check();
    await backupPanel.getByRole("button", { name: "確認して取り込む" }).click();
    await a.page.evaluate(() => { window.speechSynthesis.speak = speech => speech.onstart?.(new Event("start")); });
    const listening = a.page.getByRole("region", { name: "リスニングクイズ" });
    await listening.getByRole("button", { name: "リスニングをはじめる →" }).click();
    assert.equal(await listening.locator(".quiz-options button").first().isDisabled(), true);
    await listening.getByRole("button", { name: "音声を再生" }).click();
    await listening.locator(".quiz-options button").first().click();
    await listening.getByRole("status").waitFor();
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    assert.ok([...tables.wordbook_changes.values()].some(row =>
      row.payload.word?.senses.some(sense => sense.learning.events?.some(event => event.mode === "listening"))));
    await listening.getByRole("button", { name: "終了する" }).click();
    const clozeWord = { id: "cloze-w", spelling: "gently", normalizedSpelling: "gently", tags: [], notes: [],
      relatedWords: [], createdAt: weakAt, updatedAt: weakAt,
      senses: [{ id: "cloze-s", partOfSpeech: "adverb", meaning: "優しく", example: "Speak gently to her.",
        learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }] };
    await backupPanel.locator('input[type="file"]').setInputFiles({ name: "cloze.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ format: "spin-word", schemaVersion: 3, words: [clozeWord] })) });
    await backupPanel.getByLabel("内容を確認しました").check();
    await backupPanel.getByRole("button", { name: "確認して取り込む" }).click();
    const cloze = a.page.getByRole("region", { name: "例文穴埋めクイズ" });
    await cloze.getByRole("button", { name: "穴埋めをはじめる →" }).click();
    await cloze.getByLabel("空欄の英単語").fill("ＧＥＮＴＬＹ");
    await cloze.getByRole("button", { name: "答え合わせ" }).click();
    await cloze.getByText("Speak gently to her.").waitFor();
    await a.page.getByText("同期完了", { exact: true }).waitFor();
    assert.ok([...tables.wordbook_changes.values()].some(row =>
      row.payload.word?.senses.some(sense => sense.learning.events?.some(event => event.mode === "cloze" && event.correct))));
    await cloze.getByRole("button", { name: "終了する" }).click();
    const compareWords = ["quicklyone", "quicklytwo"].map((spelling, i) => ({
      id: "compare-" + i, spelling, normalizedSpelling: spelling, tags: [], notes: [],
      relatedWords: i === 0 ? [{ id: "compare-link", wordId: "compare-1", type: "synonym" }] : [],
      createdAt: weakAt, updatedAt: weakAt, senses: [{ id: "compare-s" + i, meaning: "速く",
        partOfSpeech: "adverb", learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }]
    }));
    await backupPanel.locator('input[type="file"]').setInputFiles({ name: "compare.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ format: "spin-word", schemaVersion: 4, words: compareWords })) });
    await backupPanel.getByLabel("内容を確認しました").check();
    await backupPanel.getByRole("button", { name: "確認して取り込む" }).click();
    await a.page.getByRole("button", { name: "quicklyoneの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "類語を比較" }).click();
    const comparison = a.page.getByRole("dialog", { name: "類語の比較" });
    await comparison.getByRole("button", { name: "メモを編集" }).first().click();
    await comparison.getByLabel("使い分けメモ").fill("比較メモ確認");
    await comparison.getByRole("button", { name: "保存" }).click();
    await comparison.getByText(/比較メモ確認/).waitFor();
    await comparison.getByRole("button", { name: "比較を閉じる" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    await a.page.getByRole("button", { name: "quicklyoneの詳細を開く" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "☆ お気に入りに追加" }).click();
    await a.page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
    await a.page.getByLabel("お気に入り一覧").check();
    await a.page.getByRole("button", { name: "quicklyoneの詳細を開く" }).waitFor();
    assert.equal(await a.page.locator(".word-card").count(), 1);
    await a.page.getByLabel("お気に入り一覧").uncheck();
    if (!await settings.locator("details").evaluate(el => el.open)) await settings.locator("summary").click();
    await settings.locator(".display-settings select").nth(0).selectOption("dark");
    await settings.locator(".display-settings select").nth(1).selectOption("extra");
    await a.page.locator('html[data-appearance="dark"][data-text-size="extra"]').waitFor();
    await a.page.reload();
    await a.page.locator('html[data-appearance="dark"][data-text-size="extra"]').waitFor();
    for (const viewport of [{ width: 834, height: 1194 }, { width: 1194, height: 834 }]) {
      await a.page.setViewportSize(viewport);
      const size = await a.page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
      assert.ok(size.scroll <= size.width + 1, JSON.stringify(size));
    }
    await a.page.setViewportSize({ width: 1024, height: 768 });
    if (!await settings.locator("details").evaluate(el => el.open)) await settings.locator("summary").click();
    await settings.locator(".display-settings select").nth(0).selectOption("system");
    await settings.locator(".display-settings select").nth(1).selectOption("normal");
    const ipad = await device({ width: 834, height: 1194 }, true);
    const landscape = await device({ width: 1194, height: 834 }, true);
    const phone = await device({ width: 390, height: 844 }, true);
    for (const viewport of [{ width: 834, height: 1194 }, { width: 1194, height: 834 }, { width: 768, height: 1024 }]) {
      await ipad.page.setViewportSize(viewport);
      await ipad.page.getByRole("heading", { name: "マイ単語帳" }).waitFor();
      await ipad.page.getByPlaceholder("単語・意味・例文・タグを検索").fill("test");
      await ipad.page.getByPlaceholder("単語・意味・例文・タグを検索").fill("");
      const layout = await ipad.page.evaluate(() => ({ width: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth, visual: window.visualViewport?.height }));
      assert.ok(layout.content <= layout.width + 1, JSON.stringify(layout));
    }
    for (const page of [a.page, b.page, ipad.page, landscape.page, phone.page]) {
      const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth }));
      assert.ok(dimensions.content <= dimensions.width + 1, JSON.stringify(dimensions));
    }
    assert.deepEqual(errors, []);
    console.log("PASS browser flows, two devices, offline retry, print PDF, downloads and iPad widths");
  } catch (e) {
    console.error(logs.slice(-5000)); throw e;
  } finally {
    if (browser) await browser.close();
    child.kill("SIGTERM"); server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
