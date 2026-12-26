"use client";

import { useEffect, useRef, useState } from "react";
import { audioSource, playbackRate, playbackRates } from "@/lib/audio-playback";

let stopCurrent: (() => void) | undefined;

export default function PronunciationPlayer({ spelling, audioUrl, rate, onRateChange, hideSpelling = false, onPlaybackStart }: {
  spelling: string;
  hideSpelling?: boolean;
  onPlaybackStart?: () => void;
  audioUrl?: string;
  rate: number;
  onRateChange: (rate: number) => void;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const stopRef = useRef<(() => void) | undefined>(undefined);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState("");
  const source = audioSource(audioUrl);

  function stop() {
    if (audio.current) {
      audio.current.pause();
      audio.current.onended = null;
      audio.current.onerror = null;
      audio.current = null;
    }
    if (utterance.current && typeof window !== "undefined" && "speechSynthesis" in window) {
      utterance.current.onend = null;
      utterance.current.onerror = null;
      window.speechSynthesis.cancel();
      utterance.current = null;
    }
    if (stopCurrent === stopRef.current) stopCurrent = undefined;
    setPlaying(false);
  }

  useEffect(() => {
    setPlaying(false);
    setMessage("");
    stopRef.current = stop;
    return () => {
      if (audio.current) {
        audio.current.pause(); audio.current.onended = null; audio.current.onerror = null; audio.current = null;
      }
      if (utterance.current && "speechSynthesis" in window) {
        utterance.current.onend = null; utterance.current.onerror = null;
        window.speechSynthesis.cancel(); utterance.current = null;
      }
      if (stopCurrent === stopRef.current) stopCurrent = undefined;
    };
    // Stop playback when this player is removed or its word changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spelling, source]);

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = playbackRate(rate);
  }, [rate]);

  function begin() {
    stopCurrent?.();
    stopCurrent = stopRef.current;
    setMessage("");
  }

  function speak() {
    begin();
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setMessage("この端末では英語の読み上げを利用できません。");
      stop();
      return;
    }
    try {
      const speech = new SpeechSynthesisUtterance(spelling);
      speech.lang = "en-US";
      speech.rate = playbackRate(rate);
      utterance.current = speech;
      speech.onstart = () => onPlaybackStart?.();
      speech.onend = () => { utterance.current = null; stop(); };
      speech.onerror = () => {
        utterance.current = null; stop();
        setMessage("読み上げできませんでした。端末の音声設定を確認してください。");
      };
      setPlaying(true);
      window.speechSynthesis.speak(speech);
    } catch {
      stop();
      setMessage("読み上げできませんでした。");
    }
  }

  function play() {
    if (playing) { stop(); return; }
    if (!source) { speak(); return; }
    begin();
    try {
      const media = new Audio(source);
      audio.current = media;
      media.playbackRate = playbackRate(rate);
      media.onended = () => stop();
      media.onerror = () => { stop(); setMessage("登録音声を再生できませんでした。端末の読み上げを試せます。"); };
      setPlaying(true);
      void media.play().then(() => onPlaybackStart?.()).catch(() => {
        if (audio.current !== media) return;
        stop(); setMessage("登録音声を再生できませんでした。端末の読み上げを試せます。");
      });
    } catch {
      stop(); setMessage("登録音声を再生できませんでした。端末の読み上げを試せます。");
    }
  }

  const rates = [...new Set([...playbackRates, rate])].sort((a, b) => a - b);
  return <div className="pronunciation-player">
    <div className="pronunciation-controls">
      <button type="button" className="quiet-button" onClick={play} aria-label={`${hideSpelling ? "音声" : spelling + "の発音"}を${playing ? "停止" : "再生"}`}>
        {playing ? "■ 停止" : "▶ 発音を再生"}
      </button>
      <label>速度 <select value={rate} onChange={event => onRateChange(Number(event.target.value))}>
        {rates.map(value => <option key={value} value={value}>{value} 倍</option>)}
      </select></label>
      {source && <button type="button" className="quiet-button" onClick={speak}>端末の読み上げ</button>}
    </div>
    {audioUrl && !source && <p className="study-hint">登録音声を利用できないため、端末の読み上げを使います。</p>}
    {message && <p className="study-hint" role="status">{message}</p>}
  </div>;
}
