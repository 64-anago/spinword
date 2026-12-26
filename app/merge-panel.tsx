"use client";
import { useState } from "react";
import type { Word } from "@/lib/types";
import { duplicateGroups } from "@/lib/word-merge";

export default function MergePanel({ words, onMerge }: {
  words: Word[];
  onMerge: (target: Word, source: Word, choices: Record<string, string>) => void;
}) {
  const [targetId, setTargetId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const groups = duplicateGroups(words);
  const target = words.find(w => w.id === targetId);
  const source = words.find(w => w.id === sourceId);
  const overlaps = source?.senses.filter(s => target?.senses.some(t => t.partOfSpeech === s.partOfSpeech &&
    t.meaning.trim().toLowerCase() === s.meaning.trim().toLowerCase())) ?? [];
  return <section className="register-section" aria-labelledby="merge-title">
    <h2 id="merge-title">重複単語の統合</h2>
    {!groups.length && <p>重複する単語はありません。</p>}
    {groups.map(group => <details key={group[0].normalizedSpelling}>
      <summary>{group[0].spelling} · {group.length} 件</summary>
      {group.map(word => <div key={word.id}>
        <p>{word.spelling} · {word.senses.map(s => s.meaning || "未登録").join(" / ")}</p>
        <button onClick={() => { setTargetId(word.id); setSourceId(""); setChoices({}); }}>統合先に選ぶ</button>
      </div>)}
      {target && group.some(w => w.id === target.id) && <>
        <label>統合元 <select value={sourceId} onChange={e => { setSourceId(e.target.value); setChoices({}); }}>
          <option value="">選択してください</option>
          {group.filter(w => w.id !== targetId).map(w => <option key={w.id} value={w.id}>{w.spelling} · {w.senses.map(s => s.meaning).join(" / ")} · {w.id.slice(0, 6)}</option>)}
        </select></label>
        {overlaps.map(s => <label className="field" key={s.id}><span>{s.meaning}（{s.partOfSpeech}）の扱い</span>
          <select value={choices[s.id] ?? ""} onChange={e => setChoices(c => ({ ...c, [s.id]: e.target.value }))}>
            <option value="">確認してください</option>
            <option value="separate">別の意味として保持</option>
            {target.senses.filter(t => t.partOfSpeech === s.partOfSpeech && t.meaning.trim().toLowerCase() === s.meaning.trim().toLowerCase())
              .map(t => <option key={t.id} value={t.id}>統合先の意味 {target.senses.indexOf(t) + 1} に統合</option>)}
          </select></label>)}
        {source && <button disabled={overlaps.some(s => !choices[s.id])} onClick={() => {
          onMerge(target, source, choices);
          setTargetId(""); setSourceId(""); setChoices({});
        }}>確認して統合</button>}
      </>}
    </details>)}
  </section>;
}
