import { NextResponse } from "next/server";
import { knownPronunciations } from "@/lib/pronunciation";

import { groupDictionarySuggestions, type DictionaryEntry } from "@/lib/dictionary-suggestions";

export async function GET(_request: Request, { params }: { params: Promise<{ word: string }> }) {
  const { word: rawWord } = await params;
  const word = decodeURIComponent(rawWord).trim();

  if (!/^[a-zA-Z][a-zA-Z -]*$/.test(word) || word.length > 80) {
    return NextResponse.json({ error: "英単語を入力してください。" }, { status: 400 });
  }

  try {
    const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
      next: { revalidate: 60 * 60 * 24 },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return NextResponse.json({ error: "辞書に見つかりませんでした。手入力で登録できます。" }, { status: 404 });
    if (response.status === 429) return NextResponse.json({ error: "辞書サービスの利用が集中しています。時間をおいて再検索するか、手入力してください。" }, { status: 429 });
    if (!response.ok) return NextResponse.json({ error: "辞書サービスに接続できませんでした。" }, { status: 502 });

    const entries = (await response.json()) as DictionaryEntry[];
    const phonetics = entries.flatMap((item) => item.phonetics ?? []);
    const groups = groupDictionarySuggestions(word, entries);

    return NextResponse.json({
      spelling: word,
      pronunciation: phonetics.find((item) => item.text)?.text || entries.find((item) => item.phonetic)?.phonetic || knownPronunciations[word.toLowerCase()] || "",
      // The API documentation does not specify a license for individual recordings.
      // Keep device speech as the default until recording rights are confirmed.
      audioUrl: "",
      groups,
    });
  } catch {
    return NextResponse.json({ error: "辞書サービスに接続できませんでした。内容を入力して登録できます。" }, { status: 502 });
  }
}
