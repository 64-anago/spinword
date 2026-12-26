export type DisplaySettings = { appearance: "light" | "dark" | "system"; textSize: "normal" | "large" | "extra" };
export const defaultDisplaySettings: DisplaySettings = { appearance: "system", textSize: "normal" };
export const displayKey = "spin-word:display:v1";
export function parseDisplaySettings(raw: string | null): DisplaySettings {
  try {
    const value = JSON.parse(raw ?? "null");
    return {
      appearance: ["light", "dark", "system"].includes(value?.appearance) ? value.appearance : "system",
      textSize: ["normal", "large", "extra"].includes(value?.textSize) ? value.textSize : "normal",
    };
  } catch { return { ...defaultDisplaySettings }; }
}
export function applyDisplay(settings: DisplaySettings) {
  const root = document.documentElement;
  root.dataset.appearance = settings.appearance;
  root.dataset.textSize = settings.textSize;
}
