import type { PartOfSpeech } from "./types";

export type JapaneseCandidate = { meaning: string; partOfSpeech: PartOfSpeech };

const headings: Array<[RegExp, PartOfSpeech]> = [
  [/代名詞|pronoun/, "pronoun"], [/固有名詞|名詞|noun/, "noun"], [/助動詞|動詞|verb/, "verb"], [/形容詞|adj/, "adjective"],
  [/副詞|adv/, "adverb"], [/前置詞|prep/, "preposition"], [/接続詞|conj/, "conjunction"], [/間投詞|感動詞|interj/, "interjection"],
];
const japanese = /[ぁ-んァ-ヶ一-龠々]/;

function plain(line: string): string {
  let text = line.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->|<[^>]*>/g, "");
  // ふりがなは本文を残し、その他のテンプレートは取り除く。
  text = text.replace(/\{\{(?:ふりがな|ruby)\|([^|{}]*)\|[^{}]*\}\}/g, "$1");
  for (let previous = ""; previous !== text;) { previous = text; text = text.replace(/\{\{[^{}]*\}\}/g, ""); }
  return text.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/'{2,}/g, "").replace(/\s+/g, " ").trim();
}

/** 日本語版Wiktionaryの本文から、英語の節の語義を取り出す。 */
export function parseJapaneseWiktionary(wikitext: string): JapaneseCandidate[] {
  const result: JapaneseCandidate[] = [];
  let english = false;
  let partOfSpeech: PartOfSpeech = "other";
  for (const line of wikitext.split("\n")) {
    const heading = line.match(/^(={2,})\s*(.*?)\s*\1\s*$/);
    if (heading) {
      if (heading[1] === "==") english = /英語|\{\{(?:L\|)?en\}\}|\{\{eng?\}\}/.test(heading[2]);
      const found = headings.find(([pattern]) => pattern.test(heading[2]));
      if (found) partOfSpeech = found[1];
      else if (heading[1] === "==") partOfSpeech = "other";
      continue;
    }
    if (!english || !/^#(?![:*#])/.test(line)) continue;
    const meaning = plain(line.slice(1));
    if (japanese.test(meaning) && meaning.length <= 120 && !result.some((item) => item.meaning === meaning)) result.push({ meaning, partOfSpeech });
  }
  return result.slice(0, 8);
}

export function parseMachineTranslation(data: { responseStatus?: number | string; responseData?: { translatedText?: string } }): JapaneseCandidate[] {
  const meaning = data.responseData?.translatedText?.trim() ?? "";
  return Number(data.responseStatus) === 200 && japanese.test(meaning) && meaning.length <= 120 ? [{ meaning, partOfSpeech: "other" }] : [];
}
