const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");

// Run against a production build with NEXT_PUBLIC_SUPABASE_URL configured.
require("@next/env").loadEnvConfig(process.cwd(), false);
(async () => {
  const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
  const exp = Math.floor(Date.now() / 1000) + 86400;
  const token = [
    Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url"),
    Buffer.from(JSON.stringify({ sub: "11111111-1111-4111-8111-111111111111", exp, aud: "authenticated" })).toString("base64url"),
    "test"
  ].join(".");
  const session = { access_token: token, refresh_token: "test", expires_at: exp, expires_in: 86400, token_type: "bearer",
    user: { id: "11111111-1111-4111-8111-111111111111", email: "test@example.com", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} } };
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined) });
  try {
    const context = await browser.newContext();
    await context.addInitScript(({ key, session }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(session));
    }, { key: `sb-${host}-auth-token`, session });
    let writes = 0;
    await context.route("**/rest/v1/**", route => {
      const write = route.request().method() === "POST";
      if (write) writes++;
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: write ? "null" : "[]" });
    });
    const page = await context.newPage();
    await page.goto(process.env.PWA_TEST_URL || "http://localhost:3187");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.getByRole("tab", { name: "登録" }).click();
    await page.getByRole("button", { name: /単語帳に追加/ }).waitFor();
    await context.setOffline(true);
    await page.reload();
    await page.getByText("オフライン・変更は端末に保存されます", { exact: false }).waitFor();
    await page.getByRole("tab", { name: "登録" }).click();
    await page.getByPlaceholder("例: create").fill("offlineword");
    await page.getByPlaceholder("例: 作る、創造する").fill("オフラインの単語");
    await page.locator("form.word-form select").first().selectOption("verb");
    await page.getByRole("button", { name: /単語帳に追加/ }).click();
    await page.getByRole("tab", { name: "単語帳" }).click();
    await page.getByRole("button", { name: "offlinewordの詳細を開く" }).waitFor();
    await page.reload();
    await page.getByRole("tab", { name: "単語帳" }).click();
    await page.getByRole("button", { name: "offlinewordの詳細を開く" }).waitFor();
    await context.setOffline(false);
    await page.waitForFunction(() => !document.body.innerText.includes("オフライン・変更は端末に保存されます"));
    for (let i = 0; i < 40 && !writes; i++) await new Promise(r => setTimeout(r, 250));
    assert.ok(writes > 0, "Pending changes should be sent after reconnecting");
    console.log("PWA: offline reload, addition, persistence and reconnection passed");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
