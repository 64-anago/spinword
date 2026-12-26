"use client";

import { useEffect, useRef, useState } from "react";
import { applyDisplay, defaultDisplaySettings, displayKey, parseDisplaySettings, type DisplaySettings } from "@/lib/display-settings";

const themes = [
  { id: "classic", label: "現行", description: "落ち着いたグリーン" },
  { id: "ink", label: "スプラトゥーン3風", description: "ネオンカラーとインク模様" },
  { id: "raiders", label: "スプラトゥーンレイダース風", description: "島の探索をイメージした色合い" },
  { id: "voxel", label: "Minecraft風", description: "ブロックとピクセルの質感" },
] as const;
type Theme = typeof themes[number]["id"];
const storageKey = "spin-word:theme";

function validTheme(value: string | null): value is Theme {
  return themes.some((theme) => theme.id === value);
}

export default function ThemePicker() {
  const [theme, setTheme] = useState<Theme>("classic");
  const [appearance, setAppearance] = useState<DisplaySettings["appearance"]>("system");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function restore() {
      try {
        const saved = localStorage.getItem(storageKey);
        const next = validTheme(saved) ? saved : "classic";
        setTheme(next);
        document.documentElement.dataset.theme = next;
      } catch { /* The default theme remains available without storage. */ }
      try {
        const display = parseDisplaySettings(localStorage.getItem(displayKey));
        setAppearance(display.appearance);
        applyDisplay(display);
      } catch { applyDisplay(defaultDisplaySettings); }
    }
    restore();
    function storage(event: StorageEvent) {
      if (event.key === storageKey || event.key === displayKey || event.key === null) restore();
    }
    window.addEventListener("storage", storage);
    return () => window.removeEventListener("storage", storage);
  }, []);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function choose(next: Theme) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(storageKey, next); } catch { /* Selection still applies for this visit. */ }
    setOpen(false);
    trigger.current?.focus();
  }

  function chooseAppearance(next: DisplaySettings["appearance"]) {
    setAppearance(next);
    const display = parseDisplaySettings(localStorage.getItem(displayKey));
    const nextDisplay = { ...display, appearance: next };
    applyDisplay(nextDisplay);
    try { localStorage.setItem(displayKey, JSON.stringify(nextDisplay)); } catch { /* Selection still applies for this visit. */ }
  }

  const appearances: { id: DisplaySettings["appearance"]; label: string; icon: string }[] = [
    { id: "light", label: "ライト", icon: "☀" },
    { id: "dark", label: "ダーク", icon: "☾" },
    { id: "system", label: "システムに合わせる", icon: "◐" },
  ];

  return <div className="theme-picker" ref={root}>
    <button className="brand-mark theme-trigger" ref={trigger} type="button" aria-label="デザインを変更"
      aria-expanded={open} aria-controls="theme-options" onClick={() => setOpen(!open)}>S</button>
    {open && <div className="theme-options" id="theme-options" role="group" aria-label="デザインの選択">
      <p className="theme-options-title">配色</p>
      <div className="appearance-options">
        {appearances.map(item => <button type="button" key={item.id}
          className="appearance-option" aria-pressed={appearance === item.id} onClick={() => chooseAppearance(item.id)}>
          <span aria-hidden="true">{item.icon}</span>{item.label}
        </button>)}
      </div>
      <p className="theme-options-title">デザインを選択</p>
      {themes.map((item, index) => <button type="button" key={item.id} className={`theme-option theme-option-${item.id}`}
        aria-pressed={theme === item.id} onClick={() => choose(item.id)}>
        <span className="theme-swatch" aria-hidden="true" />
        <span><strong>{index + 1}. {item.label}</strong><small>{item.description}</small></span>
        <span className="theme-check" aria-hidden="true">{theme === item.id ? "✓" : ""}</span>
      </button>)}
    </div>}
  </div>;
}
