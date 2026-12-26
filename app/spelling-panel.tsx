"use client";

import { useMemo, useRef, useState } from "react";
import type { Word, PartOfSpeech } from "@/lib/types";
import type { SenseRef } from "@/lib/quiz";
import { buildSpellingQuestions, checkSpelling, isCurrentSpellingQuestion, type SpellingQuestion } from "@/lib/spelling-quiz";

const posLabels: Record<PartOfSpeech, string> = {
  noun: "名詞", verb: "動詞", adjective: "形容詞", adverb: "副詞",
  preposition: "前置詞", conjunction: "接続詞", pronoun: "代名詞", interjection: "間投詞", other: "未分類",
};

export default function SpellingPanel({ words, onAnswer }: {
  words: Word[];
  onAnswer: (refs: SenseRef[], correct: boolean, mode: "spelling") => void;
}) {
  const [questions, setQuestions] = useState<SpellingQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState("");
  const [result, setResult] = useState<"correct" | "incorrect" | null>(null);
  const [message, setMessage] = useState("");
  const [score, setScore] = useState(0);
  const [started, setStarted] = useState(false);
  const composing = useRef(false);
  const submitted = useRef(false);
  const question = questions[index];
  const available = useMemo(() => buildSpellingQuestions(words, () => 0).length > 0, [words]);

  function start() {
    const next = buildSpellingQuestions(words);
    setQuestions(next); setIndex(0); setInput(""); setResult(null); setMessage(""); setScore(0);
    submitted.current = false;
    setStarted(next.length > 0);
    if (!next.length) setMessage("英単語と意味を登録してください。");
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question || submitted.current || composing.current || (event.nativeEvent as SubmitEvent & { isComposing?: boolean }).isComposing) return;
    if (!isCurrentSpellingQuestion(question, words)) {
      setMessage("この問題は変更または削除されました。次の問題へ進んでください。");
      return;
    }
    const checked = checkSpelling(input, question.accepted);
    if (checked.status === "empty") { setMessage("英単語を入力してください。"); return; }
    if (checked.status === "invalid") { setMessage("英字で入力してください。全角の英字も使えます。"); return; }
    submitted.current = true;
    const correct = checked.status === "correct";
    setResult(correct ? "correct" : "incorrect");
    setMessage("");
    if (correct) setScore(value => value + 1);
    onAnswer([{ wordId: question.wordId, senseId: question.senseId }], correct, "spelling");
  }

  function next() {
    setIndex(value => value + 1); setInput(""); setResult(null); setMessage("");
    submitted.current = false; composing.current = false;
  }

  return <section className="study-section" aria-labelledby="spelling-title">
    <div className="section-heading"><div><p className="eyebrow">SPELLING PRACTICE</p><h2 id="spelling-title">スペル入力テスト</h2></div></div>
    {!started ? <>
      <p className="study-hint">日本語訳を見て英単語を入力します。大文字小文字、前後の空白、全角英字の違いは区別しません。</p>
      <button className="study-start" disabled={!available} onClick={start}>スペルテストをはじめる <span>→</span></button>
      {!available && <p className="study-hint">単語と意味を登録するとテストできます。</p>}
      {message && <p role="status">{message}</p>}
    </> : question ? <div className="quiz-question">
      <p className="study-progress">{index + 1} / {questions.length}</p>
      <h3>{question.meaning}</h3><p className="quiz-context">{posLabels[question.partOfSpeech]}</p>
      {!result && isCurrentSpellingQuestion(question, words) ? <form onSubmit={submit}>
        <label className="field"><span>英単語を入力</span>
          <input key={index} value={input} onChange={event => { setInput(event.target.value); setMessage(""); }}
            onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
            onKeyDown={event => {
              if (event.key === "Enter" && (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault();
            }}
            type="text" name="spelling-answer" autoComplete="off" autoCapitalize="none" autoCorrect="off"
            spellCheck={false} inputMode="text" enterKeyHint="done" />
        </label>
        <button className="study-start" type="submit">答え合わせ</button>
      </form> : <>
        {result && <div role="status"><p>{result === "correct" ? "正解です。" : "不正解です。"}</p>
          <p>入力内容　{input}</p><p>出題語の正解　{question.spelling}</p><p>正解候補　{question.accepted.join(" / ")}</p></div>}
        {!result && <p role="status">この問題は変更または削除されました。</p>}
        <button className="study-start" onClick={next}>{index + 1 === questions.length ? "結果を見る" : "次の問題"} <span>→</span></button>
      </>}
      {message && <p role="status">{message}</p>}
      <button className="quiz-stop" onClick={() => { setStarted(false); setMessage(""); }}>終了する</button>
    </div> : <div className="study-result" role="status">
      <h3>スペルテスト完了</h3><p>{questions.length} 問中 {score} 問正解</p>
      <button className="study-start" onClick={start}>もう一度</button>
      <button className="quiz-stop" onClick={() => setStarted(false)}>閉じる</button>
    </div>}
  </section>;
}
