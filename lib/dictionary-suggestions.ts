import type { PartOfSpeech } from "./types";
import { findClozeTarget } from "./cloze-quiz";

type Definition = { definition?: string; example?: string; synonyms?: string[]; antonyms?: string[] };
export type DictionaryEntry = {
  phonetic?: string;
  phonetics?: Array<{ text?: string; audio?: string }>;
  meanings?: Array<{ partOfSpeech?: string; definitions?: Definition[]; synonyms?: string[]; antonyms?: string[] }>;
};

export type DictionaryGroup = {
  partOfSpeech: PartOfSpeech;
  senses: Array<{ definition: string; example: string; clozeReady: boolean }>;
  synonyms: string[];
  antonyms: string[];
};

const parts = new Set<PartOfSpeech>(["noun", "verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "interjection"]);
const unique = (items: string[]) => [...new Set(items.map(s => s.trim()).filter(Boolean))];

export function groupDictionarySuggestions(word: string, entries: DictionaryEntry[]): DictionaryGroup[] {
  const groups = new Map<PartOfSpeech, DictionaryGroup>();
  for (const meaning of entries.flatMap(entry => entry.meanings ?? [])) {
    const raw = meaning.partOfSpeech?.toLowerCase() === "exclamation" ? "interjection" : meaning.partOfSpeech?.toLowerCase();
    const pos = parts.has(raw as PartOfSpeech) ? raw as PartOfSpeech : "other";
    const group = groups.get(pos) ?? { partOfSpeech: pos, senses: [], synonyms: [], antonyms: [] };
    const definitions = meaning.definitions ?? [];
    for (const item of definitions) {
      const definition = item.definition?.trim() ?? "";
      const example = item.example?.trim() ?? "";
      if (definition && !group.senses.some(s => s.definition === definition && s.example === example)) {
        group.senses.push({ definition, example, clozeReady: Boolean(example && findClozeTarget(word, example)) });
      }
    }
    group.synonyms = unique([...group.synonyms, ...meaning.synonyms ?? [], ...definitions.flatMap(d => d.synonyms ?? [])]);
    group.antonyms = unique([...group.antonyms, ...meaning.antonyms ?? [], ...definitions.flatMap(d => d.antonyms ?? [])]);
    groups.set(pos, group);
  }
  return [...groups.values()];
}
