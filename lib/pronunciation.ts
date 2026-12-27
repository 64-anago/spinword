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

const vowelLetters = "aeiouy";

// 2文字で1つの子音（音素）として振る舞う綴り。前後の音節に分断せず、
// 後続の音節側にまとめて渡す（例: ma-chine, tea-cher）。
// "th" は語により前後どちらの音節にも付きうる（gat-her / weat-her / to-get-her）ため対象外。
const consonantDigraphs = ["ch", "sh", "ph", "wh", "ck", "ng", "gh"];

/**
 * 綴りを音節候補に分割する（簡易ヒューリスティック）。
 * 母音字のまとまりを1音節の核とし、子音は次の音節側に寄せる。
 * 語末の黙字 "e"（子音+e で終わる場合）は直前の音節に含める。
 */
export function splitSpellingSyllables(spelling: string): string[] {
  const word = spelling.trim();
  if (!word) return [];
  const isVowel = (ch: string) => vowelLetters.includes(ch.toLowerCase());

  const coreRanges: Array<[number, number]> = [];
  let i = 0;
  while (i < word.length) {
    if (isVowel(word[i])) {
      const start = i;
      while (i < word.length && isVowel(word[i])) i++;
      coreRanges.push([start, i]);
    } else {
      i++;
    }
  }

  if (coreRanges.length === 0) return [word];

  // 語末の黙字 "e"（例: like, name）は独立音節にしない。
  // ただし「子音 + le」で終わる場合（apple, table, simple など）は
  // "le" 自体が独立した音節（音節的なL）になるため黙字扱いしない。
  const last = coreRanges[coreRanges.length - 1];
  const endsWithSilentE = coreRanges.length > 1 && last[1] === word.length
    && word[last[0]].toLowerCase() === "e" && last[1] - last[0] === 1;
  const endsWithConsonantLE = /[^aeiouy]le$/i.test(word);
  if (endsWithSilentE && !endsWithConsonantLE) {
    coreRanges.pop();
  }

  const boundaries: number[] = [0];
  for (let k = 1; k < coreRanges.length; k++) {
    const prevCoreEnd = coreRanges[k - 1][1];
    const nextCoreStart = coreRanges[k][0];
    const consonants = nextCoreStart - prevCoreEnd;
    const betweenSegment = word.slice(prevCoreEnd, nextCoreStart);
    const isSingleDigraph = consonants === 2 && consonantDigraphs.includes(betweenSegment.toLowerCase());

    let splitAt: number;
    if (isSingleDigraph) {
      // 2文字1音のまとまりは分断せず、丸ごと次の音節に渡す。
      splitAt = prevCoreEnd;
    } else {
      // 子音が2つ以上なら中間で分割、1つ以下なら次の音節側に寄せる。
      splitAt = consonants >= 2 ? prevCoreEnd + Math.ceil(consonants / 2) : nextCoreStart;
    }
    boundaries.push(splitAt);
  }
  boundaries.push(word.length);

  const syllables: string[] = [];
  for (let k = 0; k < boundaries.length - 1; k++) {
    const chunk = word.slice(boundaries[k], boundaries[k + 1]);
    if (chunk) syllables.push(chunk);
  }
  return syllables.length ? syllables : [word];
}

/**
 * IPA発音記号から第一強勢（ˈ）がある音節のインデックス（0始まり）を推定する。
 * "." による音節区切りがあればそれを数え、無ければ母音記号のまとまりを数える。
 */
export function stressedIpaSyllableIndex(pronunciation: string): number | null {
  const trimmed = pronunciation.trim();
  const body = trimmed.replace(/^\/|\/$/g, "");
  const stressInBody = body.indexOf("ˈ");
  if (stressInBody === -1) return null;

  if (body.includes(".")) {
    return body.slice(0, stressInBody).split(".").length - 1;
  }

  // 区切りが無い場合は、IPA母音記号のまとまりの数で近似する。
  const ipaVowels = "iɪeɛæaɑɒɔoʊuʌəɜ";
  const before = body.slice(0, stressInBody);
  let count = 0;
  let inVowel = false;
  for (const ch of before) {
    const isV = ipaVowels.includes(ch);
    if (isV && !inVowel) count++;
    inVowel = isV;
  }
  return count;
}

export type StressedSyllable = { text: string; start: number; end: number };

/**
 * 綴り（見出し語）のうち、発音記号から推定した第一強勢の音節に相当する範囲を返す。
 * 推定できない場合（発音記号が無い、1音節しかない等）は null。
 */
export function stressedSpellingSyllable(spelling: string, pronunciation: string | undefined): StressedSyllable | null {
  if (!pronunciation?.trim()) return null;
  const syllables = splitSpellingSyllables(spelling);
  if (syllables.length <= 1) return null;

  const ipaIndex = stressedIpaSyllableIndex(pronunciation);
  if (ipaIndex === null) return null;

  const index = Math.min(ipaIndex, syllables.length - 1);

  let start = 0;
  for (let k = 0; k < index; k++) start += syllables[k].length;
  const text = syllables[index];
  return { text, start, end: start + text.length };
}
