import type { Word } from "./types";
import type { SyncOperation, SyncTombstone } from "./sync";
import { latestLearningReset, migrateLearning, projectLearning } from "./learning";

export function learningResetTimes(words: Word[]): Map<string, string> {
  const times = new Map<string, string>();
  for (const word of words) for (const sense of word.senses) {
    const at = latestLearningReset(times.get(sense.id), sense.learning.resetAt);
    if (at) times.set(sense.id, at);
  }
  return times;
}

// Apply reset markers to historical snapshots as well as the current word.
export function scrubLearningOperation(operation: SyncOperation, times: Map<string, string>): SyncOperation {
  if (!times.size) return operation;
  const cleanWord = (word: Word | null | undefined): Word | null | undefined => {
    if (!word) return word;
    return { ...word, senses: word.senses.map(sense => {
      const at = latestLearningReset(times.get(sense.id), sense.learning.resetAt);
      if (!at) return sense;
      const learning = migrateLearning(sense.learning, sense.id, word.updatedAt || word.createdAt);
      return { ...sense, learning: projectLearning(learning.events ?? [], at) };
    }) };
  };
  const cleanMarker = (marker: SyncTombstone): SyncTombstone => ({
    ...marker,
    ...(marker.snapshot ? { snapshot: cleanWord(marker.snapshot)! } : {}),
    ...(marker.merge ? { merge: { ...marker.merge, targetBefore: cleanWord(marker.merge.targetBefore)! } } : {}),
  });
  return { ...operation, word: cleanWord(operation.word) ?? null, tombstones: operation.tombstones.map(cleanMarker) };
}
