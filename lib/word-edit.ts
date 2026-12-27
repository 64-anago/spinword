import { normalizeSpelling, type Word } from "./types";

// 辞書API（app/api/dictionary）と同じ文字種だけを綴りとして認める。
const SPELLING_PATTERN = /^[a-zA-Z][a-zA-Z -]*$/;

export type SpellingCheck =
  | { ok: true; spelling: string; normalized: string; changesNormalized: boolean }
  | { ok: false; reason: "empty" | "invalid" | "unchanged" | "duplicate"; message: string; duplicateId?: string };

// 綴りの修正が可能かを確認する。重複は統合機能の役割なので、ここでは作らない。
export function checkSpellingChange(words: Word[], wordId: string, input: string): SpellingCheck {
  const word = words.find(item => item.id === wordId);
  if (!word) return { ok: false, reason: "invalid", message: "対象の単語が見つかりません。" };
  const spelling = input.trim().replace(/\s+/g, " ");
  if (!spelling) return { ok: false, reason: "empty", message: "英単語を入力してください。" };
  if (spelling.length > 80 || !SPELLING_PATTERN.test(spelling))
    return { ok: false, reason: "invalid", message: "英字（途中のハイフン・空白を含む）だけで入力してください。" };
  if (spelling === word.spelling) return { ok: false, reason: "unchanged", message: "綴りが変更されていません。" };
  const normalized = normalizeSpelling(spelling);
  const duplicate = words.find(item => item.id !== wordId && item.normalizedSpelling === normalized);
  if (duplicate) return { ok: false, reason: "duplicate", duplicateId: duplicate.id,
    message: `「${duplicate.spelling}」は登録済みです。同じ単語なら「重複の統合」で1つにまとめてください。` };
  return { ok: true, spelling, normalized, changesNormalized: normalized !== word.normalizedSpelling };
}

// 綴りを書き換える。音声URLは旧綴りの発音なので、綴りが変わったときだけ外す。
export function applySpelling(word: Word, check: Extract<SpellingCheck, { ok: true }>, at: string): Word {
  const senses = check.changesNormalized
    ? word.senses.map(sense => { const { audioUrl, ...rest } = sense; void audioUrl; return rest; })
    : word.senses;
  return { ...word, spelling: check.spelling, normalizedSpelling: check.normalized, senses, updatedAt: at };
}

// 単語ごと削除する。他の単語からの関連語リンクも外す（復元時はゴミ箱の記録から戻る）。
export function removeWord(words: Word[], wordId: string): Word[] {
  return words.filter(word => word.id !== wordId)
    .map(word => word.relatedWords.some(link => link.wordId === wordId)
      ? { ...word, relatedWords: word.relatedWords.filter(link => link.wordId !== wordId) } : word);
}
