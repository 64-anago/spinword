import type { Word } from "./types";
import { mergeAnswerEvents, migrateLearning, projectLearning, latestLearningReset } from "./learning";
import type { SyncTombstone, SyncOperation } from "./sync";

export type MergeInfo = { targetId: string; targetBefore: Word; senseChoices: Record<string, string> };

const key = (s: string) => s.trim().toLocaleLowerCase("en");
export function duplicateGroups(words: Word[]): Word[][] {
  const groups = new Map<string, Word[]>();
  for (const word of words) {
    const k = key(word.spelling);
    if (k) groups.set(k, [...(groups.get(k) ?? []), word]);
  }
  return [...groups.values()].filter(group => group.length > 1);
}

export function combineWords(target: Word, source: Word, choices: Record<string, string>): Word {
  const senses = target.senses.map(s => ({ ...s }));
  for (const sense of source.senses) {
    const match = senses.find(s => s.id === (choices[sense.id] ?? sense.id));
    if (!match) { senses.push({ ...sense }); continue; }
    const left = migrateLearning(match.learning, match.id, target.createdAt);
    const right = migrateLearning(sense.learning, sense.id, source.createdAt);
    match.learning = projectLearning(mergeAnswerEvents(left.events ?? [],
      (right.events ?? []).map(event => ({ ...event, senseId: match.id }))), latestLearningReset(left.resetAt, right.resetAt));
    match.favorite = match.favorite || sense.favorite || undefined;
    match.comparisonNote = [match.comparisonNote, sense.comparisonNote].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join("\n") || undefined;
    match.example ||= sense.example;
    match.definition ||= sense.definition;
    match.pronunciation ||= sense.pronunciation;
    match.audioUrl ||= sense.audioUrl;
  }
  const links = [...target.relatedWords, ...source.relatedWords].filter(l => l.wordId !== target.id && l.wordId !== source.id);
  return { ...target, senses, tags: [...new Set([...target.tags, ...source.tags])],
    notes: [...new Set([...target.notes, ...source.notes])],
    relatedWords: links.filter((l, i) => links.findIndex(x => x.wordId === l.wordId && x.type === l.type) === i) };
}

export function makeMergeOperation(target: Word, source: Word, choices: Record<string, string>, at: string, id: string): SyncOperation {
  return { id, wordId: source.id, word: null, createdAt: at, tombstones: [{
    entity: "word", entityId: source.id, wordId: source.id, state: "deleted", deletedAt: at,
    snapshot: source, merge: { targetId: target.id, targetBefore: target, senseChoices: choices },
  }] };
}

// Reciprocal merges choose the lexicographically smaller destination.
export function projectMerges(words: Word[], markers: SyncTombstone[]): Word[] {
  const byId = new Map(words.map(w => [w.id, w]));
  const active = markers.filter(t => t.state === "deleted" && t.merge && t.snapshot);
  const redirects = new Map(active.map(t => [t.wordId, t.merge!.targetId]));
  function destination(id: string): string {
    const path: string[] = [];
    while (redirects.has(id)) {
      if (path.includes(id)) return [...path.slice(path.indexOf(id))].sort()[0];
      path.push(id); id = redirects.get(id)!;
    }
    return id;
  }
  for (const marker of [...active].sort((a,b) => a.wordId.localeCompare(b.wordId))) {
    const dest = destination(marker.wordId);
    if (dest === marker.wordId) continue;
    const target = byId.get(dest) ?? markers.find(t => t.wordId === dest)?.snapshot ?? marker.merge!.targetBefore;
    const source = byId.get(marker.wordId) ?? marker.snapshot!;
    const choices = { ...marker.merge!.senseChoices };
    // When the destination changes in a concurrent merge, match exact meanings.
    for (const sense of source.senses) {
      if (choices[sense.id] === "separate") continue;
      if (dest === marker.merge!.targetId) continue;
      const same = target.senses.find(s => s.partOfSpeech === sense.partOfSpeech && key(s.meaning) === key(sense.meaning));
      if (same) choices[sense.id] = same.id;
      else if (!target.senses.some(s => s.id === choices[sense.id])) delete choices[sense.id];
    }
    byId.set(dest, combineWords(target, source, choices));
  }
  const hidden = new Set(active.map(t => t.wordId).filter(id => destination(id) !== id));
  return [...byId.values()].filter(w => !hidden.has(w.id)).map(w => ({ ...w,
    relatedWords: w.relatedWords.map(l => ({ ...l, wordId: destination(l.wordId) })).filter(l => l.wordId !== w.id)
  }));
}
