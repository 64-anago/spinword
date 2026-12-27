"use client";

import { Pronunciation } from "./pronunciation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/lib/supabase";
import { mergeTestLists, moveWord, type TestList, type TestListStore } from "@/lib/test-lists";
import { buildTestPlan, type TestPlan } from "@/lib/test-plan";
import { localDay } from "@/lib/review-plan";
import type { Word } from "@/lib/types";

type Fields = { pos: boolean; example: boolean; pronunciation: boolean };
type Direction = "en-ja" | "ja-en" | "both";
type Sheets = "questions" | "answers" | "both";
type PrintJob = { title: string; words: Word[]; fields: Fields; direction: Direction; sheets: Sheets };

function Sheet({ job, answer }: { job: PrintJob; answer: boolean }) {
  return <section className="paper-sheet">
    <h1>{job.title}</h1>
    <p className="paper-subtitle">{answer ? "解答用紙" : job.direction === "both" ? "学習用一覧" : "問題用紙"}</p>
    {!answer && <p className="paper-name">名前 __________________________　日付 ______________</p>}
    {job.words.map((word, index) => {
      const senses = word.senses.filter((sense) => sense.meaning.trim());
      const showEnglish = answer || job.direction !== "ja-en";
      const showJapanese = answer || job.direction !== "en-ja";
      return <article className="paper-entry" key={word.id}>
        <h2>{index + 1}.</h2>
        <div className="paper-entry-content">
          <p><strong>英単語　</strong>{showEnglish ? word.spelling : <span className="paper-blank" />}</p>
          <p><strong>日本語訳　</strong>{showJapanese ? senses.map((sense) => sense.meaning).join(" ／ ") : <span className="paper-blank" />}</p>
          {(job.fields.pos || job.fields.example || job.fields.pronunciation) && senses.map((sense, i) => <div className="paper-sense" key={sense.id}>
            {senses.length > 1 && <p>意味 {i + 1}</p>}
            {job.fields.pos && <p><strong>品詞　</strong>{sense.partOfSpeech}</p>}
            {job.fields.pronunciation && <p><strong>発音　</strong>{sense.pronunciation ? <Pronunciation value={sense.pronunciation} /> : "—"}</p>}
            {job.fields.example && <p><strong>例文　</strong>{sense.example || "—"}</p>}
          </div>)}
        </div>
      </article>;
    })}
  </section>;
}

export default function TestListPanel({ words, userId, online }: { words: Word[]; userId: string; online: boolean }) {
  const storageKey = `spin-word:test-lists:${userId}`;
  const storeRef = useRef<TestListStore>({ lists: [], pending: [] });
  const [store, setStore] = useState<TestListStore>(storeRef.current);
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [studyDays, setStudyDays] = useState<string[]>([]);
  const [dayInput, setDayInput] = useState("");
  const [startedAt, setStartedAt] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [dirty, setDirty] = useState(false);
  const [direction, setDirection] = useState<Direction>("en-ja");
  const [sheets, setSheets] = useState<Sheets>("both");
  const [fields, setFields] = useState<Fields>({ pos: false, example: false, pronunciation: false });
  const [job, setJob] = useState<PrintJob | null>(null);

  function persist(next: TestListStore): boolean {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      storeRef.current = next;
      setStore(next);
      return true;
    } catch {
      setStatus("端末に保存できませんでした。ブラウザーの保存容量を確認してください。");
      return false;
    }
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as TestListStore;
        if (!Array.isArray(saved.lists) || !Array.isArray(saved.pending)) throw new Error();
        storeRef.current = saved;
        setStore(saved);
      }
    } catch {
      setStatus("端末のリストを読み込めませんでした。");
    }
    setReady(true);
  }, [storageKey]);

  useEffect(() => {
    if (!ready || !online || !supabase) return;
    const client = supabase;
    let active = true;
    async function sync() {
      try {
        const pending = storeRef.current.pending;
        if (pending.length) {
          const { error } = await client!.from("wordbook_test_list_changes").upsert(
            pending.map((change) => ({ id: change.id, user_id: userId, payload: change.list, created_at: change.list.updatedAt })),
            { onConflict: "id" });
          if (error) throw error;
        }
        const remote: TestList[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await client!.from("wordbook_test_list_changes").select("payload")
            .eq("user_id", userId).order("id").range(offset, offset + 499);
          if (error) throw error;
          const rows = data ?? [];
          remote.push(...rows.map((row) => row.payload as TestList));
          if (rows.length < 500) break;
        }
        if (!active) return;
        const sent = new Set(pending.map((change) => change.id));
        const current = storeRef.current;
        if (persist({ lists: mergeTestLists(current.lists, remote), pending: current.pending.filter((change) => !sent.has(change.id)) })) {
          setStatus("リストを同期しました。");
        }
      } catch {
        if (active) setStatus("クラウド同期に失敗しました。端末内のリストは引き続き利用できます。");
      }
    }
    void sync();
    return () => { active = false; };
    // Revision changes only for local edits or a manual retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, online, revision, userId]);

  useEffect(() => {
    if (!job) return;
    let cancelled = false;
    const finish = () => setJob(null);
    window.addEventListener("afterprint", finish);
    void (async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (!cancelled) window.print();
    })();
    return () => { cancelled = true; window.removeEventListener("afterprint", finish); };
  }, [job]);

  const lists = store.lists.filter((list) => !list.deleted);
  const byId = new Map(words.map((word) => [word.id, word]));
  const missing = ids.filter((id) => !byId.get(id)?.senses.some((sense) => sense.meaning.trim()));
  const selectedWords = ids.flatMap((id) => byId.get(id) ? [byId.get(id)!] : []);
  const candidates = words.filter((word) => word.senses.some((sense) => sense.meaning.trim())
    && !ids.includes(word.id) && word.spelling.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  function discardAllowed() {
    return !dirty || window.confirm("保存していない変更を破棄しますか？");
  }
  function open(list?: TestList) {
    if (!discardAllowed()) return;
    setEditingId(list?.id ?? null);
    setName(list?.name ?? "");
    setExamDate(list?.plan?.examDate ?? "");
    setStudyDays(list?.plan?.studyDays ?? []);
    setStartedAt(list?.plan?.startedAt ?? "");
    setDayInput("");
    setIds(list?.wordIds ?? []);
    setSearch("");
    setDirty(false);
  }
  function changeList(list: TestList) {
    const change = { id: crypto.randomUUID(), list };
    const current = storeRef.current;
    if (!persist({ lists: mergeTestLists(current.lists, [list]), pending: [...current.pending, change] })) return false;
    setRevision((value) => value + 1);
    return true;
  }
  function save() {
    if (!name.trim() || !ids.length || missing.length) return;
    const plan: TestPlan | undefined = examDate ? { examDate, studyDays, startedAt: startedAt || new Date().toISOString() } : undefined;
    const list: TestList = { id: editingId ?? crypto.randomUUID(), name: name.trim(), wordIds: ids,
      plan, updatedAt: new Date().toISOString() };
    if (changeList(list)) {
      setEditingId(list.id);
      setStartedAt(plan?.startedAt ?? "");
      setDirty(false);
      setStatus("リストを端末に保存しました。");
    }
  }
  function remove() {
    const list = lists.find((item) => item.id === editingId);
    if (!list || !window.confirm("このリストを削除しますか？")) return;
    if (changeList({ ...list, deleted: true, updatedAt: new Date().toISOString() })) {
      setEditingId(null); setName(""); setIds([]); setExamDate(""); setStudyDays([]); setStartedAt(""); setDirty(false);
    }
  }
  function print() {
    if (!name.trim() || !ids.length || missing.length) return;
    setJob({ title: name.trim(), words: selectedWords, fields: { ...fields }, direction, sheets });
  }
  return <section className="register-section test-list-section" aria-labelledby="test-list-title">
    <div className="section-heading"><div><p className="eyebrow">TEST SHEETS</p><h2 id="test-list-title">定期テスト用リスト</h2></div></div>
    <label className="field"><span>保存済みリスト</span>
      <select value={editingId ?? ""} onChange={(event) => open(lists.find((list) => list.id === event.target.value))}>
        <option value="">新しいリスト</option>{lists.map((list) => <option value={list.id} key={list.id}>{list.name}</option>)}
      </select>
    </label>
    <label className="field"><span>リスト名</span><input value={name} onChange={(event) => { setName(event.target.value); setDirty(true); }} placeholder="例：12月 英語定期テスト" /></label>
    <label className="field"><span>単語を検索して追加</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="英単語を入力" /></label>
    <div className="test-candidates">{candidates.map((word) => <button type="button" key={word.id} onClick={() => { setIds([...ids, word.id]); setDirty(true); }}>{word.spelling} ＋</button>)}
      {!candidates.length && <p className="study-hint">追加できる単語がありません。</p>}</div>
    <h3 className="test-subheading">リストの順番</h3>
    <ol className="test-order">{ids.map((id, index) => <li key={id}>
      <span>{byId.get(id)?.spelling ?? "削除された単語"}</span>
      <div><button type="button" disabled={index === 0} aria-label="上へ移動" onClick={() => { setIds(moveWord(ids, index, -1)); setDirty(true); }}>↑</button>
        <button type="button" disabled={index === ids.length - 1} aria-label="下へ移動" onClick={() => { setIds(moveWord(ids, index, 1)); setDirty(true); }}>↓</button>
        <button type="button" onClick={() => { setIds(ids.filter((item) => item !== id)); setDirty(true); }}>削除</button></div>
    </li>)}</ol>
    {missing.length > 0 && <p role="status">意味が未登録または削除された単語をリストから取り除いてください。</p>}
    <div className="test-actions"><button className="study-start" disabled={!ready || !name.trim() || !ids.length || !!missing.length} onClick={save}>リストを保存</button>
      {editingId && <button className="quiz-stop" onClick={remove}>リストを削除</button>}
      <button className="quiz-stop" onClick={() => open()}>新規作成</button></div>
    <div className="test-print-settings">
      <h3 className="test-subheading">テスト学習計画</h3>
      <label className="field"><span>試験日</span><input type="date" value={examDate}
        onChange={e => { setExamDate(e.target.value); setDirty(true); }} /></label>
      <label className="field"><span>学習可能な日</span><input type="date" value={dayInput} onChange={e => setDayInput(e.target.value)} /></label>
      <button disabled={!dayInput || !examDate || dayInput >= examDate || studyDays.includes(dayInput)}
        onClick={() => { setStudyDays([...studyDays, dayInput].sort()); setDayInput(""); setDirty(true); }}>学習日を追加</button>
      <ul>{studyDays.map(day => <li key={day}>{day} <button onClick={() => {
        setStudyDays(studyDays.filter(d => d !== day)); setDirty(true);
      }}>削除</button></li>)}</ul>
      {examDate && (() => {
        const plan = buildTestPlan({ id: editingId ?? "", name, wordIds: ids, updatedAt: "",
          plan: { examDate, studyDays, startedAt: startedAt || new Date().toISOString() } }, words);
        return <div role="status">
          <p>完了 {plan.completed} 語 · 残り {plan.remaining} 語 · 学習日 {plan.days.length} 日</p>
          {plan.status === "past" ? <p>試験日が過ぎています。日程を変更してください。</p>
            : plan.status === "no-days" ? <p>試験日前の学習日を追加してください。</p>
            : <ul>{plan.days.map(day => <li key={day.date}>{day.date} · {day.count} 語が目安</li>)}</ul>}
          <p className="study-hint">保存後の正答履歴で完了を判定します。未完了分は残りの学習日に再配分します。</p>
          {startedAt && <button onClick={() => { setStartedAt(new Date().toISOString()); setDirty(true); }}>進捗をリセット</button>}
        </div>;
      })()}
    </div>
    <div className="test-print-settings">
      <h3 className="test-subheading">用紙の設定</h3>
      <label className="field"><span>出題形式</span><select value={direction} onChange={(event) => setDirection(event.target.value as Direction)}>
        <option value="en-ja">英単語から日本語訳を答える</option><option value="ja-en">日本語訳から英単語を答える</option><option value="both">英単語と日本語訳を併記</option>
      </select></label>
      <label className="field"><span>出力する用紙</span><select value={sheets} onChange={(event) => setSheets(event.target.value as Sheets)}>
        <option value="both">問題用紙と解答用紙</option><option value="questions">問題用紙のみ</option><option value="answers">解答用紙のみ</option>
      </select></label>
      <fieldset><legend>掲載項目</legend>{([["pos", "品詞"], ["example", "例文"], ["pronunciation", "発音記号"]] as const).map(([key, label]) =>
        <label key={key}><input type="checkbox" checked={fields[key]} onChange={(event) => setFields({ ...fields, [key]: event.target.checked })} /> {label}</label>)}</fieldset>
      <button className="study-start" disabled={!name.trim() || !ids.length || !!missing.length} onClick={print}>印刷・PDF保存</button>
      <p className="study-hint">印刷画面でプリンターまたは「PDFとして保存」を選択してください。</p>
    </div>
    {status && <p className="study-hint" role="status">{status}</p>}
    {ready && online && <button className="quiz-stop" onClick={() => setRevision((value) => value + 1)}>同期を再試行</button>}
    {job && createPortal(<div className="print-root">
      {job.sheets !== "answers" && <Sheet job={job} answer={false} />}
      {job.sheets !== "questions" && <Sheet job={job} answer />}
    </div>, document.body)}
  </section>;
}
