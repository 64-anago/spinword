"use client";

import DisplaySettingsPanel from "./display-settings";
import { useEffect, useState } from "react";
import { defaultStudySettings, normalizeStudySettings, readStudySettings, saveStudySettings, type StudySettings as Settings } from "@/lib/study-settings";

export default function StudySettings({ onSave }: { onSave: (settings: Settings) => void }) {
  const [settings, setSettings] = useState<Settings>(defaultStudySettings);
  const [message, setMessage] = useState("");
  useEffect(() => { setSettings(readStudySettings()); }, []);
  const fields: { key: keyof Settings; label: string; min: number; max: number; step: number }[] = [
    { key: "trashRetentionDays", label: "ゴミ箱の保持日数", min: 1, max: 365, step: 1 },
    { key: "dailyReviewLimit", label: "1日の復習上限", min: 1, max: 500, step: 1 },
    { key: "audioRate", label: "音声速度", min: 0.5, max: 2, step: 0.1 },
    { key: "weakWindow", label: "苦手判定の直近回答数", min: 1, max: 50, step: 1 },
    { key: "weakAccuracy", label: "苦手判定の正答率（%）", min: 0, max: 100, step: 1 },
    { key: "weakStreak", label: "苦手判定の連続誤答数", min: 1, max: 50, step: 1 },
  ];
  return <section className="register-section" aria-labelledby="study-settings-title">
    <div className="section-heading"><div><p className="eyebrow">STUDY SETTINGS</p><h2 id="study-settings-title">学習設定</h2></div></div>
    <details><summary>設定を開く</summary>
      <DisplaySettingsPanel />
      <p className="study-hint">設定はこの端末に保存されます。復習上限はカード復習の予定に反映されます。音声速度と苦手判定は対応する学習機能で使用します。</p>
      <form onSubmit={event => {
        event.preventDefault();
        const next = normalizeStudySettings(settings);
        setSettings(next);
        const saved = saveStudySettings(next);
        if (saved) onSave(next);
        setMessage(saved ? "設定を保存しました。" : "設定を保存できませんでした。");
      }}>
        {fields.map(({ key, label, min, max, step }) => <label className="field" key={key}><span>{label}</span>
          <input type="number" required min={min} max={max} step={step} value={settings[key]}
            onChange={event => { setSettings(current => ({ ...current, [key]: event.target.valueAsNumber })); setMessage(""); }} />
        </label>)}
        <button className="study-start" type="submit">設定を保存</button>
      </form>
      {message && <p role="status">{message}</p>}
    </details>
  </section>;
}
