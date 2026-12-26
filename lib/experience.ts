import type { Word } from "./types";
import { learningAnswers } from "./achievements";

export const XP_PER_ANSWER = 10;
export const XP_PER_LEVEL = 100;

// One answer can be recorded against several senses in a comparison quiz.
export function learningExperience(words: Word[], archived: Word[] = []) {
  const xp = learningAnswers(words, archived).length * XP_PER_ANSWER;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const progress = xp % XP_PER_LEVEL;
  return { xp, level, progress, remaining: XP_PER_LEVEL - progress, goal: XP_PER_LEVEL };
}
