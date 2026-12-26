import type { Word } from "@/lib/types";
import { learningBadges } from "@/lib/achievements";

export default function LearningBadges({ words, archived }: { words: Word[]; archived: Word[] }) {
  const badges = learningBadges(words, archived);
  const count = badges.filter(badge => badge.earnedAt).length;
  return <section className="study-section" aria-labelledby="badges-title">
    <div className="section-heading"><div><p className="eyebrow">LEARNING BADGES</p><h2 id="badges-title">バッジと達成記録</h2></div><strong>{count} / {badges.length}</strong></div>
    <p className="study-hint">回答回数と連続学習日数を記録します。日付は日本時間で集計します。</p>
    <div className="badge-grid">{badges.map(badge => <article key={badge.id} className={`learning-badge ${badge.earnedAt ? "earned" : ""}`}>
      <span className="badge-status">{badge.earnedAt ? "獲得済み" : "未獲得"}</span>
      <h3>{badge.name}</h3><p>{badge.condition}</p>
      {badge.earnedAt ? <small>初回達成 {new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium" }).format(new Date(badge.earnedAt))}</small> :
        <small>進捗 {badge.progress} / {badge.target} {badge.kind === "days" ? "日" : "回"}</small>}
    </article>)}</div>
    <p className="study-hint">保存済みの回答履歴から達成記録を算出します。履歴の完全削除により記録が変わる場合があります。</p>
  </section>;
}
