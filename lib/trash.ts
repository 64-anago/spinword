import type { Word } from "./types";
import { mergeTombstones, mergeWords, type SyncOperation, type SyncTombstone } from "./sync";

export const DEFAULT_TRASH_DAYS = 30;
export function trashEntries(tombstones: SyncTombstone[]): SyncTombstone[] {
  return mergeTombstones(tombstones).filter(t => !t.state || t.state === "deleted")
    .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export function expiredTrash(tombstones: SyncTombstone[], days: number, now: number): SyncTombstone[] {
  return trashEntries(tombstones).filter(t => Date.parse(t.deletedAt) + days * 86400000 <= now);
}

export function trashOperation(entry: SyncTombstone, state: "restored" | "purged", at: string,
  id: string): SyncOperation {
  const marker: SyncTombstone = state === "purged"
    ? { entity: entry.entity, entityId: entry.entityId, wordId: entry.wordId, deletedAt: at, state }
    : { ...entry, deletedAt: at, state, snapshot: undefined, incomingLinks: undefined };
  return { id, wordId: entry.wordId, word: state === "restored" ? entry.snapshot ?? null : null,
    tombstones: [marker], createdAt: at };
}

export function restoreTrash(words: Word[], entry: SyncTombstone, at: string): Word[] {
  if (!entry.snapshot) return words;
  const snapshot = entry.snapshot;
  const existing = words.find(word => word.id === entry.wordId);
  let next: Word[];
  if (entry.entity === "word") {
    next = existing ? words.map(word => word.id === existing.id ? mergeWords(word, snapshot) : word)
      : [...words, { ...snapshot, updatedAt: at }];
    for (const { wordId, link } of entry.incomingLinks ?? []) {
      next = next.map(word => word.id !== wordId || word.relatedWords.some(item => item.wordId === link.wordId && item.type === link.type)
        ? word : { ...word, relatedWords: [...word.relatedWords, link], updatedAt: at });
    }
  } else {
    const sense = snapshot.senses.find(item => item.id === entry.entityId);
    if (!sense) return words;
    if (!existing) next = [...words, { ...snapshot, senses: [sense], updatedAt: at }];
    else next = words.map(word => word.id !== existing.id || word.senses.some(item => item.id === sense.id)
      ? word : { ...word, senses: [...word.senses, sense], updatedAt: at });
  }
  return next;
}

// Remove permanently deleted content from historical operations before storing them.
export function scrubOperation(operation: SyncOperation, markers: SyncTombstone[]): SyncOperation {
  const purged = mergeTombstones(markers).filter(t => t.state === "purged");
  const words = new Set(purged.filter(t => t.entity === "word").map(t => t.entityId));
  const senses = new Set(purged.filter(t => t.entity === "sense").map(t => t.entityId));
  function scrub(word: Word | null | undefined): Word | null {
    if (!word || words.has(word.id)) return null;
    const senseFieldUpdatedAt = Object.fromEntries(Object.entries(word.senseFieldUpdatedAt ?? {}).filter(([id]) => !senses.has(id)));
    return { ...word, senses: word.senses.filter(sense => !senses.has(sense.id)),
      ...(word.senseFieldUpdatedAt ? { senseFieldUpdatedAt } : {}),
      relatedWords: word.relatedWords.filter(link => !words.has(link.wordId)),
      ...(word.relatedWordChanges ? { relatedWordChanges: Object.fromEntries(Object.entries(word.relatedWordChanges).filter(([key]) => {
        try { return !words.has(JSON.parse(key)[1]); } catch { return true; }
      })) } : {}) };
  }
  const tombstones = (operation.tombstones ?? []).map(t => {
    if (purged.some(p => p.entity === t.entity && p.entityId === t.entityId) && t.state !== "purged")
      return { entity: t.entity, entityId: t.entityId, wordId: t.wordId, deletedAt: t.deletedAt, state: t.state };
    return { ...t, merge: t.merge && !words.has(t.merge.targetId) ? {
      ...t.merge, targetBefore: scrub(t.merge.targetBefore) ?? t.merge.targetBefore
    } : undefined, snapshot: t.snapshot ? scrub(t.snapshot) ?? undefined : undefined,
      incomingLinks: t.incomingLinks?.filter(link => !words.has(link.wordId) && !words.has(link.link.wordId)) };
  });
  return { ...operation, word: scrub(operation.word), tombstones };
}

// Imported active words receive new IDs. Reconnect archived links to those words.
export function importTrash(entries: SyncTombstone[], sourceWords: Word[], activeWords: Word[],
  existing: SyncTombstone[]): SyncTombstone[] {
  const known = new Set(existing.map(t => t.entity + ":" + t.entityId));
  const activeIds = new Set(activeWords.flatMap(w => [w.id, ...w.senses.map(s => s.id)]));
  const ids = new Map<string, string>();
  for (const source of sourceWords) {
    const target = activeWords.find(w => w.normalizedSpelling === source.normalizedSpelling);
    if (target) ids.set(source.id, target.id);
  }
  return entries.flatMap(entry => {
    const key = entry.entity + ":" + entry.entityId;
    if (!entry.snapshot || known.has(key) || activeIds.has(entry.entityId)) return [];
    known.add(key);
    const wordId = entry.entity === "sense" ? ids.get(entry.wordId) ?? entry.wordId : entry.wordId;
    const snapshot = { ...entry.snapshot, id: wordId,
      relatedWords: entry.snapshot.relatedWords.map(link => ({ ...link, wordId: ids.get(link.wordId) ?? link.wordId })) };
    const targetId = entry.merge ? ids.get(entry.merge.targetId) ?? entry.merge.targetId : undefined;
    const target = activeWords.find(w => w.id === targetId);
    const merge = entry.merge && target ? { ...entry.merge, targetId: target.id, targetBefore: target,
      senseChoices: Object.fromEntries(Object.entries(entry.merge.senseChoices).flatMap(([sourceId, oldId]) => {
        const old = entry.merge!.targetBefore.senses.find(s => s.id === oldId);
        const match = target.senses.find(s => s.meaning === old?.meaning && s.partOfSpeech === old?.partOfSpeech);
        return match ? [[sourceId, match.id]] : [];
      })) } : entry.merge;
    return [{ ...entry, wordId, snapshot, merge, incomingLinks: entry.incomingLinks?.map(({ wordId, link }) => ({
      wordId: ids.get(wordId) ?? wordId, link: { ...link, wordId: ids.get(link.wordId) ?? link.wordId }
    })) }];
  });
}

export function scrubMarkers(markers: SyncTombstone[]): SyncTombstone[] {
  return scrubOperation({ id: "", wordId: "", word: null, tombstones: mergeTombstones(markers), createdAt: "" }, markers).tombstones;
}

export function scrubWords(words: Word[], markers: SyncTombstone[]): Word[] {
  return words.flatMap(word => {
    const cleaned = scrubOperation({ id: "", wordId: word.id, word, tombstones: [], createdAt: "" }, markers).word;
    return cleaned ? [cleaned] : [];
  });
}
