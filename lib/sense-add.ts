import type { PartOfSpeech, Word } from "./types";

export type SenseDraft = { meaning: string; partOfSpeech: PartOfSpeech; example: string; pronunciation?: string; audioUrl?: string };
type Sense = Word["senses"][number];
export type BuildSensesResult = { ok: true; senses: Sense[] } | { ok: false; message: string };

const senseKey = (partOfSpeech: string, meaning: string) => `${partOfSpeech}\u0000${meaning.trim().toLocaleLowerCase("ja")}`;

// 入力欄の内容から追加する意味を作る。完全な空欄は無視し、登録済みと同じ品詞・意味は受け付けない。
export function buildSenses(drafts: SenseDraft[], existing: Sense[], newId: () => string = () => crypto.randomUUID()): BuildSensesResult {
  const seen = new Set(existing.map(sense => senseKey(sense.partOfSpeech, sense.meaning)));
  const senses: Sense[] = [];
  for (const draft of drafts) {
    const meaning = draft.meaning.trim();
    const example = draft.example.trim();
    if (!meaning) {
      if (example) return { ok: false, message: "例文を入力した意味には、日本語訳も入力してください。" };
      continue;
    }
    const key = senseKey(draft.partOfSpeech, meaning);
    if (seen.has(key)) return { ok: false, message: `同じ品詞・意味が重複しています：${meaning}` };
    seen.add(key);
    senses.push({ id: newId(), partOfSpeech: draft.partOfSpeech, meaning, example: example || undefined,
      pronunciation: draft.pronunciation?.trim() || undefined, audioUrl: draft.audioUrl?.trim() || undefined,
      learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } });
  }
  return { ok: true, senses };
}
