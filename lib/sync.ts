import { projectMerges, type MergeInfo } from "./word-merge";
import type { RelatedWord, Word } from "@/lib/types";
import { SCHEMA_VERSION, mergeAnswerEvents, migrateLearning, migrateWordLearning, projectLearning, latestLearningReset } from "./learning";

export type SyncTombstone = {
  entity: "word" | "sense";
  entityId: string;
  wordId: string;
  deletedAt: string;
  state?: "deleted" | "restored" | "purged";
  snapshot?: Word;
  merge?: MergeInfo;
  incomingLinks?: Array<{ wordId: string; link: RelatedWord }>;
};

export type SyncOperation = {
  id: string;
  wordId: string;
  word: Word | null;
  tombstones: SyncTombstone[];
  createdAt: string;
};

export type OfflineSnapshot = {
  schemaVersion?: number;
  userId: string;
  words: Word[];
  pendingOperations: SyncOperation[];
  tombstones: SyncTombstone[];
};

const wordFields = ["spelling", "normalizedSpelling", "tags", "notes", "relatedWords"] as const;
const senseFields = ["partOfSpeech", "meaning", "pronunciation", "audioUrl", "example", "definition", "comparisonNote", "favorite", "learning"] as const;
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const linkKey = (link: RelatedWord) => JSON.stringify([link.type, link.wordId]);

function linkClocks(word: Word, fallback = word.fieldUpdatedAt?.relatedWords || word.updatedAt || word.createdAt) {
  const clocks = { ...(word.relatedWordChanges ?? {}) };
  for (const link of word.relatedWords) {
    const key = linkKey(link);
    if (!clocks[key]) clocks[key] = { at: fallback, deleted: false };
  }
  return clocks;
}

function mergeLinks(a: Word, b: Word): Pick<Word, "relatedWords" | "relatedWordChanges"> | null {
  // Older snapshots only have a timestamp for the whole list.
  if (!a.relatedWordChanges && !b.relatedWordChanges) return null;
  const left = linkClocks(a), right = linkClocks(b);
  const changes: NonNullable<Word["relatedWordChanges"]> = {};
  const links = new Map<string, RelatedWord>();
  for (const link of [...a.relatedWords, ...b.relatedWords]) {
    const key = linkKey(link), previous = links.get(key);
    if (!previous || link.id < previous.id) links.set(key, link);
  }
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const x = left[key], y = right[key];
    changes[key] = !x ? y : !y ? x : x.at !== y.at ? (x.at > y.at ? x : y)
      : { at: x.at, deleted: x.deleted || y.deleted };
  }
  return {
    relatedWords: [...links.entries()].filter(([key]) => !changes[key]?.deleted)
      .sort(([x], [y]) => x.localeCompare(y)).map(([, link]) => link),
    relatedWordChanges: changes,
  };
}

function initialWordClocks(word: Word, at: string): Word {
  return {
    ...word,
    relatedWordChanges: linkClocks(word, at),
    fieldUpdatedAt: Object.fromEntries(wordFields.map((field) => [field, at])),
    senseFieldUpdatedAt: Object.fromEntries(word.senses.map((sense) => [sense.id, Object.fromEntries(senseFields.map((field) => [field, at]))])),
  };
}

function clockWord(previous: Word | undefined, next: Word, at: string): Word {
  if (!previous) return initialWordClocks(next, at);
  const fields = { ...(previous.fieldUpdatedAt ?? {}) };
  for (const field of wordFields) if (!equal(previous[field], next[field])) fields[field] = at;
  const previousSenses = new Map(previous.senses.map((sense) => [sense.id, sense]));
  const senseClocks: Record<string, Record<string, string>> = { ...(previous.senseFieldUpdatedAt ?? {}) };
  const relatedWordChanges = linkClocks(previous);
  const beforeLinks = new Set(previous.relatedWords.map(linkKey));
  const afterLinks = new Set(next.relatedWords.map(linkKey));
  for (const key of beforeLinks) if (!afterLinks.has(key)) relatedWordChanges[key] = { at, deleted: true };
  for (const key of afterLinks) if (!beforeLinks.has(key)) relatedWordChanges[key] = { at, deleted: false };
  for (const sense of next.senses) {
    const old = previousSenses.get(sense.id);
    const clocks = { ...(senseClocks[sense.id] ?? {}) };
    if (!old) for (const field of senseFields) clocks[field] = at;
    else for (const field of senseFields) if (!equal(old[field], sense[field])) clocks[field] = at;
    senseClocks[sense.id] = clocks;
  }
  return { ...next, fieldUpdatedAt: fields, senseFieldUpdatedAt: senseClocks, relatedWordChanges };
}

function valueAtClock<T>(a: T, aAt: string, b: T, bAt: string): T {
  if (bAt !== aAt) return bAt > aAt ? b : a;
  return JSON.stringify(b) >= JSON.stringify(a) ? b : a;
}

function mergeUnique(values: string[], nextValues: string[], caseInsensitive: boolean): string[] {
  const byKey = new Map<string, string>();
  for (const item of [...values, ...nextValues]) {
    const value = item.trim();
    if (!value) continue;
    const key = caseInsensitive ? value.toLocaleLowerCase("ja") : value;
    const existing = byKey.get(key);
    if (!existing || value.localeCompare(existing, "ja") < 0) byKey.set(key, value);
  }
  return [...byKey.entries()].sort(([a], [b]) => a.localeCompare(b, "ja")).map(([, value]) => value);
}

export function mergeWords(a: Word, b: Word): Word {
  const aFallback = a.updatedAt || a.createdAt;
  const bFallback = b.updatedAt || b.createdAt;
  const aFields = a.fieldUpdatedAt ?? {};
  const bFields = b.fieldUpdatedAt ?? {};
  const base: Word = { ...a, schemaVersion: SCHEMA_VERSION };
  for (const field of wordFields) {
    const left = a[field];
    const right = b[field];
    if (field === "tags") base.tags = mergeUnique(left as string[], right as string[], true);
    else if (field === "notes") base.notes = mergeUnique(left as string[], right as string[], false);
    else (base as unknown as Record<string, unknown>)[field] = valueAtClock(left, aFields[field] ?? aFallback, right, bFields[field] ?? bFallback);
  }
  const mergedLinks = mergeLinks(a, b);
  if (mergedLinks) Object.assign(base, mergedLinks);
  base.createdAt = a.createdAt <= b.createdAt ? a.createdAt : b.createdAt;
  base.updatedAt = a.updatedAt >= b.updatedAt ? a.updatedAt : b.updatedAt;
  base.fieldUpdatedAt = Object.fromEntries(wordFields.map((field) => [field, Math.max(Date.parse(aFields[field] ?? aFallback), Date.parse(bFields[field] ?? bFallback)) ? new Date(Math.max(Date.parse(aFields[field] ?? aFallback), Date.parse(bFields[field] ?? bFallback))).toISOString() : bFallback]));

  const aSenseClocks = a.senseFieldUpdatedAt ?? {};
  const bSenseClocks = b.senseFieldUpdatedAt ?? {};
  const senses = new Map(a.senses.map((sense) => [sense.id, { ...sense, learning: migrateLearning(sense.learning, sense.id, aFallback) }]));
  for (const right of b.senses) {
    const left = senses.get(right.id);
    if (!left) { senses.set(right.id, { ...right, learning: migrateLearning(right.learning, right.id, bFallback) }); continue; }
    const merged = { ...left };
    const leftClocks = aSenseClocks[left.id] ?? {};
    const rightClocks = bSenseClocks[right.id] ?? {};
    const fallbackLeft = aFallback;
    const fallbackRight = bFallback;
    for (const field of senseFields) {
      (merged as unknown as Record<string, unknown>)[field] = valueAtClock(
        left[field], leftClocks[field] ?? fallbackLeft, right[field], rightClocks[field] ?? fallbackRight,
      );
    }
    const leftLearning = migrateLearning(left.learning, left.id, aFallback);
    const rightLearning = migrateLearning(right.learning, right.id, bFallback);
    merged.learning = projectLearning(mergeAnswerEvents(leftLearning.events ?? [], rightLearning.events ?? []), latestLearningReset(leftLearning.resetAt, rightLearning.resetAt));
    senses.set(right.id, merged);
  }
  base.senses = [...senses.values()];
  base.senseFieldUpdatedAt = {};
  for (const id of new Set([...Object.keys(aSenseClocks), ...Object.keys(bSenseClocks)])) {
    const left = aSenseClocks[id] ?? {};
    const right = bSenseClocks[id] ?? {};
    base.senseFieldUpdatedAt[id] = Object.fromEntries([...new Set([...Object.keys(left), ...Object.keys(right)])].map((field) => [field, (right[field] ?? "") > (left[field] ?? "") ? right[field] : left[field]]));
  }
  return base;
}

export function mergeTombstones(...groups: SyncTombstone[][]): SyncTombstone[] {
  const byKey = new Map<string, SyncTombstone>();
  for (const tombstone of groups.flat()) {
    const key = `${tombstone.entity}:${tombstone.entityId}`;
    const current = byKey.get(key);
    const rank = (item: SyncTombstone) => item.state === "purged" ? 3 : item.state === "deleted" || !item.state ? 2 : 1;
    if (!current || (tombstone.state === "purged" && current.state !== "purged") ||
      (current.state !== "purged" && (tombstone.deletedAt > current.deletedAt ||
        (tombstone.deletedAt === current.deletedAt && (rank(tombstone) > rank(current) ||
          (rank(tombstone) === rank(current) && ((!!tombstone.snapshot && !current.snapshot) ||
            (!!tombstone.snapshot === !!current.snapshot && JSON.stringify(tombstone) > JSON.stringify(current))))))))) byKey.set(key, tombstone);
  }
  return [...byKey.values()];
}

export function visibleWords(words: Word[], tombstones: SyncTombstone[]): Word[] {
  const wordDeletes = new Set(tombstones.filter((t) => !t.merge && t.state !== "restored" && t.entity === "word").map((t) => t.entityId));
  const senseDeletes = new Set(tombstones.filter((t) => !t.merge && t.state !== "restored" && t.entity === "sense").map((t) => t.entityId));
  return words.filter((word) => !wordDeletes.has(word.id)).map((word) => ({
    ...word,
    senses: word.senses.filter((sense) => !senseDeletes.has(sense.id)),
  }));
}

export function mergeOperations(operations: SyncOperation[]): { words: Word[]; tombstones: SyncTombstone[] } {
  const tombstones = mergeTombstones(...operations.map((operation) => operation.tombstones ?? []));
  const words = new Map<string, Word>();
  for (const operation of [...operations].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!operation.word) continue;
    const existing = words.get(operation.wordId);
    words.set(operation.wordId, existing ? mergeWords(existing, operation.word) : migrateWordLearning(operation.word));
  }
  const enriched = tombstones.map(t => {
    if (t.state === "purged" || t.state === "restored" || t.snapshot) return t;
    const snapshot = words.get(t.wordId);
    return snapshot ? { ...t, snapshot } : t;
  });
  const projected = projectMerges([...words.values()], enriched);
  return { words: visibleWords(projected, enriched.filter(t => !t.merge)), tombstones: enriched };
}

export function createLocalOperations(
  before: Word[],
  after: Word[],
): { words: Word[]; operations: SyncOperation[]; tombstones: SyncTombstone[] } {
  const now = new Date().toISOString();
  const oldById = new Map(before.map((word) => [word.id, word]));
  const newById = new Map(after.map((word) => [word.id, word]));
  const words = after.map((word) => {
    const previous = oldById.get(word.id);
    return previous && equal(previous, word) ? previous : clockWord(previous, migrateWordLearning(word), now);
  });
  const wordTombstones: SyncTombstone[] = [];
  const senseTombstones: SyncTombstone[] = [];
  for (const old of before) {
    const current = newById.get(old.id);
    if (!current) wordTombstones.push({ entity: "word", entityId: old.id, wordId: old.id, deletedAt: now, state: "deleted",
      snapshot: old, incomingLinks: before.flatMap(word => word.relatedWords.filter(link => link.wordId === old.id)
        .map(link => ({ wordId: word.id, link }))) });
    else {
      const ids = new Set(current.senses.map((sense) => sense.id));
      for (const sense of old.senses) if (!ids.has(sense.id)) senseTombstones.push({ entity: "sense", entityId: sense.id, wordId: old.id, deletedAt: now, state: "deleted", snapshot: old });
    }
  }
  const previousById = new Map(before.map((word) => [word.id, word]));
  const operations: SyncOperation[] = words.filter((word) => !equal(previousById.get(word.id), word) || !oldById.has(word.id)).map((word) => ({
    id: crypto.randomUUID(), wordId: word.id, word, tombstones: [...wordTombstones, ...senseTombstones].filter((t) => t.wordId === word.id), createdAt: now,
  }));
  for (const tombstone of wordTombstones) operations.push({ id: crypto.randomUUID(), wordId: tombstone.wordId, word: null, tombstones: [tombstone], createdAt: now });
  return { words, operations, tombstones: [...wordTombstones, ...senseTombstones] };
}

export function legacyWordOperation(word: Word): SyncOperation {
  const normalized = word.fieldUpdatedAt ? word : initialWordClocks(word, word.updatedAt || word.createdAt);
  return { id: crypto.randomUUID(), wordId: word.id, word: normalized, tombstones: [], createdAt: normalized.updatedAt || normalized.createdAt };
}
