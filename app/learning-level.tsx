import { learningExperience } from "@/lib/experience";
import type { Word } from "@/lib/types";

export default function LearningLevel({ words, archived }: { words: Word[]; archived: Word[] }) {
  const { xp, level, progress, remaining, goal } = learningExperience(words, archived);
  return <section className="learning-level" aria-labelledby="level-title">
    <div className="section-heading"><div><p className="eyebrow">LEARNING LEVEL</p><h2 id="level-title">学習レベル · Lv. {level}</h2></div><strong>{xp} XP</strong></div>
    <progress value={progress} max={goal} aria-label="次のレベルまでの進捗" />
    <p className="study-hint">次のレベルまで {remaining} XP · {progress} / {goal} XP</p>
    <details><summary>経験値のしくみ</summary>
      <p>カード・クイズ・スペル・リスニング・穴埋めの回答 1 回につき 10 XP。正誤にかかわらず加算し、100 XP ごとにレベルが上がります。類語クイズも 1 回として数えます。</p>
      <p>保存されている回答履歴から計算します。ゴミ箱内の履歴は含み、完全削除や履歴の削除で経験値が減る場合があります。</p>
    </details>
  </section>;
}
