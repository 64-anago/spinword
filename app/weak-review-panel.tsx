"use client";

import type { WeakCandidate } from "@/lib/weak-review";

export default function WeakReviewPanel({ candidates, available, onStart, onNormal }: {
  candidates: WeakCandidate[];
  available: number;
  onStart: () => void;
  onNormal: () => void;
}) {
  return <section className="study-section" aria-labelledby="weak-review-title">
    <div className="section-heading"><div><p className="eyebrow">FOCUSED PRACTICE</p><h2 id="weak-review-title">苦手単語集中モード</h2></div></div>
    <p className="study-hint">苦手候補 {candidates.length} 件 · 今日の集中復習 {available} 件</p>
    {candidates.length ? <>
      <details><summary>候補と判定理由を見る</summary>
        <ul>{candidates.map(candidate => <li key={candidate.wordId + ":" + candidate.senseId}>
          <strong>{candidate.spelling}</strong> · {candidate.meaning} — {candidate.reasons.join(" / ")}
        </li>)}</ul>
      </details>
      {available ? <button className="study-start" onClick={onStart}>苦手の復習をはじめる <span>→</span></button>
        : <p className="study-hint">今日の復習上限に達したか、候補を今日すでに復習しています。</p>}
    </> : <p className="study-hint">苦手候補はまだありません。履歴が少ない場合は通常の復習を続けてください。</p>}
    <button className="quiet-button" onClick={onNormal}>通常の復習へ</button>
  </section>;
}
