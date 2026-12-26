import type { PartOfSpeech, Sense, Word } from "./types";
import { quizWordBank, type BankWord } from "./quiz-word-bank";

export type QuizMode = "multiple-choice" | "synonym";
export type SenseRef = { wordId: string; senseId: string };
export type QuizQuestion = {
  source: SenseRef;
  related?: SenseRef;
  prompt: string;
  context: string;
  options: string[];
  answer: string;
  optionDetails?: Array<{ meaning: string; spelling: string; supplemental: boolean }>;
};

type Entry = { word: Word; sense: Sense };
const normalize = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("en").replace(/\s+/g, " ");
const meaningTokens = (value: string) => normalize(value).split(/[、，,；;。/／・]+/).map((s) => s.trim()).filter(Boolean);
const overlaps = (a: string, b: string) => {
  const tokens = new Set(meaningTokens(a));
  return meaningTokens(b).some((token) => tokens.has(token));
};

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

// Approximate sounds for words without a recorded pronunciation.
function soundKey(word: string): string {
  return normalize(word).replace(/[^a-z]/g, "").replace(/^(kn|gn)/, "n")
    .replace(/ph/g, "f").replace(/sh|ch/g, "x").replace(/th/g, "t")
    .replace(/c(?=[eiy])/g, "s").replace(/[ckq]/g, "k").replace(/qu/g, "k")
    .replace(/e$/, "").replace(/[aeiouy]+/g, "a").replace(/(.)\1+/g, "$1");
}

function soundDistance(source: Entry, candidate: BankWord, bank: BankWord[]): number {
  const spelling = normalize(source.word.spelling);
  const known = bank.find((word) => word.spelling === spelling && word.partOfSpeech === source.sense.partOfSpeech);
  const ipa = source.sense.pronunciation?.replace(/[\/\[\]ˈˌː.\s]/g, "") || known?.pronunciation;
  const sound = ipa ? distance(ipa, candidate.pronunciation.replace(/[ˈˌː.\s]/g, "")) /
    Math.max(ipa.length, candidate.pronunciation.length, 1)
    : distance(soundKey(spelling), soundKey(candidate.spelling)) / Math.max(soundKey(spelling).length, soundKey(candidate.spelling).length, 1);
  const letters = distance(spelling, candidate.spelling) / Math.max(spelling.length, candidate.spelling.length, 1);
  return letters * 0.55 + sound * 0.45;
}

function bankEntry(item: BankWord): Entry {
  const id = `bank:${item.partOfSpeech}:${item.spelling}`;
  return {
    word: { id, spelling: item.spelling, normalizedSpelling: item.spelling, senses: [], tags: [], notes: [],
      relatedWords: [], createdAt: "", updatedAt: "" },
    sense: { id, partOfSpeech: item.partOfSpeech, meaning: item.meaning, pronunciation: item.pronunciation,
      learning: { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 } },
  };
}
function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function chooseThree(candidates: Entry[], compatible: (a: Entry, b: Entry) => boolean): Entry[] | null {
  function search(start: number, chosen: Entry[]): Entry[] | null {
    if (chosen.length === 3) return chosen;
    for (let i = start; i <= candidates.length - (3 - chosen.length); i++) {
      if (!chosen.every((entry) => compatible(entry, candidates[i]))) continue;
      const result = search(i + 1, [...chosen, candidates[i]]);
      if (result) return result;
    }
    return null;
  }
  return search(0, []);
}

// Synonym links may be one way in imported data. Treat the connected words as a group.
export function synonymGroups(words: Word[]): Map<string, Set<string>> {
  const graph = new Map(words.map((word) => [word.id, new Set<string>()]));
  for (const word of words) for (const link of word.relatedWords) {
    if (link.type !== "synonym" || !graph.has(link.wordId)) continue;
    graph.get(word.id)!.add(link.wordId);
    graph.get(link.wordId)!.add(word.id);
  }
  const groups = new Map<string, Set<string>>();
  for (const word of words) {
    if (groups.has(word.id)) continue;
    const group = new Set<string>();
    const pending = [word.id];
    while (pending.length) {
      const id = pending.pop()!;
      if (group.has(id)) continue;
      group.add(id);
      for (const neighbor of graph.get(id) ?? []) pending.push(neighbor);
    }
    for (const id of group) groups.set(id, group);
  }
  return groups;
}

export function buildQuiz(words: Word[], mode: QuizMode, random: () => number = Math.random, bank: BankWord[] = quizWordBank): QuizQuestion[] {
  const entries: Entry[] = words.flatMap((word) => word.spelling.trim()
    ? word.senses.filter((sense) => sense.meaning.trim()).map((sense) => ({ word, sense })) : []);
  const groups = synonymGroups(words);
  const entriesByGroup = new Map<Set<string>, Entry[]>();
  const tokensByGroup = new Map<Set<string>, Set<string>>();
  for (const entry of entries) {
    const group = groups.get(entry.word.id)!;
    if (!entriesByGroup.has(group)) entriesByGroup.set(group, []);
    entriesByGroup.get(group)!.push(entry);
    if (!tokensByGroup.has(group)) tokensByGroup.set(group, new Set());
    for (const token of meaningTokens(entry.sense.meaning)) tokensByGroup.get(group)!.add(token);
  }
  const groupOverlaps = (group: Set<string>, meaning: string) =>
    meaningTokens(meaning).some((token) => tokensByGroup.get(group)?.has(token));
  const conceptCache = new WeakMap<Entry, Set<string>>();
  const concepts = (entry: Entry) => {
    let found = conceptCache.get(entry);
    if (!found) {
      found = new Set(bank.filter((item) => item.partOfSpeech === entry.sense.partOfSpeech &&
        (item.spelling === normalize(entry.word.spelling) || overlaps(item.meaning, entry.sense.meaning))).map((item) => item.concept));
      conceptCache.set(entry, found);
    }
    return found;
  };
  const registeredSpellings = new Set(words.map((word) => normalize(word.spelling)));
  const directLinks = new Map(words.map((word) => [word.id, new Set<string>()]));
  for (const word of words) for (const link of word.relatedWords) {
    if (link.type !== "synonym" || !directLinks.has(link.wordId)) continue;
    directLinks.get(word.id)!.add(link.wordId);
    directLinks.get(link.wordId)!.add(word.id);
  }
  const questions: QuizQuestion[] = [];
  const ref = ({ word, sense }: Entry): SenseRef => ({ wordId: word.id, senseId: sense.id });
  const samePos = (entry: Entry, pos: PartOfSpeech) => entry.sense.partOfSpeech === pos && pos !== "other";
  const separateWords = (a: Entry, b: Entry) => normalize(a.word.spelling) !== normalize(b.word.spelling)
    && !groups.get(a.word.id)?.has(b.word.id);
  for (const source of shuffle(entries, random)) {
    if (source.sense.partOfSpeech === "other") continue;
    const group = groups.get(source.word.id) ?? new Set([source.word.id]);
    if (mode === "multiple-choice") {
      const candidates = shuffle(entries, random).filter((candidate) => {
        if (!samePos(candidate, source.sense.partOfSpeech) || group.has(candidate.word.id)
          || normalize(candidate.word.spelling) === normalize(source.word.spelling)
          || overlaps(source.sense.meaning, candidate.sense.meaning)) return false;
        // A different spelling linked to the source may share its meaning too.
        return !groupOverlaps(group, candidate.sense.meaning);
      });
      const groupEntries = entriesByGroup.get(group) ?? [];
      const sourceConcepts = new Set(groupEntries.flatMap((entry) => [...concepts(entry)]));
      const extra = shuffle(bank.filter((item) => item.partOfSpeech === source.sense.partOfSpeech
        && !registeredSpellings.has(item.spelling) && !sourceConcepts.has(item.concept)
        && !groupOverlaps(group, item.meaning)), random)
        .sort((a, b) => soundDistance(source, a, bank) - soundDistance(source, b, bank)).map(bankEntry);
      const conceptConflict = (a: Entry, b: Entry) => {
        const left = concepts(a);
        return [...concepts(b)].some((concept) => left.has(concept));
      };
      // Registered meanings come first. The bank only fills missing choices.
      const distractors = chooseThree([...candidates, ...extra], (a, b) => separateWords(a, b)
        && !overlaps(a.sense.meaning, b.sense.meaning) && !conceptConflict(a, b));
      if (!distractors) continue;
      const answer = source.sense.meaning;
      questions.push({ source: ref(source), prompt: source.word.spelling, context: source.sense.partOfSpeech,
        options: shuffle([answer, ...distractors.map((entry) => entry.sense.meaning)], random), answer,
        optionDetails: [source, ...distractors].map((entry) => ({ meaning: entry.sense.meaning,
          spelling: entry.word.spelling, supplemental: entry.word.id.startsWith("bank:") })) });
    } else {
      // Links are at word level. Avoid guessing which sense was linked when
      // either word has multiple meanings in the same part of speech.
      if (entries.filter((entry) => entry.word.id === source.word.id && samePos(entry, source.sense.partOfSpeech)).length !== 1) continue;
      const matches = shuffle(entries.filter((entry) => entry.word.id !== source.word.id
        && normalize(entry.word.spelling) !== normalize(source.word.spelling)
        && directLinks.get(source.word.id)?.has(entry.word.id) && samePos(entry, source.sense.partOfSpeech)
        && entries.filter((other) => other.word.id === entry.word.id && samePos(other, source.sense.partOfSpeech)).length === 1), random);
      for (const related of matches) {
        const excluded = new Set([normalize(source.word.spelling), normalize(related.word.spelling)]);
        const candidates = shuffle(entries, random).filter((candidate) => {
          const spelling = normalize(candidate.word.spelling);
          if (!samePos(candidate, source.sense.partOfSpeech) || group.has(candidate.word.id) || excluded.has(spelling)
            || candidate.word.senses.some((sense) => groupOverlaps(group, sense.meaning))) return false;
          return true;
        });
        const distractors = chooseThree(candidates, separateWords);
        if (!distractors) continue;
        const answer = related.word.spelling;
        questions.push({ source: ref(source), related: ref(related), prompt: source.word.spelling,
          context: `${source.sense.partOfSpeech} · ${source.sense.meaning}`,
          options: shuffle([answer, ...distractors.map((entry) => entry.word.spelling)], random), answer });
        break;
      }
    }
  }
  return questions;
}
