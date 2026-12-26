"use client";

import { useState } from "react";
import { trashEntries } from "@/lib/trash";
import type { SyncTombstone } from "@/lib/sync";

export default function TrashPanel({ tombstones, onAction }: {
  tombstones: SyncTombstone[];
  onAction: (entry: SyncTombstone, state: "restored" | "purged") => void;
}) {
  const entries = trashEntries(tombstones);
  const [confirm, setConfirm] = useState<string | null>(null);
  return <section className="register-section" aria-labelledby="trash-title">
    <div className="section-heading"><div><p className="eyebrow">TRASH</p><h2 id="trash-title">ゴミ箱</h2></div></div>
    <details><summary>削除した項目（{entries.length} 件）</summary>
      {!entries.length && <p className="study-hint">ゴミ箱は空です。</p>}
      {entries.map(entry => {
        const key = entry.entity + ":" + entry.entityId;
        const sense = entry.entity === "sense" ? entry.snapshot?.senses.find(item => item.id === entry.entityId) : undefined;
        return <article className="detail-sense" key={key}>
          <h3>{entry.snapshot?.spelling ?? entry.wordId} {sense ? "· " + sense.meaning : ""}</h3>
          <p className="study-hint">{entry.entity === "word" ? "単語" : "意味"} · {new Date(entry.deletedAt).toLocaleString("ja-JP")}</p>
          <div className="detail-actions">
            <button disabled={!entry.snapshot} onClick={() => { onAction(entry, "restored"); setConfirm(null); }}>復元</button>
            {confirm === key ? <><button className="delete-button" onClick={() => { onAction(entry, "purged"); setConfirm(null); }}>完全に削除する</button>
              <button onClick={() => setConfirm(null)}>キャンセル</button></> :
              <button className="delete-button" onClick={() => setConfirm(key)}>完全に削除</button>}
          </div>
        </article>;
      })}
    </details>
  </section>;
}
