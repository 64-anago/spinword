"use client";

import { useState } from "react";
import type { Word } from "@/lib/types";
import { comparisonGroup } from "@/lib/comparison";

export default function ComparisonPanel({ words, rootId, onClose, onSave }: {
  words: Word[];
  rootId: string;
  onClose: () => void;
  onSave: (wordId: string, senseId: string, note: string) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const group = comparisonGroup(words, rootId);
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="detail-modal comparison-modal" role="dialog" aria-modal="true" aria-labelledby="comparison-title">
      <button className="modal-close" onClick={onClose} aria-label="比較を閉じる">×</button>
      <p className="eyebrow">SYNONYM COMPARISON</p><h2 id="comparison-title">類語の比較</h2>
      <p className="study-hint">意味ごとに品詞・例文・使い分けメモを確認できます。</p>
      <div className="comparison-grid">{group.map(word => <article className="detail-sense" key={word.id}>
        <h3>{word.spelling}</h3>
        {word.senses.length ? word.senses.map((sense, index) => <div className="detail-block" key={sense.id}>
          <p className="detail-label">意味 {index + 1}</p>
          <p>意味　{ sense.meaning || "未登録" }</p>
          <p>品詞　{sense.partOfSpeech === "other" ? "未登録" : sense.partOfSpeech}</p>
          <p>例文　{sense.example || "未登録"}</p>
          {editing === sense.id ? <form onSubmit={e => { e.preventDefault(); onSave(word.id, sense.id, note.trim()); setEditing(null); }}>
            <label className="field"><span>使い分けメモ</span><textarea value={note} onChange={e => setNote(e.target.value)} /></label>
            <button type="submit">保存</button> <button type="button" onClick={() => setEditing(null)}>キャンセル</button>
          </form> : <>
            <p>使い分けメモ　{sense.comparisonNote || "未登録"}</p>
            <button className="quiet-button" onClick={() => { setEditing(sense.id); setNote(sense.comparisonNote ?? ""); }}>メモを編集</button>
          </>}
        </div>) : <p>意味　未登録</p>}
      </article>)}</div>
    </section>
  </div>;
}
