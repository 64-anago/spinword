import type { Word } from "./types";

export function comparisonGroup(words: Word[], rootId: string): Word[] {
  const byId = new Map(words.map(word => [word.id, word]));
  if (!byId.has(rootId)) return [];
  const visited = new Set<string>();
  const queue = [rootId];
  while (queue.length) {
    const id = queue.shift()!;
    if (visited.has(id) || !byId.has(id)) continue;
    visited.add(id);
    for (const word of words) {
      if (word.id === id) {
        for (const link of word.relatedWords) if (link.type === "synonym") queue.push(link.wordId);
      } else if (word.relatedWords.some(link => link.type === "synonym" && link.wordId === id)) queue.push(word.id);
    }
  }
  return [...visited].map(id => byId.get(id)!);
}
