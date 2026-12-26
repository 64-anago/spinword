import type { Word } from "./types";
import type { SenseRef } from "./quiz";
import { checkSpelling, normalizeSpellingAnswer } from "./spelling-quiz";

export type ClozeQuestion = {
  source: SenseRef;
  spelling: string;
  meaning: string;
  sentence: string;
  before: string;
  after: string;
};

// Shared with dictionary suggestions so the preview follows N9's rules.
export function findClozeTarget(spelling: string, sentence: string): RegExpMatchArray | null {
  if (!/^[a-z]+(?:[-'][a-z]+)*$/i.test(spelling.trim())) return null;
  const escaped = spelling.trim().replace(/[.*+?^${}()|[\]\\]/g, "\$&");
  const pattern = new RegExp("(?<![\\p{L}\\p{N}_'’\\-])" + escaped + "(?![\\p{L}\\p{N}_'’\\-])", "giu");
  const matches = [...sentence.matchAll(pattern)];
  return matches.length === 1 ? matches[0] : null;
}

// Only the exact registered form is removed. Inflections need a separately
// registered spelling; guessing a stem can produce misleading questions.
export function buildClozeQuestions(words: Word[]): ClozeQuestion[] {
  const questions: ClozeQuestion[] = [];
  for (const word of words) for (const sense of word.senses) {
    const sentence = sense.example?.trim();
    const spelling = word.spelling.trim();
    if (!sentence || !sense.meaning.trim()) continue;
    const match = findClozeTarget(spelling, sentence);
    if (!match) continue;
    const start = match.index!;
    questions.push({ source: { wordId: word.id, senseId: sense.id }, spelling: match[0],
      meaning: sense.meaning, sentence, before: sentence.slice(0, start), after: sentence.slice(start + match[0].length) });
  }
  return questions;
}

export function checkCloze(input: string, question: ClozeQuestion) {
  return checkSpelling(input, [normalizeSpellingAnswer(question.spelling)]);
}

export function currentClozeQuestion(question: ClozeQuestion, words: Word[]): boolean {
  return buildClozeQuestions(words).some(q => q.source.wordId === question.source.wordId &&
    q.source.senseId === question.source.senseId && q.sentence === question.sentence &&
    q.spelling === question.spelling && q.meaning === question.meaning);
}
