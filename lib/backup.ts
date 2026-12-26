import type { SyncTombstone } from "./sync";
import { SCHEMA_VERSION, migrateLearning, migrateWordLearning, mergeAnswerEvents, projectLearning, latestLearningReset } from "./learning";
import { normalizeSpelling, type LearningState, type PartOfSpeech, type RelatedWord, type Sense, type Word } from "./types";

const positions = new Set<PartOfSpeech>(["noun", "verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "interjection", "other"]);
const emptyLearning = (): LearningState => ({ correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 });
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string" ? v.trim() : "";
const key = (v: string) => v.normalize("NFKC").trim().toLocaleLowerCase("en").replace(/\s+/g, " ");
const date = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : undefined;
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0;
const strings = (v: unknown): string[] => Array.isArray(v) ? [...new Set(v.map(str).filter(Boolean))] : [];

export type ImportResult = { words: Word[]; issues: string[]; fatal: boolean; tombstones?: SyncTombstone[] };
export type ImportPlan = { words: Word[]; added: number; merged: number; skippedSenses: number; issues: string[] };

export function exportBackup(words: Word[], format: "json" | "csv", tombstones: SyncTombstone[] = []): string {
  words = words.map(migrateWordLearning);
  if (format === "json") return JSON.stringify({ format: "spin-word", version: SCHEMA_VERSION, schemaVersion: SCHEMA_VERSION, tombstones: tombstones.filter(t => !t.state || t.state === "deleted"), exportedAt: new Date().toISOString(),
    words: words.map((word) => ({ ...word, placeholder: word.senses.some((sense) => !sense.meaning.trim()) || undefined })) }, null, 2);
  const headers = ["wordId", "spelling", "senseId", "partOfSpeech", "meaning", "placeholder", "pronunciation", "audioUrl", "example", "definition", "comparisonNote", "favorite", "tags", "notes", "relatedWords", "learning", "createdAt", "updatedAt"];
  const rows: string[][] = [headers];
  for (const word of words) for (const sense of word.senses) rows.push([
    word.id, word.spelling, sense.id, sense.partOfSpeech, sense.meaning, sense.meaning.trim() ? "" : "true", sense.pronunciation ?? "",
    sense.audioUrl ?? "", sense.example ?? "", sense.definition ?? "", sense.comparisonNote ?? "", sense.favorite ? "true" : "false", JSON.stringify(word.tags), JSON.stringify(word.notes),
    JSON.stringify(word.relatedWords), JSON.stringify(sense.learning), word.createdAt, word.updatedAt,
  ]);
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return "\uFEFF" + rows.map((row) => row.map(escape).join(",")).join("\r\n");
}

// Handles quoted commas, escaped quotes and multiline cells.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false, closed = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; closed = true; }
      } else cell += ch;
    } else if (ch === '"' && !cell && !closed) quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; closed = false; }
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = ""; closed = false;
    } else {
      if (closed || ch === '"') throw new Error("CSVの引用符が正しくありません。");
      cell += ch;
    }
  }
  if (quoted) throw new Error("CSVの引用符が閉じていません。");
  if (cell || row.length || closed) { row.push(cell); rows.push(row); }
  return rows;
}

function learningFrom(value: unknown, senseId: string, fallbackAt: string): LearningState {
  if (!record(value)) return emptyLearning();
  const studyHistory = Array.isArray(value.studyHistory) ? value.studyHistory.flatMap((item) =>
    record(item) && str(item.id) && typeof item.correct === "boolean" && date(item.answeredAt) &&
      (item.mode === "card" || item.mode === "multiple-choice" || item.mode === "synonym")
      ? [{ id: str(item.id), correct: item.correct, answeredAt: date(item.answeredAt)!, mode: item.mode as "card" | "multiple-choice" | "synonym" }] : []) : undefined;
  const quizHistory = Array.isArray(value.quizHistory) ? value.quizHistory.flatMap((item) =>
    record(item) && typeof item.correct === "boolean" && date(item.answeredAt) &&
      (item.mode === "multiple-choice" || item.mode === "synonym")
      ? [{ id: str(item.id) || undefined, correct: item.correct, answeredAt: date(item.answeredAt)!, mode: item.mode as "multiple-choice" | "synonym" }] : []) : undefined;
  return migrateLearning({ correctCount: count(value.correctCount), incorrectCount: count(value.incorrectCount),
    consecutiveCorrect: count(value.consecutiveCorrect), lastStudiedAt: date(value.lastStudiedAt),
    nextReviewAt: date(value.nextReviewAt), resetAt: date(value.resetAt), quizHistory, studyHistory,
    events: Array.isArray(value.events) ? value.events as LearningState["events"] : undefined }, senseId, fallbackAt);
}

function validateWords(values: unknown[], issues: string[]): Word[] {
  const result: Word[] = [];
  const usedIds = new Set<string>();
  for (const [index, value] of values.entries()) {
    const label = `単語 ${index + 1}`;
    if (!record(value) || !str(value.spelling) || !Array.isArray(value.senses) || !value.senses.length) {
      issues.push(`${label}：綴りまたは意味が不足しています。`); continue;
    }
    const id = str(value.id) || `import-word-${index}`;
    if (usedIds.has(id)) { issues.push(`${label}：単語IDが重複しています。`); continue; }
    for (const field of ["tags", "notes", "relatedWords"] as const) {
      if (value[field] !== undefined && !Array.isArray(value[field])) issues.push(`${label}：${field} の形式が不正なため省略します。`);
    }
    if (value.placeholder === true) issues.push(`${label}：意味が未登録の項目を含みます。`);
    const senses: Sense[] = [];
    const senseIds = new Set<string>();
    for (const [i, item] of value.senses.entries()) {
      if (!record(item) || (!str(item.meaning) && value.placeholder !== true) || (item.partOfSpeech && !positions.has(item.partOfSpeech as PartOfSpeech))) {
        issues.push(`${label} の意味 ${i + 1}：意味または品詞の形式が不正です。`); continue;
      }
      const senseId = str(item.id) || `${id}-sense-${i}`;
      if (senseIds.has(senseId)) { issues.push(`${label}：意味IDが重複しています。`); continue; }
      senseIds.add(senseId);
      senses.push({ id: senseId, meaning: str(item.meaning), partOfSpeech: (item.partOfSpeech as PartOfSpeech) || "other",
        pronunciation: str(item.pronunciation) || undefined, audioUrl: str(item.audioUrl) || undefined,
        example: str(item.example) || undefined, definition: str(item.definition) || undefined, comparisonNote: str(item.comparisonNote) || undefined, favorite: item.favorite === true || undefined, learning: learningFrom(item.learning, senseId, date(value.updatedAt) || date(value.createdAt) || "1970-01-01T00:00:00.000Z") });
    }
    if (!senses.length) continue;
    const relatedWords: RelatedWord[] = Array.isArray(value.relatedWords) ? value.relatedWords.flatMap((link, i) =>
      record(link) && str(link.wordId) && (link.type === "synonym" || link.type === "antonym")
        ? [{ id: str(link.id) || `${id}-link-${i}`, wordId: str(link.wordId), type: link.type }] : []) : [];
    if (Array.isArray(value.relatedWords) && relatedWords.length !== value.relatedWords.length)
      issues.push(`${label}：形式が不正な関連語を省略しました。`);
    const spelling = str(value.spelling);
    const createdAt = date(value.createdAt) || new Date().toISOString();
    result.push({ id, spelling, normalizedSpelling: normalizeSpelling(spelling), senses, tags: strings(value.tags),
      notes: strings(value.notes), relatedWords, createdAt, updatedAt: date(value.updatedAt) || createdAt });
    usedIds.add(id);
  }
  return result;
}

export function readBackup(text: string, format: "json" | "csv"): ImportResult {
  const issues: string[] = [];
  try {
    let values: unknown[];
    let tombstones: SyncTombstone[] = [];
    if (format === "json") {
      const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
      if (Array.isArray(parsed)) values = parsed;
      else if (record(parsed) && parsed.format === "spin-word" && [1, 2, 3, 4, 5, SCHEMA_VERSION].includes(Number(parsed.schemaVersion ?? parsed.version)) && Array.isArray(parsed.words)) values = parsed.words;
      else throw new Error("対応するJSON形式ではありません。");
      if (record(parsed) && Array.isArray(parsed.tombstones)) {
        for (const item of parsed.tombstones) {
          if (!record(item) || (item.entity !== "word" && item.entity !== "sense") ||
            !str(item.entityId) || !str(item.wordId) || !date(item.deletedAt) ||
            (item.state !== undefined && item.state !== "deleted") || !record(item.snapshot)) continue;
          const snapshot = validateWords([item.snapshot], issues)[0];
          if (!snapshot || snapshot.id !== item.wordId ||
            (item.entity === "word" ? snapshot.id !== item.entityId : !snapshot.senses.some(s => s.id === item.entityId))) continue;
          const incomingLinks = Array.isArray(item.incomingLinks) ? item.incomingLinks.flatMap(link =>
            record(link) && str(link.wordId) && record(link.link) && str(link.link.id) && str(link.link.wordId) &&
              (link.link.type === "synonym" || link.link.type === "antonym")
              ? [{ wordId: str(link.wordId), link: { id: str(link.link.id), wordId: str(link.link.wordId), type: link.link.type as "synonym" | "antonym" } }] : []) : undefined;
          const merge = record(item.merge) && record(item.merge.targetBefore) && str(item.merge.targetId) &&
            record(item.merge.senseChoices) ? {
              targetId: str(item.merge.targetId),
              targetBefore: validateWords([item.merge.targetBefore], issues)[0],
              senseChoices: Object.fromEntries(Object.entries(item.merge.senseChoices).filter(([,v]) => typeof v === "string")) as Record<string, string>,
            } : undefined;
          tombstones.push({ entity: item.entity, entityId: str(item.entityId), wordId: str(item.wordId),
            deletedAt: date(item.deletedAt)!, state: "deleted", snapshot, incomingLinks,
            merge: merge?.targetBefore ? merge : undefined });
        }
      }
    } else {
      const [header, ...rows] = parseCsv(text);
      if (!header) throw new Error("CSVが空です。");
      const names = header.map((name) => name.trim());
      if (!names.includes("spelling") || !names.includes("meaning") || new Set(names).size !== names.length)
        throw new Error("CSVには spelling と meaning の列が必要です。列名の重複も確認してください。");
      const words = new Map<string, Record<string, unknown>>();
      for (const [i, row] of rows.entries()) {
        if (row.every((cell) => !cell.trim())) continue;
        if (row.length !== names.length) { issues.push(`CSV行 ${i + 2}：列数が一致しません。`); continue; }
        const data = Object.fromEntries(names.map((name, index) => [name, row[index]]));
        try {
          const json = (field: string, fallback: unknown) => data[field]?.trim() ? JSON.parse(data[field]) as unknown : fallback;
          const spelling = str(data.spelling);
          if (!spelling || (!str(data.meaning) && data.placeholder !== "true")) { issues.push(`CSV行 ${i + 2}：綴りまたは意味が不足しています。`); continue; }
          const group = str(data.wordId) || key(spelling);
          let word = words.get(group);
          if (word && key(str(word.spelling)) !== key(spelling)) { issues.push(`CSV行 ${i + 2}：単語IDと綴りが一致しません。`); continue; }
          const sense = { id: str(data.senseId) || `csv-sense-${i}`, partOfSpeech: str(data.partOfSpeech) || "other",
            meaning: data.meaning, pronunciation: data.pronunciation, audioUrl: data.audioUrl, example: data.example, definition: data.definition, comparisonNote: data.comparisonNote, favorite: data.favorite === "true",
            learning: json("learning", emptyLearning()) };
          if (!word) {
            word = { id: str(data.wordId) || `csv-word-${i}`, spelling, senses: [], placeholder: data.placeholder === "true",
              tags: json("tags", []), notes: json("notes", []), relatedWords: json("relatedWords", []),
              createdAt: data.createdAt, updatedAt: data.updatedAt };
            words.set(group, word);
          }
          if (data.placeholder === "true") word.placeholder = true;
          (word.senses as unknown[]).push(sense);
        } catch { issues.push(`CSV行 ${i + 2}：JSON列の形式が不正です。`); }
      }
      values = [...words.values()];
    }
    const words = validateWords(values, issues);
    return { words, issues, fatal: false, tombstones };
  } catch (error) {
    return { words: [], issues: [...issues, error instanceof Error ? error.message : "ファイル形式が不正です。"], fatal: true };
  }
}

export function planImport(existing: Word[], incoming: Word[], makeId: () => string = () => crypto.randomUUID()): ImportPlan {
  const words = existing.map((word) => ({ ...word, senses: [...word.senses], tags: [...word.tags],
    notes: [...word.notes], relatedWords: [...word.relatedWords] }));
  const original = new Map(existing.map((word) => [word.id, JSON.stringify([word.senses, word.tags, word.notes, word.relatedWords])]));
  const bySpelling = new Map(words.map((word) => [key(word.spelling), word]));
  const ids = new Map<string, string>();
  const issues: string[] = [];
  let added = 0, merged = 0, skippedSenses = 0;
  const now = new Date().toISOString();
  for (const source of incoming) {
    let target = bySpelling.get(key(source.spelling));
    if (target) {
      merged++;
      issues.push(`「${source.spelling}」は既存または取り込み内に重複しています。新しい情報のみ追加します。`);
      target.tags = [...new Set([...target.tags, ...source.tags])];
      target.notes = [...new Set([...target.notes, ...source.notes])];
    } else {
      target = { ...source, id: makeId(), senses: [], relatedWords: [], fieldUpdatedAt: undefined,
        senseFieldUpdatedAt: undefined, updatedAt: now };
      words.push(target); bySpelling.set(key(source.spelling), target); added++;
    }
    ids.set(source.id, target.id);
    for (const sense of source.senses) {
      const index = target.senses.findIndex((item) => key(item.meaning) === key(sense.meaning) && item.partOfSpeech === sense.partOfSpeech);
      const incomingLearning = migrateLearning(sense.learning, sense.id, source.updatedAt);
      if (index >= 0) {
        const existingSense = target.senses[index];
        const current = migrateLearning(existingSense.learning, existingSense.id, target.updatedAt);
        const events = (incomingLearning.events ?? []).map(event => ({ ...event, senseId: existingSense.id }));
        const learning = projectLearning(mergeAnswerEvents(current.events ?? [], events), latestLearningReset(current.resetAt, incomingLearning.resetAt));
        target.senses[index] = { ...existingSense, favorite: existingSense.favorite || sense.favorite || undefined, learning };
        skippedSenses++; continue;
      }
      const id = makeId();
      target.senses.push({ ...sense, id, learning: projectLearning((incomingLearning.events ?? []).map(event => ({ ...event, senseId: id })), incomingLearning.resetAt) });
    }
  }
  const byId = new Map(words.map((word) => [word.id, word]));
  for (const source of incoming) {
    const target = byId.get(ids.get(source.id) ?? "");
    if (!target) continue;
    for (const link of source.relatedWords) {
      const targetId = ids.get(link.wordId) ?? (byId.has(link.wordId) ? link.wordId : undefined);
      if (!targetId) { issues.push(`「${source.spelling}」の関連語を解決できませんでした。`); continue; }
      if (targetId === target.id || target.relatedWords.some((item) => item.wordId === targetId && item.type === link.type)) continue;
      target.relatedWords.push({ id: makeId(), wordId: targetId, type: link.type });
    }
  }
  for (const word of words) {
    if (original.get(word.id) !== JSON.stringify([word.senses, word.tags, word.notes, word.relatedWords])) word.updatedAt = now;
  }
  return { words, added, merged, skippedSenses, issues };
}
