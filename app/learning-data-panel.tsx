"use client";

import { useState } from "react";

export default function LearningDataPanel({ count, onClear }: { count: number; onClear: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const close = () => { setConfirming(false); setConfirmation(""); };
  return <section className="register-section" aria-labelledby="learning-data-title">
    <div className="section-heading"><div><p className="eyebrow">LEARNING DATA</p><h2 id="learning-data-title">学習データの削除</h2></div></div>
    <details>
      <summary>回答履歴と復習進捗を削除</summary>
      <p>登録中の単語の回答履歴（{count} 件）と復習進捗を削除します。単語・意味・お気に入り・テスト用リストは残ります。ゴミ箱内の項目と手元のバックアップは対象外です。</p>
      <p>削除した履歴はこの画面から復元できません。同期が完了するまで他の端末に反映されない場合があります。</p>
      {!confirming ? <button type="button" className="delete-button" disabled={!count} onClick={() => setConfirming(true)}>削除へ進む</button> :
        <div className="detail-sense">
          <label className="field"><span>確認のため「削除」と入力してください</span><input value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" /></label>
          <div className="detail-actions"><button type="button" className="delete-button" disabled={confirmation !== "削除"} onClick={() => { onClear(); close(); }}>履歴を削除する</button>
            <button type="button" onClick={close}>キャンセル</button></div>
        </div>}
    </details>
  </section>;
}
