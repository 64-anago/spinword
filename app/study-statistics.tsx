"use client";

import { useMemo, useState } from "react";
import type { Word } from "@/lib/types";
import { studyStatistics, type StatisticsMode } from "@/lib/study-statistics";

const modes: Array<[StatisticsMode | "all", string]> = [
  ["all", "すべて"], ["card", "カード"], ["multiple-choice", "4択"], ["synonym", "類語"],
  ["spelling", "スペル"], ["listening", "リスニング"], ["cloze", "穴埋め"],
];

export default function StudyStatistics({ words, archived, today }: { words: Word[]; archived: Word[]; today: string }) {
  const [range, setRange] = useState(7);
  const [mode, setMode] = useState<StatisticsMode | "all">("all");
  const days = useMemo(() => studyStatistics(words, archived, range, mode, today), [words, archived, range, mode, today]);
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const correct = days.reduce((sum, day) => sum + day.correct, 0);
  const max = Math.max(1, ...days.map(day => day.count));
  return <section className="study-section" aria-labelledby="statistics-title">
    <div className="section-heading"><div><p className="eyebrow">STUDY STATISTICS</p><h2 id="statistics-title">学習統計</h2></div></div>
    <div className="calendar-nav">
      <label>期間 <select value={range} onChange={e => setRange(Number(e.target.value))}>
        <option value={7}>直近7日</option><option value={30}>直近30日</option>
      </select></label>
      <label>学習種別 <select value={mode} onChange={e => setMode(e.target.value as StatisticsMode | "all")}>
        {modes.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </div>
    {!total ? <p role="status">この期間・種別の回答記録はありません。学習すると推移を確認できます。</p> : <>
      <p>回答 {total} 件 · 正答率 {(correct / total * 100).toFixed(1)}%</p>
      <figure className="statistics-figure">
        <figcaption>日別回答数</figcaption>
        <svg viewBox="0 0 700 160" role="img" aria-label="日別回答数の棒グラフ">
          {days.map((day, i) => <rect key={day.date} x={i * 700 / range + 2} y={150 - day.count / max * 135}
            width={700 / range - 4} height={day.count / max * 135} fill="var(--green,#397965)">
            <title>{day.date}：{day.count} 件</title>
          </rect>)}
        </svg>
      </figure>
      <figure className="statistics-figure">
        <figcaption>日別正答率（0〜100%）</figcaption>
        <svg viewBox="0 0 700 160" role="img" aria-label="日別正答率の推移">
          <path d="M 0 150 H 700 M 0 15 H 700" stroke="currentColor" opacity=".25" fill="none" />
          {days.map((day, i) => {
            if (day.accuracy === null) return null;
            const x = (i + .5) * 700 / range, y = 150 - day.accuracy * 1.35;
            const previous = days[i - 1];
            return <g key={day.date}>
              {previous?.accuracy != null && <line x1={(i - .5) * 700 / range} y1={150 - previous.accuracy * 1.35}
                x2={x} y2={y} stroke="var(--green,#397965)" strokeWidth="3" />}
              <circle cx={x} cy={y} r="4" fill="var(--green,#397965)"><title>{day.date}：{day.accuracy.toFixed(1)}%</title></circle>
            </g>;
          })}
        </svg>
      </figure>
      <p className="study-hint">{days[0].date} ～ {today} · 左から日付順</p>
      <details><summary>日別の数値を見る</summary><table className="statistics-table">
        <thead><tr><th>日付</th><th>回答数</th><th>正答率</th></tr></thead>
        <tbody>{days.map(day => <tr key={day.date}><td>{day.date}</td><td>{day.count}</td>
          <td>{day.accuracy === null ? "—" : day.accuracy.toFixed(1) + "%"}</td></tr>)}</tbody>
      </table></details>
    </>}
  </section>;
}
