import { normalizeSpelling, type Word } from "./types";

// Cambridge Dictionary, UK pronunciation.
export const knownPronunciations: Record<string, string> = { persist: "/pəˈsɪst/" };

export function fillKnownPronunciations(words: Word[]): Word[] {
  return words.map((word) => {
    const pronunciation = knownPronunciations[normalizeSpelling(word.spelling)];
    if (!pronunciation || !word.senses.some((sense) => !sense.pronunciation?.trim())) return word;
    return { ...word, updatedAt: new Date().toISOString(), senses: word.senses.map((sense) =>
      sense.pronunciation?.trim() ? sense : { ...sense, pronunciation }) };
  });
}
