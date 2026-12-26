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

type WiktionaryResponse = { en?: Array<{ partOfSpeech?: string; definitions?: Array<{ definition?: string; examples?: string[] }> }> };

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
const plainText = (html: string) => html
  .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, "")
  .replace(/<(ol|ul)[\s\S]*$/i, "")
  .replace(/<[^>]*>/g, "")
  .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] !== "#") return entities[code.toLowerCase()] ?? match;
    const value = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return value <= 0x10ffff ? String.fromCodePoint(value) : match;
  })
  .replace(/\s+/g, " ").trim();

export function wiktionaryEntries(data: WiktionaryResponse): DictionaryEntry[] {
  return [{ meanings: (data.en ?? []).map(item => ({
    partOfSpeech: item.partOfSpeech,
    definitions: (item.definitions ?? []).map(d => ({ definition: plainText(d.definition ?? ""), example: plainText(d.examples?.[0] ?? "") })),
  })) }];
}
