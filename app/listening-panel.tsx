"use client";

import { useEffect, useState, useRef } from "react";
import type { Word } from "@/lib/types";
import type { SenseRef } from "@/lib/quiz";
import { buildListeningQuestions, currentListeningQuestion, type ListeningQuestion } from "@/lib/listening-quiz";
import PronunciationPlayer from "./pronunciation-player";

export default function ListeningPanel({ words, rate, onRateChange, onAnswer }: {
  words: Word[];
  rate: number;
  onRateChange: (rate: number) => void;
  onAnswer: (refs: SenseRef[], correct: boolean, mode: "listening") => void;
}) {
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const [questions, setQuestions] = useState<ListeningQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [heard, setHeard] = useState(false);
  const answered = useRef(false);
  useEffect(() => {
    setSpeechAvailable("speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
  }, []);
  const available = buildListeningQuestions(words, speechAvailable, () => 0).length;
  const question = questions[index];
  const current = question && currentListeningQuestion(question, words);

  function start() {
    const next = buildListeningQuestions(words, speechAvailable);
    setQuestions(next); setIndex(0); setSelected(null); setScore(0); setAttempts(0); setHeard(false); answered.current = false;
    setStarted(next.length > 0);
  }
  function answer(option: string) {
    if (!question || !current || !heard || answered.current) return;
    answered.current = true;
    const correct = option === question.answer;
    setSelected(option);
    setAttempts(n => n + 1);
    if (correct) setScore(n => n + 1);
    onAnswer([question.source], correct, "listening");
  }
  function next() {
    answered.current = false; setHeard(false); setSelected(null); setIndex(n => n + 1);
  }

  return <section className="study-section" aria-labelledby="listening-title">
    <div className="section-heading"><div><p className="eyebrow">LISTENING PRACTICE</p><h2 id="listening-title">リスニングクイズ</h2></div></div>
    {!started ? <>
      <p className="study-hint">音声を聞いて、日本語の意味を選びます。音声は何度でも再生できます。</p>
      <button className="study-start" disabled={!available} onClick={start}>リスニングをはじめる →</button>
      {!available && <p className="study-hint">再生手段と、同じ品詞の異なる意味を持つ4語以上が必要です。複数の意味があり音声だけでは特定できない語は出題しません。</p>}
    </> : question ? <div className="quiz-question">
      <p className="study-progress">{index + 1} / {questions.length}</p>
      {current ? <>
        <p className="study-hint">音声を再生して意味を選んでください。</p>
        <PronunciationPlayer key={question.source.senseId} spelling={question.spelling} audioUrl={question.audioUrl}
          rate={rate} onRateChange={onRateChange} hideSpelling onPlaybackStart={() => setHeard(true)} />
        <div className="quiz-options">{question.options.map((option, i) => <button key={option} disabled={selected !== null || !heard}
          className={selected !== null && option === question.answer ? "quiz-correct" : selected === option ? "quiz-incorrect" : ""}
          onClick={() => answer(option)}>{String.fromCharCode(65 + i)}. {option}</button>)}</div>
        {selected === null && <button className="quiz-stop" onClick={next}>この問題をスキップ</button>}
        {selected !== null && <div role="status"><p>{selected === question.answer ? "正解です。" : "不正解です。"}</p>
          <p>{question.spelling} · 正解　{question.answer}</p>
          <button className="study-start" onClick={next}>{index + 1 === questions.length ? "結果を見る" : "次の問題"}</button>
        </div>}
      </> : <><p role="status">この問題は変更または削除されました。</p><button onClick={next}>次へ</button></>}
      <button className="quiz-stop" onClick={() => setStarted(false)}>終了する</button>
    </div> : <div className="study-result" role="status"><h3>リスニング完了</h3>
      <p>{attempts} 問回答 · {score} 問正解 · スキップ {questions.length - attempts} 問</p><button className="study-start" onClick={start}>もう一度</button>
      <button className="quiz-stop" onClick={() => setStarted(false)}>閉じる</button></div>}
  </section>;
}
