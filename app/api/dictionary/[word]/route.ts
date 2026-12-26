import { NextResponse } from "next/server";
import { parseJapaneseWiktionary, parseMachineTranslation } from "@/lib/japanese";
import { knownPronunciations } from "@/lib/pronunciation";

import { groupDictionarySuggestions, wiktionaryEntries, type DictionaryEntry } from "@/lib/dictionary-suggestions";

export async function GET(_request: Request, { params }: { params: Promise<{ word: string }> }) {
  const { word: rawWord } = await params;
  const word = decodeURIComponent(rawWord).trim();

  if (!/^[a-zA-Z][a-zA-Z -]*$/.test(word) || word.length > 80) {
    return NextResponse.json({ error: "英単語を入力してください。" }, { status: 400 });
  }

  const japanesePromise = lookupJapanese(word);
  const primary = await fetchJson<DictionaryEntry[]>(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, 4000);
  let entries = primary.data ?? [];
  let groups = groupDictionarySuggestions(word, entries);
  let source = "Free Dictionary API";

  // 主な辞書が停止中や未収録のときは、Wiktionaryから説明文を取得する。
  let fallbackStatus = 0;
  if (!groups.some((group) => group.senses.length)) {
    const fallback = await fetchJson<Parameters<typeof wiktionaryEntries>[0]>(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word.toLowerCase().replace(/ /g, "_"))}`, 5000);
    fallbackStatus = fallback.status;
    const found = fallback.data ? groupDictionarySuggestions(word, wiktionaryEntries(fallback.data)).filter((group) => group.senses.length) : [];
    if (found.length) {
      groups = found.map((group) => ({ ...group, senses: group.senses.slice(0, 8) }));
      source = "Wiktionary (CC BY-SA)";
    }
  }

  const japanese = await japanesePromise;

  if (!groups.length && !japanese.candidates.length) {
    if (primary.status === 404 && fallbackStatus === 404) return NextResponse.json({ error: "辞書に見つかりませんでした。手入力で登録できます。" }, { status: 404 });
    if (primary.status === 429 || fallbackStatus === 429) return NextResponse.json({ error: "辞書サービスの利用が集中しています。時間をおいて再検索するか、手入力してください。" }, { status: 429 });
    return NextResponse.json({ error: "辞書サービスに接続できませんでした。内容を入力して登録できます。" }, { status: 502 });
  }

  const phonetics = entries.flatMap((item) => item.phonetics ?? []);
  return NextResponse.json({
    spelling: word,
    pronunciation: phonetics.find((item) => item.text)?.text || entries.find((item) => item.phonetic)?.phonetic || knownPronunciations[word.toLowerCase()] || "",
    // The API documentation does not specify a license for individual recordings.
    // Keep device speech as the default until recording rights are confirmed.
    audioUrl: "",
    groups,
    source,
    japanese,
  });
}

async function lookupJapanese(word: string) {
  const title = encodeURIComponent(word.toLowerCase());
  const wiki = await fetchJson<{ parse?: { wikitext?: string } }>(`https://ja.wiktionary.org/w/api.php?action=parse&page=${title}&prop=wikitext&redirects=1&format=json&formatversion=2`, 5000);
  const candidates = parseJapaneseWiktionary(wiki.data?.parse?.wikitext ?? "");
  if (candidates.length) return { candidates, source: "Wiktionary日本語版 (CC BY-SA)" };
  const translated = await fetchJson<Parameters<typeof parseMachineTranslation>[0]>(`https://api.mymemory.translated.net/get?q=${title}&langpair=en%7Cja`, 5000);
  return { candidates: translated.data ? parseMachineTranslation(translated.data) : [], source: "MyMemory（機械翻訳）" };
}

async function fetchJson<T>(url: string, timeout: number): Promise<{ status: number; data?: T }> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "SpinWord/1.0 (https://github.com/64-anago/spinword)" },
      next: { revalidate: 60 * 60 * 24 },
      signal: AbortSignal.timeout(timeout),
    });
    return { status: response.status, data: response.ok ? (await response.json()) as T : undefined };
  } catch {
    return { status: 0 };
  }
}
