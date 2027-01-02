"use client";

import { Pronunciation, SpellingWithStress } from "./pronunciation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, supabaseDashboardUrl } from "@/lib/supabase";
import { normalizeSpelling, type PartOfSpeech, type Word } from "@/lib/types";
import { readOfflineSnapshot, writeOfflineSnapshot } from "@/lib/offline-store";
import { createLocalOperations, mergeOperations, mergeTombstones, visibleWords as applyVisibility, type SyncOperation, type SyncTombstone } from "@/lib/sync";
import QuizPanel from "./quiz-panel";
import SpellingPanel from "./spelling-panel";
import { buildSenses } from "@/lib/sense-add";
import { applySpelling, checkSpellingChange, removeWord } from "@/lib/word-edit";
import ListeningPanel from "./listening-panel";
import ClozePanel from "./cloze-panel";
import ComparisonPanel from "./comparison-panel";
import MergePanel from "./merge-panel";
import { makeMergeOperation, projectMerges } from "@/lib/word-merge";
import PronunciationPlayer from "./pronunciation-player";
import TestListPanel from "./test-list-panel";
import LearningCalendar from "./learning-calendar";
import StudyStatistics from "./study-statistics";
import LearningLevel from "./learning-level";
import LearningBadges from "./learning-badges";
import BackupPanel from "./backup-panel";
import ThemePicker from "./theme-picker";
import { compactCloudTrash, loadCloudOperations } from "@/lib/cloud-words";
import { fillKnownPronunciations } from "@/lib/pronunciation";
import type { QuizMode, SenseRef } from "@/lib/quiz";
import { addAnswer, migrateWordLearning } from "@/lib/learning";
import { getDeviceId, saveStudySettings } from "@/lib/study-settings";
import StudySettings from "./study-settings";
import TrashPanel from "./trash-panel";
import LearningDataPanel from "./learning-data-panel";
import { resetWordLearning } from "@/lib/learning";
import { learningResetTimes, scrubLearningOperation } from "@/lib/learning-reset";
import { expiredTrash, trashEntries, restoreTrash, scrubOperation, scrubMarkers, scrubWords, trashOperation } from "@/lib/trash";
import { defaultStudySettings, readStudySettings, type StudySettings as StudySettingsValues } from "@/lib/study-settings";
import { buildReviewPlan, localDay } from "@/lib/review-plan";
import { findWeakCandidates, weakReviewToday } from "@/lib/weak-review";
import WeakReviewPanel from "./weak-review-panel";
import type { DictionaryGroup } from "@/lib/dictionary-suggestions";

const mainTabs = [["study", "学習"], ["add", "登録"], ["words", "単語帳"], ["manage", "管理"]] as const;

type Lookup = { japanese?: { source: string; candidates: Array<{ meaning: string; partOfSpeech: PartOfSpeech }> }; source?: string; pronunciation: string; audioUrl: string; groups: DictionaryGroup[] };
const emptyLookup: Lookup = { pronunciation: "", audioUrl: "", groups: [] };
const posLabels: Record<PartOfSpeech, string> = { noun: "名詞", verb: "動詞", adjective: "形容詞", adverb: "副詞", preposition: "前置詞", conjunction: "接続詞", pronoun: "代名詞", interjection: "間投詞", other: "未分類" };

export default function Wordbook() {
  const [tab, setTab] = useState<(typeof mainTabs)[number][0]>("study");
  const [words, setWordsState] = useState<Word[]>([]);
  const [studySettings, setStudySettings] = useState<StudySettingsValues>(defaultStudySettings);
  const [reviewDay, setReviewDay] = useState(() => localDay(new Date()));
  const [pendingOperations, setPendingOperations] = useState<SyncOperation[]>([]);
  const [tombstones, setTombstones] = useState<SyncTombstone[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [localLoaded, setLocalLoaded] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "saved" | "offline" | "error">("idle");
  const [retryToken, setRetryToken] = useState(0);
  const [cloudMessage, setCloudMessage] = useState("");
  const wordsRef = useRef<Word[]>([]);
  const loadedUserIdRef = useRef<string | null>(null);
  const syncBusyRef = useRef(false);
  const syncRequestedRef = useRef(false);
  const localRevisionRef = useRef(0);
  const [spelling, setSpelling] = useState("");
  const [meaning, setMeaning] = useState("");
  const [partOfSpeech, setPartOfSpeech] = useState<PartOfSpeech>("other");
  const [example, setExample] = useState("");
  const [pronunciation, setPronunciation] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [lookup, setLookup] = useState<Lookup>(emptyLookup);
  const lookupRequestRef = useRef(0);
  const meaningRef = useRef("");
  const autoMeaningRef = useRef("");
  const [manualRelated, setManualRelated] = useState("");
  const [manualRelatedType, setManualRelatedType] = useState<"synonym" | "antonym">("synonym");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pendingRelated, setPendingRelated] = useState<Array<{ spelling: string; type: "synonym" | "antonym" }>>([]);
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [studyFavorites, setStudyFavorites] = useState(false);
  const [tagFilter, setTagFilter] = useState("all");
  const [comparisonId, setComparisonId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingSenseId, setEditingSenseId] = useState<string | null>(null);
  const [editingSpelling, setEditingSpelling] = useState(false);
  const [spellingInput, setSpellingInput] = useState("");
  const [spellingMessage, setSpellingMessage] = useState("");
  const [extraSenses, setExtraSenses] = useState<Array<{ key: string; meaning: string; partOfSpeech: PartOfSpeech; example: string }>>([]);
  const [newSense, setNewSense] = useState<{ meaning: string; partOfSpeech: PartOfSpeech; example: string } | null>(null);
  const [newSenseMessage, setNewSenseMessage] = useState("");
  const [editMeaning, setEditMeaning] = useState("");
  const [editLookup, setEditLookup] = useState<Lookup>(emptyLookup);
  const [editBusy, setEditBusy] = useState(false);
  const [editMessage, setEditMessage] = useState("");
  const editLookupRef = useRef(0);
  const [editExample, setEditExample] = useState("");
  const [editPos, setEditPos] = useState<PartOfSpeech>("other");
  const [editPronunciation, setEditPronunciation] = useState("");
  const [studyKind, setStudyKind] = useState<"normal" | "weak">("normal");
  const [studyQueue, setStudyQueue] = useState<Array<{ wordId: string; senseId: string }>>([]);
  const [studyIndex, setStudyIndex] = useState(0);
  const [studyFlipped, setStudyFlipped] = useState(false);
  const [studyResults, setStudyResults] = useState({ remembered: 0, notYet: 0 });
  const [studyFinished, setStudyFinished] = useState(false);
  const [duplicateMode, setDuplicateMode] = useState<"add-sense" | "merge-details" | null>(null);
  const [mergeSenseId, setMergeSenseId] = useState("");

  const senseCount = useMemo(() => words.reduce((total, word) => total + word.senses.length, 0), [words]);
  const reviewPlan = useMemo(() => buildReviewPlan(words, studySettings.dailyReviewLimit,
    new Date(reviewDay + "T12:00:00"), trashEntries(tombstones).flatMap(entry => entry.snapshot ? [entry.snapshot] : [])),
    [words, tombstones, studySettings.dailyReviewLimit, reviewDay]);
  const dueCount = reviewPlan.today.length;
  const weakCandidates = useMemo(() => findWeakCandidates(words, studySettings),
    [words, studySettings.weakWindow, studySettings.weakAccuracy, studySettings.weakStreak]);
  const weakToday = useMemo(() => weakReviewToday(weakCandidates, words,
    studySettings.dailyReviewLimit - reviewPlan.completedToday, new Date(reviewDay + "T12:00:00")),
    [weakCandidates, words, studySettings.dailyReviewLimit, reviewPlan.completedToday, reviewDay]);
  const studiedCount = useMemo(() => words.reduce((n, word) => n + word.senses.filter((sense) => Boolean(sense.learning.lastStudiedAt)).length, 0), [words]);
  const tagsList = useMemo(() => [...new Set(words.flatMap((word) => word.tags))].sort(), [words]);
  const visibleWords = useMemo(() => words.filter((word) => {
    const text = `${word.spelling} ${word.senses.map((sense) => `${sense.meaning} ${sense.partOfSpeech} ${sense.example ?? ""}`).join(" ")} ${word.tags.join(" ")}`.toLocaleLowerCase("ja");
    return (!favoritesOnly || word.senses.some(s => s.favorite)) && text.includes(query.trim().toLocaleLowerCase("ja")) && (tagFilter === "all" || word.tags.includes(tagFilter));
  }), [words, query, tagFilter, favoritesOnly]);
  const selectedWord = words.find((word) => word.id === selectedId) ?? null;
  const currentStudyRef = studyQueue[studyIndex];
  const currentStudyWord = currentStudyRef ? words.find((word) => word.id === currentStudyRef.wordId) : undefined;
  const currentStudySense = currentStudyWord?.senses.find((sense) => sense.id === currentStudyRef?.senseId);

  useEffect(() => {
    const refresh = () => {
      setStudySettings(readStudySettings());
      setReviewDay(localDay(new Date()));
    };
    refresh();
    const timer = window.setInterval(() => setReviewDay(localDay(new Date())), 30000);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (studyFinished || !studyQueue.length) return;
    const allowed = (studyKind === "weak" ? weakToday : reviewPlan.today).filter(ref =>
      studyKind === "weak" || !studyFavorites || words.find(w => w.id === ref.wordId)?.senses.some(s => s.id === ref.senseId && s.favorite));
    const remaining = studyQueue.filter((ref, index) => index < studyIndex ||
      allowed.some(item => item.wordId === ref.wordId && item.senseId === ref.senseId));
    if (remaining.length === studyQueue.length) return;
    setStudyQueue(remaining);
    setStudyFlipped(false);
    if (studyIndex >= remaining.length) setStudyFinished(true);
  }, [reviewPlan, weakToday, studyKind, studyFavorites, words, studyQueue, studyIndex, studyFinished]);

  function installWords(next: Word[]) {
    if (JSON.stringify(wordsRef.current) === JSON.stringify(next)) return;
    wordsRef.current = next;
    setWordsState(next);
  }

  function updateWords(transform: (current: Word[]) => Word[]) {
    const result = createLocalOperations(wordsRef.current, transform(wordsRef.current));
    installWords(result.words);
    if (result.operations.length) {
      localRevisionRef.current++;
      setPendingOperations((current) => [...current, ...result.operations]);
      setTombstones((current) => mergeTombstones(current, result.tombstones));
    }
  }

  function importWords(expected: Word[], next: Word[], trash: SyncTombstone[]): boolean {
    if (wordsRef.current !== expected) return false;
    updateWords(() => next);
    if (trash.length) {
      setTombstones(current => mergeTombstones(current, trash));
      const ops: SyncOperation[] = trash.map(entry => ({ id: crypto.randomUUID(), wordId: entry.wordId,
        word: null, tombstones: [entry], createdAt: new Date().toISOString() }));
      setPendingOperations(current => [...current, ...ops]);
      localRevisionRef.current++;
    }
    return true;
  }

  useEffect(() => {
    if (!user || !dataReady || !localLoaded || loadedUserIdRef.current !== user.id) return;
    const next = fillKnownPronunciations(wordsRef.current);
    if (next.some((word, index) => word !== wordsRef.current[index])) {
      updateWords(() => next);
    }
    // Run again when synchronized words arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, user, dataReady, localLoaded]);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    if (!authReady || !user || !supabase) return;
    let active = true;
    setDataReady(false);
    setLocalLoaded(false);
    loadedUserIdRef.current = null;
    void (async () => {
      try {
        const local = await readOfflineSnapshot(user.id);
        if (!active) return;
        installWords((local?.words ?? []).map(migrateWordLearning));
        setPendingOperations(local?.pendingOperations ?? []);
        setTombstones(local?.tombstones ?? []);
        loadedUserIdRef.current = user.id;
        setLocalLoaded(true);
        if (!navigator.onLine) {
          setDataReady(true);
          setSyncStatus("offline");
          return;
        }
        const remoteOperations = await loadCloudOperations(supabase, user.id);
        if (!active) return;
        const merged = mergeOperations([...remoteOperations, ...(local?.pendingOperations ?? [])]);
        const mergedTombstones = mergeTombstones(merged.tombstones, local?.tombstones ?? []);
        installWords(applyVisibility(merged.words, mergedTombstones));
        setTombstones(mergedTombstones);
        loadedUserIdRef.current = user.id;
        setDataReady(true);
        setCloudMessage("");
      } catch (error) {
        if (!active) return;
        setCloudMessage(error instanceof Error ? error.message : "端末内データを読み込めませんでした。");
        setLocalLoaded(true);
        loadedUserIdRef.current = user.id;
        setDataReady(true);
        setSyncStatus("error");
      }
    })();
    return () => { active = false; };
  }, [authReady, user]);

  useEffect(() => {
    if (!user || !localLoaded || !dataReady || loadedUserIdRef.current !== user.id) return;
    void writeOfflineSnapshot({ userId: user.id, words, pendingOperations, tombstones }).catch((error) => {
      setCloudMessage(error instanceof Error ? error.message : "端末内データの保存に失敗しました。");
      setSyncStatus("error");
    });
  }, [user, localLoaded, dataReady, words, pendingOperations, tombstones]);

  useEffect(() => {
    if (!user || !supabase || !dataReady || !localLoaded || loadedUserIdRef.current !== user.id) return;
    if (!isOnline) { setSyncStatus("offline"); return; }
    if (syncBusyRef.current) { syncRequestedRef.current = true; return; }
    const client = supabase;
    let active = true;
    const sync = async () => {
      const revision = localRevisionRef.current;
      syncBusyRef.current = true;
      setSyncStatus("syncing");
      setCloudMessage("");
      try {
        await writeOfflineSnapshot({ userId: user.id, words: wordsRef.current, pendingOperations, tombstones });
        const pending = pendingOperations;
        if (pending.length) {
          const rows = pending.map((operation) => ({ id: operation.id, user_id: user.id, word_id: operation.wordId, payload: operation, created_at: operation.createdAt }));
          const { error } = await client.from("wordbook_changes").upsert(rows, { onConflict: "user_id,id" });
          if (error) throw error;
        }
        const remoteOperations = await loadCloudOperations(client, user.id);
        const merged = mergeOperations([...remoteOperations, ...pendingOperations]);
        const allTombstones = scrubMarkers(mergeTombstones(merged.tombstones, tombstones));
        await compactCloudTrash(client, user.id, allTombstones, merged.words);
        const finalVisible = scrubWords(applyVisibility(merged.words, allTombstones), allTombstones);
        if (!active) return;
        if (revision !== localRevisionRef.current) {
          syncRequestedRef.current = true;
          return;
        }
        installWords(finalVisible);
        setTombstones((current) => JSON.stringify(current) === JSON.stringify(allTombstones) ? current : allTombstones);
        const remoteIds = new Set(remoteOperations.map((operation) => operation.id));
        setPendingOperations((current) => {
          const remaining = current.filter((operation) => !remoteIds.has(operation.id));
          return remaining.length === current.length ? current : remaining;
        });
        setSyncStatus("saved");
      } catch (error) {
        if (active) {
          setCloudMessage(error instanceof Error ? error.message : "同期に失敗しました。");
          setSyncStatus("error");
        }
      } finally {
        syncBusyRef.current = false;
        if (syncRequestedRef.current) {
          syncRequestedRef.current = false;
          window.setTimeout(() => setRetryToken((value) => value + 1), 0);
        }
      }
    };
    const timer = window.setTimeout(() => { void sync(); }, pendingOperations.length ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [words, pendingOperations, tombstones, user, dataReady, localLoaded, isOnline, retryToken]);

  async function signIn() {
    if (!supabase) return;
    setCloudMessage("");
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) setCloudMessage(`ログインエラー: ${error.message}`);
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setCloudMessage(`ログアウトエラー: ${error.message}`);
  }

  function changeAudioRate(audioRate: number) {
    const next = { ...studySettings, audioRate };
    setStudySettings(next);
    if (!saveStudySettings(next)) setCloudMessage("音声速度を端末に保存できませんでした。");
  }

  function startStudy(kind: "normal" | "weak" = "normal") {
    const queue = (kind === "weak" ? weakToday : reviewPlan.today).filter(ref => !studyFavorites ||
      words.find(w => w.id === ref.wordId)?.senses.some(s => s.id === ref.senseId && s.favorite));
    setStudyKind(kind);
    setStudyQueue(queue);
    setStudyIndex(0);
    setStudyFlipped(false);
    setStudyResults({ remembered: 0, notYet: 0 });
    setStudyFinished(queue.length === 0);
    document.getElementById("study-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function rateStudy(remembered: boolean) {
    if (!currentStudyWord || !currentStudySense ||
      !(studyKind === "weak" ? weakToday : reviewPlan.today).some(item =>
        item.wordId === currentStudyWord.id && item.senseId === currentStudySense.id)) return;
    const now = new Date().toISOString();
    const answerId = crypto.randomUUID();
    updateWords((current) => current.map((word) => word.id !== currentStudyWord.id ? word : {
      ...word,
      senses: word.senses.map((sense) => sense.id !== currentStudySense.id ? sense : {
        ...sense,
        learning: addAnswer(sense.learning, { id: answerId, senseId: sense.id, mode: "card",
          correct: remembered, answeredAt: now, deviceId: getDeviceId() }),
      }),
      updatedAt: now,
    }));
    setStudyResults((result) => ({ ...result, [remembered ? "remembered" : "notYet"]: result[remembered ? "remembered" : "notYet"] + 1 }));
    setStudyFlipped(false);
    if (studyIndex + 1 >= studyQueue.length) setStudyFinished(true);
    else setStudyIndex((index) => index + 1);
  }

  function recordQuizAnswer(refs: SenseRef[], correct: boolean, mode: QuizMode | "spelling" | "listening" | "cloze") {
    const now = new Date().toISOString();
    const answerId = crypto.randomUUID();
    updateWords((current) => current.map((word) => {
      const ids = new Set(refs.filter((ref) => ref.wordId === word.id).map((ref) => ref.senseId));
      if (!ids.size) return word;
      return { ...word, updatedAt: now, senses: word.senses.map((sense) => !ids.has(sense.id) ? sense : {
        ...sense,
        learning: addAnswer(sense.learning, { id: answerId, senseId: sense.id, mode,
          correct, answeredAt: now, deviceId: getDeviceId() }),
      }) };
    }));
  }

  function changeSpelling(value: string) {
    lookupRequestRef.current++;
    setSpelling(value);
    // 自動入力した訳は、単語を変えたら消す。手で直した訳は残す。
    if (autoMeaningRef.current && meaningRef.current === autoMeaningRef.current) setMeaning("");
    autoMeaningRef.current = "";
    setBusy(false);
    // Preserve manually entered fields when changing the search term.
    setLookup(emptyLookup);
    setPendingRelated([]);
    setDuplicateMode(null);
    setMergeSenseId("");
    setMessage("");
  }

  useEffect(() => { meaningRef.current = meaning; }, [meaning]);

  async function lookupWord() {
    const normalized = normalizeSpelling(spelling);
    if (!normalized) return;
    const request = ++lookupRequestRef.current;
    setBusy(true);
    setMessage("");
    setLookup(emptyLookup);
    try {
      const response = await fetch(`/api/dictionary/${encodeURIComponent(normalized)}`);
      const data = await response.json();
      if (request !== lookupRequestRef.current) return;
      if (!response.ok) throw new Error(data.error ?? "辞書データを取得できませんでした。");
      const result = data as Lookup;
      setLookup(result);
      if (result.pronunciation) setPronunciation((prev) => prev.trim() ? prev : result.pronunciation);
      const first = result.japanese?.candidates[0];
      if (first && !meaningRef.current.trim()) {
        autoMeaningRef.current = first.meaning;
        setMeaning(first.meaning);
        if (first.partOfSpeech !== "other") setPartOfSpeech(first.partOfSpeech);
      }
      setMessage(first ? "日本語訳の候補を取得しました。内容を確認してから追加してください。" : "日本語訳は取得できませんでした。日本語訳を入力してください。");
    } catch (error) {
      if (request !== lookupRequestRef.current) return;
      setMessage(error instanceof Error ? error.message : "辞書データを取得できませんでした。手入力で登録できます。");
    } finally {
      if (request === lookupRequestRef.current) setBusy(false);
    }
  }

  function addRelated(spellingToAdd: string, type: "synonym" | "antonym") {
    const normalized = normalizeSpelling(spellingToAdd);
    if (!normalized) return;
    if (normalized === normalizeSpelling(spelling)) return;
    setPendingRelated((current) => current.some((item) => normalizeSpelling(item.spelling) === normalized && item.type === type)
      ? current.filter((item) => !(normalizeSpelling(item.spelling) === normalized && item.type === type))
      : [...current, { spelling: spellingToAdd, type }]);
  }

  // 登録済みの単語でも辞書を引けるようにする。編集中の入力欄にだけ反映する。
  async function lookupForEdit(spellingToFind: string, target?: { wordId: string; senseId: string; stored: string }) {
    const normalized = normalizeSpelling(spellingToFind);
    if (!normalized) return;
    const request = ++editLookupRef.current;
    setEditBusy(true);
    setEditMessage("");
    setEditLookup(emptyLookup);
    try {
      const response = await fetch(`/api/dictionary/${encodeURIComponent(normalized)}`);
      const data = await response.json();
      if (request !== editLookupRef.current) return;
      if (!response.ok) throw new Error(data.error ?? "辞書データを取得できませんでした。");
      setEditLookup(data as Lookup);
      const found = (data as Lookup).pronunciation;
      if (found) {
        setEditPronunciation((prev) => prev.trim() ? prev : found);
        // 発音記号が未登録の意味は、取得できた時点で自動保存する（入力中の値は上書きしない）。
        if (target && !target.stored.trim()) {
          const now = new Date().toISOString();
          updateWords((current) => current.map((word) => word.id !== target.wordId ? word : {
            ...word, senses: word.senses.map((sense) => sense.id !== target.senseId || sense.pronunciation ? sense : { ...sense, pronunciation: found }), updatedAt: now,
          }));
        }
      }
      setEditMessage(data.japanese?.candidates?.length ? "候補を取得しました。選んだ項目だけを反映します。" : "日本語訳は取得できませんでした。手入力してください。");
    } catch (error) {
      if (request !== editLookupRef.current) return;
      setEditMessage(error instanceof Error ? error.message : "辞書データを取得できませんでした。");
    } finally {
      if (request === editLookupRef.current) setEditBusy(false);
    }
  }

  function beginEdit(sense: Word["senses"][number]) {
    editLookupRef.current++;
    setEditLookup(emptyLookup);
    setEditMessage("");
    setEditBusy(false);
    setEditingSenseId(sense.id);
    setEditMeaning(sense.meaning);
    setEditExample(sense.example ?? "");
    setEditPos(sense.partOfSpeech);
    setEditPronunciation(sense.pronunciation ?? "");
    // 発音記号が未登録なら、編集を開いたときに自動で取得して保存する。
    if (!sense.pronunciation && selectedWord) void lookupForEdit(selectedWord.spelling, { wordId: selectedWord.id, senseId: sense.id, stored: "" });
  }

  function saveSense(wordId: string, senseId: string) {
    if (!editMeaning.trim()) return;
    const now = new Date().toISOString();
    updateWords((current) => current.map((word) => word.id !== wordId ? word : {
      ...word, senses: word.senses.map((sense) => sense.id !== senseId ? sense : { ...sense, meaning: editMeaning.trim(), example: editExample.trim() || undefined, partOfSpeech: editPos, pronunciation: editPronunciation.trim() || undefined }), updatedAt: now,
    }));
    setEditingSenseId(null);
  }

  function changeTrash(entry: SyncTombstone, state: "restored" | "purged") {
    if (state === "restored" && entry.merge) {
      const target = wordsRef.current.find(w => w.id === entry.merge!.targetId);
      if (!target || target.updatedAt !== entry.merge.targetBefore.updatedAt) {
        setCloudMessage("統合先が編集されています。変更を保護するため、この統合の取り消しは実行できません。");
        return;
      }
    }
    const at = new Date(Math.max(Date.now(), Date.parse(entry.deletedAt) + 1)).toISOString();
    const operation = trashOperation(entry, state, at, crypto.randomUUID());
    if (state === "restored" && !entry.snapshot) return;
    if (state === "restored" && entry.merge) {
      const restoreOp = { ...operation, word: entry.snapshot ?? null };
      setPendingOperations(current => [...current, restoreOp]);
      const info = entry.merge;
      const originals = [...wordsRef.current.filter(w => w.id !== info.targetId && w.id !== entry.wordId),
        info.targetBefore];
      installWords(restoreTrash(originals, entry, at));
    } else if (state === "restored") updateWords(current => restoreTrash(current, entry, at));
    if (state === "purged" && entry.merge) {
      const target = wordsRef.current.find(w => w.id === entry.merge!.targetId);
      if (target) {
        const finalized = createLocalOperations([entry.merge.targetBefore], [target]);
        setPendingOperations(current => [...current, ...finalized.operations]);
      }
    }
    const markers = scrubMarkers(mergeTombstones(tombstones, operation.tombstones));
    setTombstones(markers);
    if (state === "purged") installWords(scrubWords(wordsRef.current, markers));
    localRevisionRef.current++;
    setPendingOperations(current => [...current.map(op => scrubOperation(op, markers)), scrubOperation(operation, markers)]);
  }

  useEffect(() => {
    if (!user || !dataReady || !localLoaded) return;
    const expire = () => {
      const expired = expiredTrash(tombstones, readStudySettings().trashRetentionDays, Date.now());
      if (!expired.length) return;
      const merged = expired.find(entry => entry.merge);
      if (merged) { changeTrash(merged, "purged"); return; }
      const now = new Date().toISOString();
      const ops = expired.map(entry => trashOperation(entry, "purged", now, crypto.randomUUID()));
      const markers = scrubMarkers(mergeTombstones(tombstones, ...ops.map(op => op.tombstones)));
      setTombstones(markers);
      installWords(scrubWords(wordsRef.current, markers));
      localRevisionRef.current++;
      setPendingOperations(current => [...current, ...ops].map(op => scrubOperation(op, markers)));
    };
    expire();
    const timer = window.setInterval(expire, 60000);
    return () => window.clearInterval(timer);
  }, [user, dataReady, localLoaded, tombstones]);

  // 詳細を閉じる・別の単語を開くたびに、綴り修正の入力状態を戻す。
  useEffect(() => { setEditingSpelling(false); setSpellingMessage(""); setNewSense(null); setNewSenseMessage(""); }, [selectedId]);

  function beginSpellingEdit(word: Word) {
    setSpellingInput(word.spelling);
    setSpellingMessage("");
    setEditingSpelling(true);
  }

  function saveSpelling(wordId: string) {
    const check = checkSpellingChange(wordsRef.current, wordId, spellingInput);
    if (!check.ok) {
      if (check.reason === "unchanged") setEditingSpelling(false);
      else setSpellingMessage(check.message);
      return;
    }
    const now = new Date().toISOString();
    updateWords((current) => current.map((word) => word.id === wordId ? applySpelling(word, check, now) : word));
    setEditingSpelling(false);
    setSpellingMessage(check.changesNormalized
      ? "綴りを修正しました。発音記号はそのままです。必要なら意味の「編集」から辞書を検索してください。"
      : "綴りを修正しました。");
  }

  // 単語ごとゴミ箱へ移す。意味・学習履歴・タグ・メモ・関連語は、期間内なら復元で元に戻る。
  function deleteWord(word: Word) {
    const days = studySettings.trashRetentionDays;
    if (!window.confirm(`「${word.spelling}」を単語ごと削除しますか？\n${word.senses.length}件の意味と学習履歴がゴミ箱へ移り、${days}日以内なら復元できます。`)) return;
    updateWords((current) => removeWord(current, word.id));
    setSelectedId(null);
    setEditingSenseId(null);
    setCloudMessage(`「${word.spelling}」をゴミ箱へ移しました。管理タブのゴミ箱から復元できます。`);
  }

  // 詳細画面から意味を1件追加する。発音と音声は同じ綴りの既存の意味から引き継ぐ。
  function addSenseToWord(wordId: string) {
    const word = wordsRef.current.find((item) => item.id === wordId);
    if (!word || !newSense) return;
    const built = buildSenses([{ ...newSense,
      pronunciation: word.senses.find((sense) => sense.pronunciation)?.pronunciation,
      audioUrl: word.senses.find((sense) => sense.audioUrl)?.audioUrl }], word.senses);
    if (!built.ok || !built.senses.length) {
      setNewSenseMessage(built.ok ? "日本語訳を入力してください。" : built.message);
      return;
    }
    const now = new Date().toISOString();
    updateWords((current) => current.map((item) => item.id === wordId ? { ...item, senses: [...item.senses, ...built.senses], updatedAt: now } : item));
    setNewSense(null);
    setNewSenseMessage("意味を追加しました。");
  }

  function deleteSense(wordId: string, senseId: string) {
    const word = words.find((item) => item.id === wordId);
    if (!word) return;
    const remaining = word.senses.filter((sense) => sense.id !== senseId);
    const now = new Date().toISOString();
    updateWords((current) => {
      let next = remaining.length ? current.map((item) => item.id === wordId ? { ...item, senses: remaining, updatedAt: now } : item) : current.filter((item) => item.id !== wordId);
      if (!remaining.length) next = next.map((item) => ({ ...item, relatedWords: item.relatedWords.filter((link) => link.wordId !== wordId) }));
      return next;
    });
    if (!remaining.length) setSelectedId(null);
    if (editingSenseId === senseId) setEditingSenseId(null);
  }

  function mergeDuplicate(target: Word, source: Word, choices: Record<string, string>) {
    if (target.id === source.id || target.spelling.trim().toLowerCase() !== source.spelling.trim().toLowerCase()) return;
    const op = makeMergeOperation(target, source, choices, new Date().toISOString(), crypto.randomUUID());
    op.tombstones[0].incomingLinks = wordsRef.current.flatMap(w => w.relatedWords
      .filter(link => link.wordId === source.id).map(link => ({ wordId: w.id, link })));
    const markers = mergeTombstones(tombstones, op.tombstones);
    setTombstones(markers);
    installWords(projectMerges(wordsRef.current, markers));
    setPendingOperations(current => [...current, op]);
    localRevisionRef.current++;
  }

  function clearLearningData() {
    const at = new Date().toISOString();
    updateWords(current => current.map(word => resetWordLearning(word, at)));
    const times = learningResetTimes(wordsRef.current);
    const cleanMarkers = scrubLearningOperation({ id: "", wordId: "", word: null, tombstones, createdAt: at }, times).tombstones;
    setTombstones(cleanMarkers);
    setPendingOperations(current => current.map(op => scrubLearningOperation(op, times)));
    setStudyQueue([]);
    setStudyFinished(false);
    setStudyFlipped(false);
    setCloudMessage("回答履歴と復習進捗を削除しました。同期が完了すると他の端末にも反映されます。");
  }

  function toggleFavorite(wordId: string, senseId: string) {
    updateWords(current => current.map(word => word.id !== wordId ? word : {
      ...word, updatedAt: new Date().toISOString(),
      senses: word.senses.map(sense => sense.id !== senseId ? sense : { ...sense, favorite: !sense.favorite }),
    }));
  }

  function saveComparisonNote(wordId: string, senseId: string, comparisonNote: string) {
    updateWords(current => current.map(word => word.id !== wordId ? word : {
      ...word, updatedAt: new Date().toISOString(),
      senses: word.senses.map(sense => sense.id !== senseId ? sense : { ...sense, comparisonNote: comparisonNote || undefined }),
    }));
  }

  function removeRelated(wordId: string, relatedId: string) {
    const linked = words.find((word) => word.id === wordId)?.relatedWords.find((link) => link.id === relatedId);
    if (!linked) return;
    const reverse = words.find((word) => word.id === linked.wordId)?.relatedWords.find((link) => link.wordId === wordId && link.type === linked.type);
    updateWords((current) => current.map((word) => word.id === wordId
      ? { ...word, relatedWords: word.relatedWords.filter((link) => link.id !== relatedId) }
      : reverse && word.id === linked.wordId ? { ...word, relatedWords: word.relatedWords.filter((link) => link.id !== reverse.id) } : word));
  }

  function submitWord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!meaning.trim() && duplicateMode !== "merge-details") {
      setMessage("日本語訳が未入力のため、登録できません。日本語訳を入力してください。");
      return;
    }
    const cleanSpelling = spelling.trim();
    const normalized = normalizeSpelling(cleanSpelling);
    const existingWord = words.find((word) => word.normalizedSpelling === normalized);
    if (!normalized || (duplicateMode !== "merge-details" && !meaning.trim())) {
      setMessage("英単語と日本語訳を入力してください。");
      return;
    }
    if (existingWord && !duplicateMode) {
      setMessage("同じ綴りの単語が登録済みです。追加方法を選んでください。");
      return;
    }
    if (existingWord && duplicateMode === "merge-details" && !mergeSenseId) {
      setMessage("追記先の意味を選んでください。");
      return;
    }
    // 情報の追記では新しい意味を作らないので、追加の意味欄は使わない。
    const built = duplicateMode === "merge-details" ? { ok: true as const, senses: [] } : buildSenses(
      [{ meaning, partOfSpeech, example }, ...extraSenses].map((draft) => ({ ...draft, pronunciation, audioUrl })),
      existingWord?.senses ?? []);
    if (!built.ok) {
      setMessage(built.message);
      return;
    }
    const now = new Date().toISOString();
    updateWords((current) => {
      const existing = current.find((word) => word.normalizedSpelling === normalized);
      if (existing && duplicateMode === "merge-details") {
        return current.map((word) => {
          if (word.id !== existing.id) return word;
          return {
            ...word,
            tags: [...new Set([...word.tags, ...tags.split(",").map((tag) => tag.trim()).filter(Boolean)])],
            notes: notes.trim() && !word.notes.includes(notes.trim()) ? [...word.notes, notes.trim()] : word.notes,
            senses: word.senses.map((item) => item.id !== mergeSenseId ? item : {
              ...item,
              example: example.trim() && item.example !== example.trim() ? [item.example, example.trim()].filter(Boolean).join("\n") : item.example,
              pronunciation: item.pronunciation || pronunciation.trim() || undefined,
              audioUrl: item.audioUrl || audioUrl.trim() || undefined,
            }),
            updatedAt: now,
          };
        });
      }
      let next = !existing
        ? [...current, { id: crypto.randomUUID(), spelling: cleanSpelling, normalizedSpelling: normalized, senses: built.senses, tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean), notes: notes.trim() ? [notes.trim()] : [], relatedWords: [], createdAt: now, updatedAt: now }]
        : current.map((word) => word.id === existing.id ? {
        ...word, senses: [...word.senses, ...built.senses], tags: [...new Set([...word.tags, ...tags.split(",").map((tag) => tag.trim()).filter(Boolean)])],
        notes: notes.trim() && !word.notes.includes(notes.trim()) ? [...word.notes, notes.trim()] : word.notes, updatedAt: now,
      } : word);
      const source = next.find((word) => word.normalizedSpelling === normalized);
      if (!source) return next;
      for (const related of pendingRelated) {
        const relatedNormalized = normalizeSpelling(related.spelling);
        if (!relatedNormalized || relatedNormalized === normalized) continue;
        let target = next.find((word) => word.normalizedSpelling === relatedNormalized);
        if (!target) {
          target = { id: crypto.randomUUID(), spelling: related.spelling, normalizedSpelling: relatedNormalized, senses: [{ id: crypto.randomUUID(), partOfSpeech: "other", meaning: "", learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } }], tags: [], notes: [], relatedWords: [], createdAt: now, updatedAt: now };
          next = [...next, target];
        }
        const sourceNow = next.find((word) => word.id === source.id)!;
        const targetNow = next.find((word) => word.id === target!.id)!;
        next = next.map((word) => {
          if (word.id === sourceNow.id && !word.relatedWords.some((link) => link.wordId === targetNow.id && link.type === related.type)) return { ...word, relatedWords: [...word.relatedWords, { id: crypto.randomUUID(), wordId: targetNow.id, type: related.type }], updatedAt: now };
          if (word.id === targetNow.id && !word.relatedWords.some((link) => link.wordId === sourceNow.id && link.type === related.type)) return { ...word, relatedWords: [...word.relatedWords, { id: crypto.randomUUID(), wordId: sourceNow.id, type: related.type }], updatedAt: now };
          return word;
        });
      }
      return next;
    });
    lookupRequestRef.current++;
    setBusy(false);
    setSpelling(""); setMeaning(""); setExample(""); setPronunciation(""); setAudioUrl(""); setTags(""); setNotes(""); setLookup(emptyLookup); setPendingRelated([]); setManualRelated(""); setDuplicateMode(null); setMergeSenseId(""); setExtraSenses([]);
    setMessage(built.senses.length > 1 ? `単語を単語帳に追加しました（意味${built.senses.length}件）。` : "単語を単語帳に追加しました。");
  }

  return (
    <main className="page-shell">
      <header className="topbar" id="top"><div className="brand"><ThemePicker /><a className="brand-name" href="#top">spin word</a></div>{user ? <div className="account-controls"><span className="account-email">{user.email}</span><button onClick={() => void signOut()}>ログアウト</button></div> : <button className="google-login" onClick={() => void signIn()} disabled={!supabase || !authReady}>Googleでログイン</button>}</header>
      {!supabase && <p className="setup-notice">Supabaseの環境設定が必要です。READMEの「クラウド設定」を参照してください。</p>}
      {user && <div className={`cloud-status sync-status sync-${syncStatus}`} role="status">
        <span>{syncStatus === "syncing" ? "同期中…" : syncStatus === "saved" ? "同期完了" : syncStatus === "offline" ? "オフライン・変更は端末に保存されます" : syncStatus === "error" ? "同期に失敗しました" : "同期準備中…"}{pendingOperations.length > 0 ? `（保留 ${pendingOperations.length} 件）` : ""}</span>
        {syncStatus === "error" && <button type="button" onClick={() => { setSyncStatus("syncing"); setRetryToken((value) => value + 1); }}>再試行</button>}
        {syncStatus === "error" && supabaseDashboardUrl && <a className="sync-status-action" href={supabaseDashboardUrl} target="_blank" rel="noopener noreferrer">Supabase管理画面で再開</a>}
      </div>}
      {syncStatus === "error" && supabaseDashboardUrl && <p className="sync-help">プロジェクトが停止中の場合は管理画面で再開し、この画面に戻って「再試行」してください。</p>}
      {cloudMessage && <p className="cloud-status" role="status">{cloudMessage}</p>}
      {supabase && authReady && !user && <p className="setup-notice">単語帳の同期にはログインが必要です。</p>}
      {user && !dataReady && <p className="setup-notice">クラウドから単語帳を読み込んでいます…</p>}
      {!user && <section className="intro"><p className="eyebrow">YOUR PERSONAL WORDBOOK</p><h1>ことばを集めて、<br />自分のものに。</h1><p className="intro-copy">覚えたい英単語を、意味ごとに整理していこう。</p></section>}
      {user && dataReady && <>
      <nav className="main-tabs" role="tablist" aria-label="画面の切り替え">
        {mainTabs.map(([id, label]) => <button type="button" role="tab" key={id} id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      <div role="tabpanel" id="panel-study" aria-labelledby="tab-study" hidden={tab !== "study"}>
      <section className="dashboard" aria-label="学習ダッシュボード"><div><strong>{words.length}</strong><span>単語</span></div><div><strong>{senseCount}</strong><span>意味</span></div><div><strong>{dueCount}</strong><span>今日の復習</span></div><div><strong>{studiedCount}</strong><span>学習済み</span></div></section>
      <section className="study-section" aria-labelledby="study-title">
        <label><input type="checkbox" checked={studyFavorites} onChange={e => {
          setStudyFavorites(e.target.checked); setStudyQueue([]); setStudyFinished(false);
        }} /> 通常の復習をお気に入りに限定</label>
        <div className="section-heading"><div><p className="eyebrow">DAILY PRACTICE</p><h2 id="study-title">{studyKind === "weak" ? "苦手の集中復習" : "今日の復習"}</h2></div>{!studyQueue.length || studyFinished ? <button className="study-start" onClick={() => startStudy("normal")} disabled={dueCount === 0}>学習をはじめる <span>→</span></button> : <span className="study-progress">{studyIndex + 1} / {studyQueue.length}</span>}</div>
        {!studyQueue.length && !studyFinished && <p className="study-hint">{dueCount ? `今日復習する意味が ${dueCount} 件あります。` : "今日の復習はありません。新しい意味を登録するとここに表示されます。"}</p>}
        <p className="study-hint">今日の完了 {reviewPlan.completedToday} 件 · 残り {dueCount} 件 · 分散で先送り {reviewPlan.deferred} 件（上限 {studySettings.dailyReviewLimit} 件）</p>
        {reviewPlan.days.some(day => day.date > reviewDay) && <details className="review-forecast">
          <summary>今後の復習予定（最大7日分）</summary>
          <ul>{reviewPlan.days.filter(day => day.date > reviewDay).slice(0, 7).map(day =>
            <li key={day.date}>{day.date} · {day.items.length} 件</li>)}</ul>
        </details>}
        {studyFinished && studyQueue.length === 0 && <p className="study-hint">今日の復習はありません。次の予定を確認するか、意味を登録してください。</p>}
        {studyFinished && studyQueue.length > 0 && <div className="study-result"><p className="eyebrow">SESSION COMPLETE</p><h3>今日の学習おつかれさま。</h3><p>出題数 <strong>{studyQueue.length}</strong></p><div><span>覚えた <strong>{studyResults.remembered}</strong></span><span>まだ <strong>{studyResults.notYet}</strong></span></div><button className="study-start" onClick={() => startStudy(studyKind)}>もう一度学習する <span>↻</span></button></div>}
        {!studyFinished && studyQueue.length > 0 && currentStudyWord && currentStudySense && <div className={`flashcard ${studyFlipped ? "is-flipped" : ""}`}>
          {!studyFlipped ? <button className="flashcard-front" onClick={() => setStudyFlipped(true)} aria-label="答えを表示"><span className="card-side-label">WORD</span><strong>{currentStudyWord.spelling}</strong><span className="tap-hint">タップして答えを見る</span></button> : <div className="flashcard-back"><span className="card-side-label">MEANING</span><h3><SpellingWithStress spelling={currentStudyWord.spelling} pronunciation={currentStudySense.pronunciation} /></h3><p className="flashcard-meaning">{currentStudySense.meaning}</p><span className="part-of-speech">{currentStudySense.partOfSpeech}</span>{currentStudySense.example && <p className="example">“{currentStudySense.example}”</p>}
            {currentStudyWord.relatedWords.filter((link) => link.type === "synonym").length > 0 && <div className="flashcard-related"><span>類語</span>{currentStudyWord.relatedWords.filter((link) => link.type === "synonym").map((link) => words.find((word) => word.id === link.wordId)?.spelling).filter(Boolean).join(" · ")}</div>}
            <div className="self-rating"><button className="not-yet-button" onClick={() => rateStudy(false)}>まだ</button><button className="remembered-button" onClick={() => rateStudy(true)}>覚えた</button></div>
          </div>}
          <PronunciationPlayer key={currentStudySense.id} spelling={currentStudyWord.spelling}
            audioUrl={currentStudySense.audioUrl} rate={studySettings.audioRate} onRateChange={changeAudioRate} />
        </div>}
      </section>
      <WeakReviewPanel candidates={weakCandidates} available={weakToday.length}
        onStart={() => startStudy("weak")} onNormal={() => {
          if (dueCount) startStudy("normal");
          else {
            setStudyKind("normal");
            document.getElementById("study-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }} />
      <QuizPanel key={JSON.stringify(words.map((word) => [word.id, word.spelling, word.relatedWords, word.senses.map((sense) => [sense.id, sense.partOfSpeech, sense.meaning])]))} words={words} onAnswer={recordQuizAnswer} />
      <SpellingPanel words={words} onAnswer={recordQuizAnswer} />
      <ClozePanel words={words} onAnswer={recordQuizAnswer} />
      <ListeningPanel words={words} rate={studySettings.audioRate} onRateChange={changeAudioRate} onAnswer={recordQuizAnswer} />
      <StudyStatistics words={words} today={reviewDay}
        archived={trashEntries(tombstones).flatMap(entry => entry.snapshot ? [entry.snapshot] : [])} />
      <LearningCalendar words={words} plan={reviewPlan} today={reviewDay}
        archived={trashEntries(tombstones).flatMap(entry => entry.snapshot ? [entry.snapshot] : [])}
        onOpen={id => setSelectedId(id)} />
      <TestListPanel key={`test-lists-${user.id}`} userId={user.id} words={words} online={isOnline} />
      <LearningLevel words={words} archived={trashEntries(tombstones).flatMap(entry => entry.snapshot ? [entry.snapshot] : [])} />
      <LearningBadges words={words} archived={trashEntries(tombstones).flatMap(entry => entry.snapshot ? [entry.snapshot] : [])} />
      </div>
      <div role="tabpanel" id="panel-add" aria-labelledby="tab-add" hidden={tab !== "add"}>
      <section className="register-section" aria-labelledby="register-title">
        <div className="section-heading"><div><p className="eyebrow">ADD A WORD</p><h2 id="register-title">単語を登録</h2></div></div>
        <form className="word-form" onSubmit={submitWord}>
          <div className="field-row lookup-row"><label className="field"><span>英単語 <b>*</b></span><input value={spelling} onChange={(event) => changeSpelling(event.target.value)} onBlur={() => { if (navigator.onLine && spelling.trim() && !lookup.groups.length) void lookupWord(); }} placeholder="例: create" autoComplete="off" /></label><button className="lookup-button" type="button" onClick={() => void lookupWord()} disabled={busy || !spelling.trim()}>{busy ? "検索中…" : "辞書を検索"}</button></div>
          <div className="field-row"><label className="field"><span>日本語訳 {duplicateMode === "merge-details" ? "(情報追記では不要)" : <b>*</b>}</span><input required={duplicateMode !== "merge-details"} value={meaning} onChange={(event) => setMeaning(event.target.value)} placeholder="例: 作る、創造する" /></label><label className="field"><span>品詞</span><select value={partOfSpeech} onChange={(event) => setPartOfSpeech(event.target.value as PartOfSpeech)}><option value="other">未分類</option><option value="noun">名詞</option><option value="verb">動詞</option><option value="adjective">形容詞</option><option value="adverb">副詞</option><option value="preposition">前置詞</option><option value="conjunction">接続詞</option><option value="pronoun">代名詞</option><option value="interjection">間投詞</option></select></label></div>
          {duplicateMode !== "merge-details" && <>
            {extraSenses.map((item, index) => {
              const change = (patch: Partial<typeof item>) => setExtraSenses((current) => current.map((row) => row.key === item.key ? { ...row, ...patch } : row));
              return <fieldset className="extra-sense" key={item.key}><legend>意味 {index + 2}</legend>
                <div className="field-row"><label className="field"><span>日本語訳</span><input value={item.meaning} onChange={(event) => change({ meaning: event.target.value })} /></label><label className="field"><span>品詞</span><select value={item.partOfSpeech} onChange={(event) => change({ partOfSpeech: event.target.value as PartOfSpeech })}><option value="other">未分類</option><option value="noun">名詞</option><option value="verb">動詞</option><option value="adjective">形容詞</option><option value="adverb">副詞</option><option value="preposition">前置詞</option><option value="conjunction">接続詞</option><option value="pronoun">代名詞</option><option value="interjection">間投詞</option></select></label></div>
                <label className="field"><span>例文</span><input value={item.example} onChange={(event) => change({ example: event.target.value })} placeholder="英語の例文" /></label>
                <button type="button" className="quiet-button" onClick={() => setExtraSenses((current) => current.filter((row) => row.key !== item.key))}>この意味の欄を削除</button>
              </fieldset>;
            })}
            <button type="button" className="lookup-button add-sense-button" onClick={() => setExtraSenses((current) => [...current, { key: crypto.randomUUID(), meaning: "", partOfSpeech, example: "" }])}>＋ 意味をもう1つ追加</button>
          </>}
          {normalizeSpelling(spelling) && words.some((word) => word.normalizedSpelling === normalizeSpelling(spelling)) && <div className="duplicate-panel"><p>「{spelling.trim()}」は登録済みです。どう追加しますか？</p><div className="duplicate-actions"><button type="button" className={duplicateMode === "add-sense" ? "active" : ""} onClick={() => { setDuplicateMode("add-sense"); setMergeSenseId(""); setMessage(""); }}>別の意味を追加</button><button type="button" className={duplicateMode === "merge-details" ? "active" : ""} onClick={() => { setDuplicateMode("merge-details"); setMessage(""); }}>既存の意味に情報を追記</button></div>{duplicateMode === "merge-details" && <label className="field"><span>追記先の意味 <b>*</b></span><select value={mergeSenseId} onChange={(event) => setMergeSenseId(event.target.value)}><option value="">意味を選択</option>{words.find((word) => word.normalizedSpelling === normalizeSpelling(spelling))?.senses.map((sense, index) => <option key={sense.id} value={sense.id}>{index + 1}. {sense.meaning || "意味未登録"} ({sense.partOfSpeech})</option>)}</select></label>}</div>}
          {lookup.japanese && lookup.japanese.candidates.length > 0 && <div className="suggestions">
            <span className="suggestions-label">日本語訳の候補 · {lookup.japanese.source}</span>
            {lookup.japanese.candidates.map((item) => <button type="button" className="suggestion" key={item.meaning} onClick={() => {
              autoMeaningRef.current = item.meaning; setMeaning(item.meaning);
              if (item.partOfSpeech !== "other") setPartOfSpeech(item.partOfSpeech);
            }}>{item.meaning}</button>)}
          </div>}
          {lookup.groups.length > 0 && <div className="suggestions">
            <span className="suggestions-label">辞書候補 · 選んだ項目だけを入力欄に反映します</span>
            {lookup.pronunciation && <button type="button" className="suggestion" onClick={() => {
              if (!pronunciation.trim() || window.confirm("入力中の発音記号を置き換えますか？")) setPronunciation(lookup.pronunciation);
            }}>発音記号を反映 · {lookup.pronunciation}</button>}
            {lookup.groups.map(group => <section className="dictionary-group" key={group.partOfSpeech}>
              <strong>{posLabels[group.partOfSpeech]}</strong>
              
              {!group.senses.some((sense) => sense.example) && <p>例文は未取得です。手入力できます。</p>}
              {group.senses.filter((sense) => sense.example).map((sense, index) => <div className="dictionary-sense" key={index}>
                {sense.example ? <><p lang="en">{sense.example}</p>
                  <small>{sense.clozeReady ? "穴埋めに使用可能" : "⚠ 対象語を1箇所に特定できません。穴埋め対象外"}</small>
                  <button type="button" className="suggestion" onClick={() => {
                    if (!example.trim() || window.confirm("入力中の例文を置き換えますか？")) setExample(sense.example);
                  }}>例文を反映</button></> : <small>例文は未取得です。手入力できます。</small>}
              </div>)}
              {(["synonym", "antonym"] as const).map(type => {
                const items = type === "synonym" ? group.synonyms : group.antonyms;
                return <div className="related-suggestions" key={type}><span className="suggestions-label">{type === "synonym" ? "類語" : "対義語"}{items.length === 0 ? " · 未取得" : ""}</span>
                  {items.map(item => <button type="button" key={item} className={pendingRelated.some(p => p.type === type && normalizeSpelling(p.spelling) === normalizeSpelling(item)) ? "selected" : ""} onClick={() => addRelated(item, type)}>{item}</button>)}
                </div>;
              })}
            </section>)}
          </div>}
          <div className="field-row"><label className="field"><span>発音記号</span><input value={pronunciation} onChange={(event) => setPronunciation(event.target.value)} placeholder="辞書から取得、または入力" /></label><label className="field"><span>音声URL</span><input value={audioUrl} onChange={(event) => setAudioUrl(event.target.value)} placeholder="辞書から取得" /></label></div>
          <label className="field"><span>例文</span><input value={example} onChange={(event) => setExample(event.target.value)} placeholder="英語の例文" /></label>
          <div className="field-row"><label className="field"><span>タグ</span><input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="カンマ区切り（例: 学校, 動詞）" /></label><label className="field"><span>メモ</span><input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="自分用のメモ" /></label></div>
          <div className="field-row"><label className="field"><span>関連語を手入力</span><input value={manualRelated} onChange={e => setManualRelated(e.target.value)} placeholder="英単語" /></label>
            <label className="field"><span>関連語の種類</span><select value={manualRelatedType} onChange={e => setManualRelatedType(e.target.value as "synonym" | "antonym")}><option value="synonym">類語</option><option value="antonym">対義語</option></select></label>
            <button type="button" className="lookup-button" disabled={!manualRelated.trim()} onClick={() => { addRelated(manualRelated.trim(), manualRelatedType); setManualRelated(""); }}>関連語を選択</button></div>
          {pendingRelated.length > 0 && <div className="related-suggestions">{pendingRelated.map(item => <button type="button" key={item.type + item.spelling} onClick={() => addRelated(item.spelling, item.type)}>{item.spelling} · {item.type === "synonym" ? "類語" : "対義語"} ×</button>)}</div>}
          <small>辞書候補の提供元 · <a href={lookup.source?.startsWith("Wiktionary") ? `https://en.wiktionary.org/wiki/${encodeURIComponent(spelling.trim().toLowerCase())}` : "https://dictionaryapi.dev/"} target="_blank" rel="noreferrer">{lookup.source ?? "Free Dictionary API"}</a></small>
          {message && <p className="form-message" role="status">{message}</p>}
          {spelling.trim() && !meaning.trim() && duplicateMode !== "merge-details" && <p className="form-message" role="alert">日本語訳が未入力のため、登録できません。辞書の候補を選ぶか、日本語訳を入力してください。</p>}
          <button className="submit-button" type="submit" disabled={!meaning.trim() && duplicateMode !== "merge-details"}>単語帳に追加 <span>＋</span></button>
        </form>

      </section>
      </div>
      <div role="tabpanel" id="panel-words" aria-labelledby="tab-words" hidden={tab !== "words"}>
      <section className="wordbook" aria-labelledby="wordbook-title"><div className="section-heading"><div><p className="eyebrow">MY COLLECTION</p><h2 id="wordbook-title">マイ単語帳</h2></div><div className="collection-count"><strong>{words.length}</strong> words <span>·</span> {senseCount} meanings</div></div>
        <label><input type="checkbox" checked={favoritesOnly} onChange={e => setFavoritesOnly(e.target.checked)} /> お気に入り一覧</label>
        <div className="word-filters"><label className="search-field"><span className="sr-only">単語帳を検索</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="単語・意味・例文・タグを検索" /></label><label className="filter-field"><span className="sr-only">タグで絞り込み</span><select value={tagFilter} onChange={(event) => setTagFilter(event.target.value)}><option value="all">すべてのタグ</option>{tagsList.map((tag) => <option key={tag} value={tag}>{tag}</option>)}</select></label></div>
        <div className="word-list">{visibleWords.map((word, index) => <article className="word-card word-card-clickable" key={word.id}><div className="word-index">{String(index + 1).padStart(2, "0")}</div><button className="word-card-open" type="button" onClick={() => setSelectedId(word.id)} aria-label={`${word.spelling}の詳細を開く`}><div className="word-content"><div className="word-title-row"><h3><SpellingWithStress spelling={word.spelling} pronunciation={word.senses.find((sense) => sense.pronunciation?.trim())?.pronunciation} /></h3>{word.senses.find((sense) => sense.pronunciation?.trim())?.pronunciation && <span className="pronunciation"><Pronunciation value={word.senses.find((sense) => sense.pronunciation?.trim())?.pronunciation ?? ""} /></span>}</div>{word.senses.filter((sense) => sense.meaning).map((sense) => <div className="sense-row" key={sense.id}><span className="part-of-speech">{sense.partOfSpeech}</span><span>{sense.meaning}</span></div>)}{word.tags.length > 0 && <div className="tag-row">{word.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>}</div><span className="card-arrow" aria-hidden="true">↗</span></button></article>)}</div>
        {visibleWords.length === 0 && <p className="empty-state">一致する単語がありません。検索語やタグを変えてみてください。</p>}
      </section>
      </div>
      <div role="tabpanel" id="panel-manage" aria-labelledby="tab-manage" hidden={tab !== "manage"}>
      <BackupPanel tombstones={tombstones} key={`backup-${user.id}`} words={words} onImport={importWords} />
      <details className="management-menu">
        <summary><span>学習の設定・管理</span><small>重複・ゴミ箱・学習データ</small></summary>
        <div className="management-content">
          <StudySettings onSave={setStudySettings} />
          <MergePanel words={words} onMerge={mergeDuplicate} />
          <TrashPanel tombstones={tombstones} onAction={changeTrash} />
          <LearningDataPanel count={words.reduce((n, w) => n + w.senses.reduce((sum, s) => sum + (s.learning.events?.length ?? 0), 0), 0)} onClear={clearLearningData} />
        </div>
      </details>
      </div>
      </>}
      {!user && <section className="setup-notice-block"><h2>サインインして単語帳を使う</h2><p>ログインしたアカウント専用のクラウド単語帳を表示します。</p><ul className="feature-list"><li><strong>意味ごとに登録</strong><span>同じ綴りでも、意味を分けて覚えられます。</span></li><li><strong>忘れる前に復習</strong><span>回答の記録から、次の復習日を決めます。</span></li><li><strong>オフラインでも使える</strong><span>一度読み込めば、通信がなくても学習できます。変更はあとで同期します。</span></li></ul>{supabase && <button className="google-login" onClick={() => void signIn()}>Googleでログイン</button>}</section>}
      <footer>SPIN WORD <span>·</span> A little progress, every day.</footer>
      {selectedWord && !comparisonId && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}><section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><button className="modal-close" onClick={() => setSelectedId(null)} aria-label="閉じる">×</button><p className="eyebrow">WORD DETAILS</p><h2 id="detail-title" className="detail-title"><SpellingWithStress spelling={selectedWord.spelling} pronunciation={selectedWord.senses.find((sense) => sense.pronunciation?.trim())?.pronunciation} /></h2>
        {editingSpelling
          ? <form className="spelling-edit" onSubmit={(event) => { event.preventDefault(); saveSpelling(selectedWord.id); }}>
              <label className="field"><span>正しい綴り</span><input value={spellingInput} onChange={(event) => { setSpellingInput(event.target.value); setSpellingMessage(""); }} autoCapitalize="none" autoCorrect="off" spellCheck autoFocus /></label>
              <div className="detail-actions"><button type="submit">保存</button><button type="button" onClick={() => { setEditingSpelling(false); setSpellingMessage(""); }}>キャンセル</button></div>
            </form>
          : <div className="detail-actions word-actions"><button type="button" onClick={() => beginSpellingEdit(selectedWord)}>綴りを修正</button><button type="button" className="delete-button" onClick={() => deleteWord(selectedWord)}>単語を削除</button></div>}
        {spellingMessage && <p className="form-message" role="status">{spellingMessage}</p>}
        {selectedWord.senses.map((sense, index) => <article className="detail-sense" key={sense.id}><div className="detail-sense-heading"><span className="part-of-speech">{sense.partOfSpeech}</span><span className="sense-number">意味 {index + 1}</span></div>{editingSenseId === sense.id ? <div className="edit-sense-form"><div className="edit-lookup">
                <button type="button" className="lookup-button" onClick={() => void lookupForEdit(selectedWord.spelling, { wordId: selectedWord.id, senseId: sense.id, stored: sense.pronunciation ?? "" })} disabled={editBusy}>{editBusy ? "検索中…" : "辞書を検索"}</button>
                {editMessage && <p className="form-message" role="status">{editMessage}</p>}
                {editLookup.japanese && editLookup.japanese.candidates.length > 0 && <div className="suggestions">
                  <span className="suggestions-label">日本語訳の候補 · {editLookup.japanese.source}</span>
                  {editLookup.japanese.candidates.map((item) => <button type="button" className="suggestion" key={item.meaning} onClick={() => {
                    if (!editMeaning.trim() || window.confirm("入力中の意味を置き換えますか？")) { setEditMeaning(item.meaning); if (item.partOfSpeech !== "other") setEditPos(item.partOfSpeech); }
                  }}>{item.meaning}</button>)}
                </div>}
                {editLookup.pronunciation && <button type="button" className="suggestion" onClick={() => {
                  if (!editPronunciation.trim() || window.confirm("入力中の発音記号を置き換えますか？")) setEditPronunciation(editLookup.pronunciation);
                }}>発音記号を反映 · {editLookup.pronunciation}</button>}
                {editLookup.groups.some((group) => group.senses.some((item) => item.example)) && <div className="suggestions">
                  <span className="suggestions-label">例文の候補</span>
                  {editLookup.groups.flatMap((group) => group.senses.filter((item) => item.example).map((item) => <button type="button" className="suggestion" key={`${group.partOfSpeech}-${item.example}`} onClick={() => {
                    if (!editExample.trim() || window.confirm("入力中の例文を置き換えますか？")) setEditExample(item.example);
                  }}>{item.example}</button>))}
                </div>}
              </div><label className="field"><span>意味</span><input value={editMeaning} onChange={(event) => setEditMeaning(event.target.value)} /></label><label className="field"><span>品詞</span><select value={editPos} onChange={(event) => setEditPos(event.target.value as PartOfSpeech)}><option value="other">未分類</option><option value="noun">名詞</option><option value="verb">動詞</option><option value="adjective">形容詞</option><option value="adverb">副詞</option><option value="preposition">前置詞</option><option value="conjunction">接続詞</option><option value="pronoun">代名詞</option><option value="interjection">間投詞</option></select></label><label className="field"><span>発音記号</span><input value={editPronunciation} onChange={(event) => setEditPronunciation(event.target.value)} /></label><label className="field"><span>例文</span><input value={editExample} onChange={(event) => setEditExample(event.target.value)} /></label><div className="detail-actions"><button onClick={() => saveSense(selectedWord.id, sense.id)}>保存</button><button className="quiet-button" onClick={() => setEditingSenseId(null)}>キャンセル</button></div></div> : <><p className="detail-meaning">{sense.meaning || "意味未登録"}</p>
        <button className="quiet-button" aria-pressed={!!sense.favorite} onClick={() => toggleFavorite(selectedWord.id, sense.id)}>
          {sense.favorite ? "★ お気に入り解除" : "☆ お気に入りに追加"}</button>{sense.pronunciation && <p className="pronunciation"><Pronunciation value={sense.pronunciation ?? ""} /></p>}{sense.example && <p className="example">“{sense.example}”</p>}
        <PronunciationPlayer spelling={selectedWord.spelling} audioUrl={sense.audioUrl}
          rate={studySettings.audioRate} onRateChange={changeAudioRate} />
        {Boolean(sense.learning.events?.some(answer => answer.mode !== "card" && answer.mode !== "legacy")) && <details className="quiz-history"><summary>クイズ履歴（{sense.learning.events!.filter(answer => answer.mode !== "card" && answer.mode !== "legacy").length} 件）</summary><ul>{[...sense.learning.events!].filter(answer => answer.mode !== "card" && answer.mode !== "legacy").reverse().map((answer, i) => <li key={answer.id ?? i}>{new Date(answer.answeredAt).toLocaleString("ja-JP")} · {answer.mode === "synonym" ? "類語" : answer.mode === "spelling" ? "スペル" : answer.mode === "listening" ? "リスニング" : answer.mode === "cloze" ? "穴埋め" : "4択"} · {answer.correct ? "正解" : "不正解"}</li>)}</ul></details>}<div className="detail-actions"><button onClick={() => beginEdit(sense)}>編集</button><button className="delete-button" onClick={() => deleteSense(selectedWord.id, sense.id)}>削除</button></div></>}</article>)}
        {newSense
          ? <form className="edit-sense-form add-sense-form" onSubmit={(event) => { event.preventDefault(); addSenseToWord(selectedWord.id); }}>
              <label className="field"><span>日本語訳</span><input value={newSense.meaning} onChange={(event) => { setNewSense({ ...newSense, meaning: event.target.value }); setNewSenseMessage(""); }} autoFocus /></label>
              <label className="field"><span>品詞</span><select value={newSense.partOfSpeech} onChange={(event) => setNewSense({ ...newSense, partOfSpeech: event.target.value as PartOfSpeech })}><option value="other">未分類</option><option value="noun">名詞</option><option value="verb">動詞</option><option value="adjective">形容詞</option><option value="adverb">副詞</option><option value="preposition">前置詞</option><option value="conjunction">接続詞</option><option value="pronoun">代名詞</option><option value="interjection">間投詞</option></select></label>
              <label className="field"><span>例文</span><input value={newSense.example} onChange={(event) => setNewSense({ ...newSense, example: event.target.value })} placeholder="英語の例文" /></label>
              <div className="detail-actions"><button type="submit">保存</button><button type="button" onClick={() => { setNewSense(null); setNewSenseMessage(""); }}>キャンセル</button></div>
            </form>
          : <div className="detail-actions"><button type="button" onClick={() => { setNewSense({ meaning: "", partOfSpeech: "other", example: "" }); setNewSenseMessage(""); }}>＋ 意味を追加</button></div>}
        {newSenseMessage && <p className="form-message" role="status">{newSenseMessage}</p>}
        {selectedWord.tags.length > 0 && <div className="detail-block"><p className="detail-label">タグ</p><div className="tag-row">{selectedWord.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div></div>}
        {selectedWord.notes.length > 0 && <div className="detail-block"><p className="detail-label">メモ</p>{selectedWord.notes.map((note, i) => <p className="detail-meaning" key={i}>{note}</p>)}</div>}
        <div className="detail-block"><p className="detail-label">関連語</p>{selectedWord.relatedWords.length ? selectedWord.relatedWords.map((link) => { const related = words.find((word) => word.id === link.wordId); return related ? <div className="related-detail" key={link.id}><button className="related-word-link" onClick={() => setSelectedId(related.id)}>{related.spelling}<small>{link.type === "synonym" ? "類語" : "対義語"}</small></button>{link.type === "synonym" && <button className="quiet-button" onClick={() => setComparisonId(selectedWord.id)}>類語を比較</button>}<button className="unlink-button" onClick={() => removeRelated(selectedWord.id, link.id)} aria-label={`${related.spelling}との関連を解除`}>解除</button></div> : null; }) : <p className="empty-state">関連語はまだありません。</p>}</div>
        <button className="modal-done" onClick={() => setSelectedId(null)}>閉じる</button></section></div>}
    {comparisonId && <ComparisonPanel words={words} rootId={comparisonId} onClose={() => setComparisonId(null)} onSave={saveComparisonNote} />}
      </main>
  );
}
