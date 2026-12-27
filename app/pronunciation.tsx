import type { ReactNode } from "react";

/**
 * 発音記号を表示する。保存されているIPA（ˈ・ˌ）はそのままにして、
 * アクセント記号は直後の文字の上に置く（表示だけの変更）。
 */
export function Pronunciation({ value }: { value: string }) {
  const nodes: ReactNode[] = [];
  let mark: string | null = null;
  for (const char of Array.from(value)) {
    if (char === "ˈ" || char === "ˌ") { mark = char; continue; }
    if (mark) {
      nodes.push(<span className={mark === "ˈ" ? "stress" : "stress stress-secondary"} data-mark={mark} key={nodes.length}>{char}</span>);
      mark = null;
    } else {
      nodes.push(char);
    }
  }
  return <span className="ipa" lang="en">{nodes}</span>;
}
