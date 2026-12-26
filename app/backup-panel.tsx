"use client";

import { useMemo, useRef, useState } from "react";
import { exportBackup, planImport, readBackup, type ImportPlan, type ImportResult } from "@/lib/backup";
import { importTrash } from "@/lib/trash";
import type { SyncTombstone } from "@/lib/sync";
import type { Word } from "@/lib/types";

export default function BackupPanel({ words, tombstones, onImport }: {
  words: Word[];
  tombstones: SyncTombstone[];
  onImport: (expected: Word[], next: Word[], trash: SyncTombstone[]) => boolean;
}) {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [filename, setFilename] = useState("");
  const [message, setMessage] = useState("");
  const [confirmedPlan, setConfirmedPlan] = useState<ImportPlan | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const readId = useRef(0);
  const plan = useMemo(() => result && !result.fatal ? planImport(words, result.words) : null, [words, result]);
  const confirmed = !!plan && confirmedPlan === plan;

  function download(format: "json" | "csv") {
    const content = exportBackup(words, format, tombstones);
    const blob = new Blob([content], { type: format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `spin-word-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(`${format.toUpperCase()}のダウンロードを開始しました。`);
  }

  async function selectFile(file?: File) {
    const id = ++readId.current;
    setResult(null); setConfirmedPlan(null); setMessage("");
    setFilename(file?.name ?? "");
    if (!file) return;
    const format = file.name.toLowerCase().endsWith(".json") ? "json" : file.name.toLowerCase().endsWith(".csv") ? "csv" : null;
    if (!format) { setMessage("JSONまたはCSVファイルを選択してください。"); return; }
    if (file.size > 10 * 1024 * 1024) { setMessage("10 MB以下のファイルを選択してください。"); return; }
    try {
      const text = await file.text();
      if (id === readId.current) setResult(readBackup(text, format));
    } catch {
      if (id === readId.current) setMessage("ファイルを読み込めませんでした。");
    }
  }

  function apply() {
    if (!plan || !confirmed || !result) return;
    const trash = importTrash(result.tombstones ?? [], result.words, plan.words, tombstones);
    if (!onImport(words, plan.words, trash)) {
      setConfirmedPlan(null);
      setMessage("単語帳が更新されました。内容を確認してから再度実行してください。");
      return;
    }
    ++readId.current;
    setResult(null); setFilename(""); setConfirmedPlan(null);
    if (inputRef.current) inputRef.current.value = "";
    setMessage(`${plan.added}語を追加し、${plan.merged}件の重複を統合しました。保存処理に反映されます。`);
  }

  const issues = [...(result?.issues ?? []), ...(plan?.issues ?? [])];
  return <section className="register-section backup-section" aria-labelledby="backup-title">
    <div className="section-heading"><div><p className="eyebrow">BACKUP &amp; TRANSFER</p><h2 id="backup-title">バックアップとデータ移行</h2></div></div>
    <p className="study-hint">単語、意味、タグ、関連語、学習履歴をファイルに保存できます。</p>
    <div className="test-actions"><button className="study-start" onClick={() => download("json")}>JSONを出力</button>
      <button className="study-start" onClick={() => download("csv")}>CSVを出力</button></div>
    <label className="field"><span>取り込むファイル</span><input ref={inputRef} type="file" accept=".json,.csv,application/json,text/csv" onChange={(event) => void selectFile(event.target.files?.[0])} /></label>
    {result && <div className="backup-preview">
      <h3 className="test-subheading">取り込み内容の確認</h3>
      <p>{filename}</p>
      {!result.fatal && plan && <p>新規 {plan.added} 語 · 重複 {plan.merged} 件 · 重複する意味の省略 {plan.skippedSenses} 件</p>}
      {Boolean(result.tombstones?.length) && <p>ゴミ箱 {result.tombstones!.length} 件</p>}
      {issues.length > 0 && <details open><summary>検出した問題・重複（{issues.length}件）</summary>
        <ul>{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul></details>}
      {plan && (result.words.length > 0 || Boolean(result.tombstones?.length)) && <>
        <details><summary>取り込み対象の単語</summary><ul>{result.words.map((word, index) => <li key={index}>{word.spelling} — {word.senses.map((sense) => sense.meaning || "意味未登録").join(" ／ ")}</li>)}</ul></details>
        <p className="study-hint">既存の意味は保持し、新しい意味、タグ、メモ、関連語を追加します。問題のある項目は省略されます。</p>
        <label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmedPlan(event.target.checked ? plan : null)} /> 内容を確認しました</label>
        <button className="study-start" disabled={!confirmed} onClick={apply}>確認して取り込む</button>
      </>}
      {((!result.words.length && !result.tombstones?.length) || result.fatal) && <p>取り込める単語がありません。</p>}
    </div>}
    {message && <p className="study-hint" role="status">{message}</p>}
  </section>;
}
