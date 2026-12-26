import type { Word } from "./types";

const learning = { correctCount: 0, incorrectCount: 0, consecutiveCorrect: 0 };

export const mockWords: Word[] = [
  {
    id: "word-001",
    spelling: "bright",
    normalizedSpelling: "bright",
    senses: [
      {
        id: "sense-001",
        partOfSpeech: "adjective",
        meaning: "明るい、輝いている",
        pronunciation: "/braɪt/",
        example: "The room is bright in the morning.",
        learning: { ...learning },
      },
      {
        id: "sense-002",
        partOfSpeech: "adjective",
        meaning: "頭のいい、賢い",
        example: "She is a bright student.",
        learning: { ...learning },
      },
    ],
    tags: ["学校", "形容詞"],
    notes: [],
    relatedWords: [],
    createdAt: "2026-12-12T00:00:00.000Z",
    updatedAt: "2026-12-12T00:00:00.000Z",
  },
  {
    id: "word-002",
    spelling: "gather",
    normalizedSpelling: "gather",
    senses: [
      {
        id: "sense-003",
        partOfSpeech: "verb",
        meaning: "集める、集まる",
        pronunciation: "/ˈɡæð.ər/",
        example: "We gather information for the project.",
        learning: { ...learning },
      },
    ],
    tags: ["学校", "動詞"],
    notes: [],
    relatedWords: [],
    createdAt: "2026-12-12T00:00:00.000Z",
    updatedAt: "2026-12-12T00:00:00.000Z",
  },
  {
    id: "word-003",
    spelling: "common",
    normalizedSpelling: "common",
    senses: [
      {
        id: "sense-004",
        partOfSpeech: "adjective",
        meaning: "よくある、一般的な",
        pronunciation: "/ˈkɑː.mən/",
        example: "This is a common mistake.",
        learning: { ...learning },
      },
    ],
    tags: ["学校", "形容詞"],
    notes: [],
    relatedWords: [],
    createdAt: "2026-12-12T00:00:00.000Z",
    updatedAt: "2026-12-12T00:00:00.000Z",
  },
];
