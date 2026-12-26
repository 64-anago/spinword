import type { Word } from "./types";
import type { SenseRef } from "./quiz";
import { audioSource } from "./audio-playback";

export type ListeningQuestion = {
  source: SenseRef;
  spelling: string;
  audioUrl?: string;
  answer: string;
  options: string[];
};

const normalize = (value: string) => value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function buildListeningQuestions(words: Word[], speechAvailable: boolean, random: () => number = Math.random): ListeningQuestion[] {
  const entries = words.flatMap(word => word.senses.filter(sense => sense.meaning.trim() && sense.partOfSpeech !== "other")
    .map(sense => ({ word, sense })));
  const questions: ListeningQuestion[] = [];
  for (const { word, sense } of entries) {
    const audioUrl = audioSource(sense.audioUrl);
    if (!word.spelling.trim() || (!audioUrl && !speechAvailable)) continue;
    // A spoken word alone cannot identify one of several different meanings.
    const meanings = new Set(entries.filter(e => normalize(e.word.spelling) === normalize(word.spelling)).map(e => normalize(e.sense.meaning)));
    if (meanings.size !== 1) continue;
    const ipa = sense.pronunciation?.trim().toLowerCase();
    if (ipa && entries.some(e => e.sense.pronunciation?.trim().toLowerCase() === ipa &&
      normalize(e.sense.meaning) !== normalize(sense.meaning))) continue;
    const seen = new Set([normalize(sense.meaning)]);
    const distractors: string[] = [];
    for (const candidate of shuffle(entries, random)) {
      const meaning = normalize(candidate.sense.meaning);
      if (candidate.sense.partOfSpeech !== sense.partOfSpeech || normalize(candidate.word.spelling) === normalize(word.spelling)
        || seen.has(meaning) || word.relatedWords.some(link => link.type === "synonym" && link.wordId === candidate.word.id)
        || candidate.word.relatedWords.some(link => link.type === "synonym" && link.wordId === word.id)
        || (ipa && candidate.sense.pronunciation?.trim().toLowerCase() === ipa)) continue;
      seen.add(meaning); distractors.push(candidate.sense.meaning);
      if (distractors.length === 3) break;
    }
    if (distractors.length < 3) continue;
    questions.push({ source: { wordId: word.id, senseId: sense.id }, spelling: word.spelling,
      audioUrl, answer: sense.meaning, options: shuffle([sense.meaning, ...distractors], random) });
  }
  return shuffle(questions, random);
}

export function currentListeningQuestion(question: ListeningQuestion, words: Word[]): boolean {
  const word = words.find(w => w.id === question.source.wordId);
  return !!word && word.spelling === question.spelling &&
    word.senses.some(s => s.id === question.source.senseId && s.meaning === question.answer);
}
