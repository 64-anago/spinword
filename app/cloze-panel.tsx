"use client";

import { useRef, useState } from "react";
import type { Word } from "@/lib/types";
import type { SenseRef } from "@/lib/quiz";
import { buildClozeQuestions, checkCloze, currentClozeQuestion, type ClozeQuestion } from "@/lib/cloze-quiz";

export default function ClozePanel({ words, onAnswer }: {
  words: Word[];
  onAnswer: (refs: SenseRef[], correct: boolean, mode: "cloze") => void;
}) {
  const [questions, setQuestions] = useState<ClozeQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [input, setInput] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const submitted = useRef(false);
  const composing = useRef(false);
  const question = questions[index];
  const current = question && currentClozeQuestion(question, words);

  function start() {
    const next = buildClozeQuestions(words);
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setQuestions(next); setIndex(0); setInput(""); setResult(null); setMessage("");
    setScore(0); setAttempts(0); submitted.current = false; composing.current = false;
    setStarted(next.length > 0);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!question || !current || submitted.current || composing.current) return;
    const checked = checkCloze(input, question);
    if (checked.status === "empty" || checked.status === "invalid") {
      setMessage("空欄に英字を入力してください。"); return;
    }
    submitted.current = true;
    const correct = checked.status === "correct";
    setResult(correct); setMessage(""); setAttempts(n => n + 1);
    if (correct) setScore(n => n + 1);
    onAnswer([question.source], correct, "cloze");
  }

  function next() {
    setIndex(n => n + 1); setInput(""); setResult(null); setMessage("");
    submitted.current = false; composing.current = false;
  }

  return <section className="study-section" aria-labelledby="cloze-title">
    <div className="section-heading"><div><p className="eyebrow">CLOZE PRACTICE</p><h2 id="cloze-title">例文穴埋めクイズ</h2></div></div>
    {!started ? <>
      <p className="study-hint">例文の空欄に、登録した単語の綴りを入力します。</p>
      <button className="study-start" disabled={!buildClozeQuestions(words).length} onClick={start}>穴埋めをはじめる →</button>
      {!buildClozeQuestions(words).length && <p className="study-hint">対象語が一度だけ含まれる例文を登録してください。</p>}
    </> : question ? <div className="quiz-question">
      <p className="study-progress">{index + 1} / {questions.length}</p>
      {current ? <>
        <p>{question.before}<strong>［　　］</strong>{question.after}</p>
        <p className="quiz-context">意味　{question.meaning}</p>
        {result === null ? <form onSubmit={submit}>
          <label className="field"><span>空欄の英単語</span>
            <input value={input} onChange={e => { setInput(e.target.value); setMessage(""); }}
              autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
              onKeyDown={e => { if (e.key === "Enter" && (e.nativeEvent.isComposing || composing.current)) e.preventDefault(); }} />
          </label>
          <button className="study-start" type="submit">答え合わせ</button>
        </form> : <div role="status">
          <p>{result ? "正解です。" : "不正解です。"}</p>
          <p>入力内容　{input}</p><p>{question.sentence}</p><p>意味　{question.meaning}</p>
          <button className="study-start" onClick={next}>{index + 1 === questions.length ? "結果を見る" : "次の問題"}</button>
        </div>}
      </> : <><p>例文が変更または削除されました。</p><button onClick={next}>次へ</button></>}
      {message && <p role="status">{message}</p>}
      <button className="quiz-stop" onClick={() => setStarted(false)}>終了する</button>
    </div> : <div className="study-result" role="status"><h3>穴埋めクイズ完了</h3>
      <p>{attempts} 問回答 · {score} 問正解</p><button onClick={start}>もう一度</button>
      <button onClick={() => setStarted(false)}>閉じる</button></div>}
  </section>;
}
