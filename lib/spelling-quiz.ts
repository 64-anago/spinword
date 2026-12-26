import type { PartOfSpeech, Word } from "./types";
import type { SenseRef } from "./quiz";

export type SpellingQuestion = SenseRef & {
  meaning: string;
  partOfSpeech: PartOfSpeech;
  spelling: string;
  accepted: string[];
};

export function normalizeSpellingAnswer(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en").replace(/\s+/g, " ")
    .replace(/[’‘]/g, "'");
}

const meaningKey = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ");
const isEnglishAnswer = (value: string) => /^[a-z][a-z '.-]*$/.test(value);

export function buildSpellingQuestions(words: Word[], random: () => number = Math.random): SpellingQuestion[] {
  const groups = new Map<string, Set<string>>();
  const entries: Array<{ word: Word; sense: Word["senses"][number]; key: string }> = [];
  for (const word of words) {
    const spelling = normalizeSpellingAnswer(word.spelling);
    if (!isEnglishAnswer(spelling)) continue;
    for (const sense of word.senses) {
      const meaning = meaningKey(sense.meaning);
      if (!meaning) continue;
      const key = JSON.stringify([meaning, sense.partOfSpeech]);
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key)!.add(spelling);
      entries.push({ word, sense, key });
    }
  }
  const questions = entries.map(({ word, sense, key }) => ({
    wordId: word.id, senseId: sense.id, meaning: sense.meaning, partOfSpeech: sense.partOfSpeech,
    spelling: word.spelling, accepted: [...groups.get(key)!].sort(),
  }));
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return questions;
}

export function checkSpelling(input: string, accepted: string[]): { status: "empty" | "invalid" | "correct" | "incorrect"; normalized: string } {
  const normalized = normalizeSpellingAnswer(input);
  if (!normalized) return { status: "empty", normalized };
  if (!isEnglishAnswer(normalized)) return { status: "invalid", normalized };
  return { status: accepted.some(answer => normalizeSpellingAnswer(answer) === normalized) ? "correct" : "incorrect", normalized };
}

export function isCurrentSpellingQuestion(question: SpellingQuestion, words: Word[]): boolean {
  const word = words.find(item => item.id === question.wordId);
  const sense = word?.senses.find(item => item.id === question.senseId);
  return !!word && !!sense && word.spelling === question.spelling &&
    sense.meaning === question.meaning && sense.partOfSpeech === question.partOfSpeech;
}
