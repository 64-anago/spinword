"use client";

import { useState } from "react";
import { buildQuiz, type QuizMode, type QuizQuestion, type SenseRef } from "@/lib/quiz";
import type { Word } from "@/lib/types";
import type { PartOfSpeech } from "@/lib/types";

const posLabels: Record<PartOfSpeech, string> = {
  noun: "名詞", verb: "動詞", adjective: "形容詞", adverb: "副詞",
  preposition: "前置詞", conjunction: "接続詞", pronoun: "代名詞", interjection: "間投詞", other: "未分類",
};

type Props = {
  words: Word[];
  onAnswer: (refs: SenseRef[], correct: boolean, mode: QuizMode) => void;
};

export default function QuizPanel({ words, onAnswer }: Props) {
  const [mode, setMode] = useState<QuizMode>("multiple-choice");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [started, setStarted] = useState(false);
  // Availability is deterministic; starting a session randomizes the questions.
  // The parent remounts this panel when words, meanings or links change.
  const [available] = useState(() => ({
    "multiple-choice": buildQuiz(words, "multiple-choice", () => 0).length,
    synonym: buildQuiz(words, "synonym", () => 0).length,
  }));
  const question = questions[index];
  function start() {
    const next = buildQuiz(words, mode);
    setQuestions(next);
    setIndex(0);
    setSelected(null);
    setScore(0);
    setStarted(next.length > 0);
  }
  function changeMode(next: QuizMode) {
    setMode(next);
    setStarted(false);
    setQuestions([]);
    setSelected(null);
  }
  function answer(option: string) {
    if (!question || selected !== null) return;
    const correct = option === question.answer;
    setSelected(option);
    if (correct) setScore((value) => value + 1);
    onAnswer(question.related ? [question.source, question.related] : [question.source], correct, mode);
  }
  function next() {
    setIndex((value) => value + 1);
    setSelected(null);
  }
  return <section className="study-section quiz-section" aria-labelledby="quiz-title">
    <div className="section-heading"><div><p className="eyebrow">QUIZ PRACTICE</p><h2 id="quiz-title">クイズで学習</h2></div></div>
    <div className="quiz-tabs" aria-label="出題形式">
      <button type="button" aria-pressed={mode === "multiple-choice"} onClick={() => changeMode("multiple-choice")}>4択クイズ</button>
      <button type="button" aria-pressed={mode === "synonym"} onClick={() => changeMode("synonym")}>類語まとめテスト</button>
    </div>
    {!started ? <>
      <p className="study-hint">{mode === "multiple-choice" ? "英単語に対応する意味を選びます。選択肢が足りない場合は、綴りや発音が近い単語の訳を自動で補います。" : "類語グループから、指定された意味に合う類語を選びます。"}</p>
      {available[mode] ? <button className="study-start" onClick={start}>テストをはじめる <span>→</span></button>
        : <p className="study-hint" role="status">{mode === "multiple-choice" ? "意味と品詞を登録してください。補完しても適切な選択肢が揃わない場合は出題しません。" : "同じ品詞の類語と、選択肢に使える別の単語3語が必要です。類語をリンクして意味を登録してください。"}</p>}
    </> : question ? <div className="quiz-question">
      <p className="study-progress">{index + 1} / {questions.length}</p>
      <p className="study-hint">{mode === "multiple-choice" ? "意味を選んでください" : "次の単語の類語を選んでください"}</p>
      <h3>{question.prompt}</h3>
      <p className="quiz-context">{posLabels[question.context.split(" · ")[0] as PartOfSpeech]}{mode === "synonym" ? ` · ${question.context.slice(question.context.indexOf(" · ") + 3)}` : ""}</p>
      <div className="quiz-options">{question.options.map((option, i) =>
        <button type="button" key={option} disabled={selected !== null}
          className={selected !== null && option === question.answer ? "quiz-correct" : selected === option ? "quiz-incorrect" : ""}
          onClick={() => answer(option)}>{String.fromCharCode(65 + i)}. {option}</button>)}</div>
      {selected !== null && <div role="status"><p>{selected === question.answer ? "正解です。" : `不正解です。正解：${question.answer}`}</p>
        {question.optionDetails?.some((item) => item.supplemental) && <p className="quiz-context">補完した単語　{question.optionDetails.filter((item) => item.supplemental).map((item) => `${item.spelling}（${item.meaning}）`).join(" / ")}</p>}
        <button className="study-start" onClick={next}>{index + 1 === questions.length ? "結果を見る" : "次の問題"} <span>→</span></button></div>}
      <button className="quiz-stop" onClick={() => setStarted(false)}>終了する</button>
    </div> : <div className="study-result" role="status">
      <p className="eyebrow">SESSION COMPLETE</p><h3>テスト完了</h3>
      <p>{questions.length} 問中 <strong>{score}</strong> 問正解</p>
      <button className="study-start" onClick={start}>もう一度 <span>↻</span></button>
      <button className="quiz-stop" onClick={() => setStarted(false)}>閉じる</button>
    </div>}
  </section>;
}
