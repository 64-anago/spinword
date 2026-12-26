export type PartOfSpeech =
  | "noun"
  | "verb"
  | "adjective"
  | "adverb"
  | "preposition"
  | "conjunction"
  | "pronoun"
  | "interjection"
  | "other";

export type RelatedWord = {
  id: string;
  wordId: string;
  type: "synonym" | "antonym";
};

export type Word = {
  schemaVersion?: number;
  id: string;
  spelling: string;
  normalizedSpelling: string;
  senses: Sense[];
  tags: string[];
  notes: string[];
  relatedWords: RelatedWord[];
  createdAt: string;
  updatedAt: string;
  fieldUpdatedAt?: Record<string, string>;
  senseFieldUpdatedAt?: Record<string, Record<string, string>>;
  relatedWordChanges?: Record<string, { at: string; deleted: boolean }>;
};

export type Sense = {
  id: string;
  partOfSpeech: PartOfSpeech;
  meaning: string;
  pronunciation?: string;
  audioUrl?: string;
  example?: string;
  definition?: string;
  comparisonNote?: string;
  favorite?: boolean;
  learning: LearningState;
};

export type AnswerMode = "card" | "multiple-choice" | "synonym" | "spelling" | "listening" | "cloze" | "legacy";

export type AnswerEvent = {
  id: string;
  senseId: string;
  mode: AnswerMode;
  correct: boolean;
  answeredAt: string;
  deviceId: string;
  legacyNextReviewAt?: string;
};

export type LearningState = {
  resetAt?: string;
  events?: AnswerEvent[];
  lastStudiedAt?: string;
  nextReviewAt?: string;
  correctCount: number;
  incorrectCount: number;
  consecutiveCorrect: number;
  studyHistory?: Array<{ id: string; correct: boolean; answeredAt: string; mode: "card" | "multiple-choice" | "synonym" }>;
  quizHistory?: Array<{ id?: string; correct: boolean; answeredAt: string; mode: "multiple-choice" | "synonym" }>;
};

export function normalizeSpelling(spelling: string): string {
  return spelling.trim().toLocaleLowerCase("en");
}
