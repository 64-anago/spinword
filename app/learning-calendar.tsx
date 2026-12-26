"use client";

import { useMemo, useState } from "react";
import type { Word } from "@/lib/types";
import { calendarEntries, calendarMonth } from "@/lib/learning-calendar";
import type { ReviewPlan } from "@/lib/review-plan";

export default function LearningCalendar({ words, archived, plan, today, onOpen }: {
  words: Word[]; archived: Word[]; plan: ReviewPlan; today: string; onOpen: (id: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(today);
  const days = calendarMonth(today, offset);
  const entries = useMemo(() => calendarEntries(words, plan, archived), [words, plan, archived]);
  const detail = entries.get(selected);
  const weekday = new Date(days[0] + "T12:00:00").getDay();
  function moveMonth(direction: number) {
    const next = offset + direction;
    setOffset(next);
    setSelected(calendarMonth(today, next)[0]);
  }
  const byId = new Map([...archived, ...words].map(w => [w.id, w]));
  function label(wordId: string, senseId: string) {
    const word = byId.get(wordId);
    return word ? word.spelling + " · " + (word.senses.find(s => s.id === senseId)?.meaning || "未登録") : "削除された単語";
  }
  return <section className="study-section" aria-labelledby="calendar-title">
    <div className="section-heading"><div><p className="eyebrow">LEARNING CALENDAR</p><h2 id="calendar-title">学習カレンダー</h2></div></div>
    <div className="calendar-nav">
      <button onClick={() => moveMonth(-1)}>前の月</button>
      <strong>{days[0].slice(0, 7)}</strong>
      <button onClick={() => moveMonth(1)}>次の月</button>
      <button onClick={() => { setOffset(0); setSelected(today); }}>今日</button>
    </div>
    <div className="calendar-grid">
      {["日", "月", "火", "水", "木", "金", "土"].map(day => <span key={day}>{day}</span>)}
      {Array.from({ length: weekday }, (_, i) => <span key={"blank" + i} aria-hidden="true" />)}
      {days.map(day => {
      const data = entries.get(day);
      return <button key={day} type="button" aria-pressed={selected === day} onClick={() => setSelected(day)}>
        <strong>{Number(day.slice(-2))}{day === today ? " 今日" : ""}</strong>
        <span>予定 {data?.planned.length ?? 0}</span><span>回答 {data?.answers.length ?? 0}</span>
      </button>;
    })}</div>
    <div className="detail-block" aria-live="polite">
      <h3>{selected} の学習</h3>
      <h4>復習予定（{detail?.planned.length ?? 0} 件）</h4>
      {detail?.planned.length ? <ul>{detail.planned.map(ref => <li key={ref.senseId}>
        <button className="quiet-button" onClick={() => onOpen(ref.wordId)}>{label(ref.wordId, ref.senseId)}</button>
      </li>)}</ul> : <p>予定はありません。</p>}
      <h4>回答実績（{detail?.answers.length ?? 0} 件）</h4>
      {detail?.answers.length ? <ul>{detail.answers.map(a => <li key={a.senseId + ":" + a.id}>
        {new Date(a.answeredAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })} ·
        {" "}{label(a.wordId, a.senseId)} · {a.correct ? "正解" : "不正解"} · {a.mode}
      </li>)}</ul> : <p>回答記録はありません。</p>}
    </div>
    <p className="study-hint">予定は現在の復習計画、実績は回答ログに基づきます。日付は端末の現地時間です。</p>
  </section>;
}
