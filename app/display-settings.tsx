"use client";

import { useEffect, useState } from "react";
import { applyDisplay, defaultDisplaySettings, displayKey, parseDisplaySettings, type DisplaySettings } from "@/lib/display-settings";

export default function DisplaySettingsPanel() {
  const [settings, setSettings] = useState(defaultDisplaySettings);
  const [message, setMessage] = useState("");
  useEffect(() => {
    function restore() {
      try {
        const next = parseDisplaySettings(localStorage.getItem(displayKey));
        setSettings(next); applyDisplay(next);
      } catch { applyDisplay(defaultDisplaySettings); }
    }
    restore();
    window.addEventListener("storage", restore);
    return () => window.removeEventListener("storage", restore);
  }, []);
  function change(next: DisplaySettings) {
    setSettings(next); applyDisplay(next);
    try { localStorage.setItem(displayKey, JSON.stringify(next)); setMessage("表示設定を保存しました。"); }
    catch { setMessage("この端末に設定を保存できませんでした。"); }
  }
  return <fieldset className="display-settings">
    <legend>表示設定</legend>
    <label className="field"><span>配色</span><select value={settings.appearance}
      onChange={e => change({ ...settings, appearance: e.target.value as DisplaySettings["appearance"] })}>
      <option value="light">ライト</option><option value="dark">ダーク</option><option value="system">端末の設定に合わせる</option>
    </select></label>
    <label className="field"><span>文字サイズ</span><select value={settings.textSize}
      onChange={e => change({ ...settings, textSize: e.target.value as DisplaySettings["textSize"] })}>
      <option value="normal">標準</option><option value="large">大</option><option value="extra">特大</option>
    </select></label>
    {message && <p role="status">{message}</p>}
  </fieldset>;
}
