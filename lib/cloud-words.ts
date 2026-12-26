import type { SupabaseClient } from "@supabase/supabase-js";
import { legacyWordOperation, type SyncOperation } from "./sync";
import type { Word } from "./types";

export async function readPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const result: T[] = [];
  const size = 500;
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    const rows = data ?? [];
    result.push(...rows);
    if (rows.length < size) return result;
  }
}

export async function loadCloudOperations(client: SupabaseClient, userId: string): Promise<SyncOperation[]> {
  const [legacy, changes] = await Promise.all([
    readPages((from, to) => client.from("wordbook_words").select("id,payload").eq("user_id", userId).order("id").range(from, to)),
    readPages((from, to) => client.from("wordbook_changes").select("id,word_id,payload,created_at").eq("user_id", userId).order("id").range(from, to)),
  ]);
  return [
    ...legacy.map((row) => legacyWordOperation(row.payload as Word)),
    ...changes.map((row) => ({
      id: row.id as string, wordId: row.word_id as string,
      word: (row.payload as SyncOperation).word ?? null,
      tombstones: (row.payload as SyncOperation).tombstones ?? [],
      createdAt: (row.payload as SyncOperation).createdAt ?? row.created_at as string,
    })),
  ];
}

// Compact historical copies after a permanent deletion. Keep the deletion marker
// so an older offline device cannot restore the removed content.
export async function compactCloudTrash(client: SupabaseClient, userId: string, markers: import("./sync").SyncTombstone[], words: Word[] = []): Promise<void> {
  const { learningResetTimes, scrubLearningOperation } = await import("./learning-reset");
  const times = learningResetTimes(words);
  if (!markers.some(t => t.state === "purged") && !times.size) return;
  const { scrubOperation } = await import("./trash");
  const changes = await readPages<{ id: string; payload: SyncOperation }>((from, to) =>
    client.from("wordbook_changes").select("id,payload").eq("user_id", userId).order("id").range(from, to));
  for (const row of changes) {
    const cleaned = scrubLearningOperation(scrubOperation(row.payload, markers), times);
    if (JSON.stringify(cleaned) === JSON.stringify(row.payload)) continue;
    const { error } = await client.from("wordbook_changes").update({ payload: cleaned }).eq("user_id", userId).eq("id", row.id);
    if (error) throw error;
  }
  const legacy = await readPages<{ id: string; payload: Word }>((from, to) =>
    client.from("wordbook_words").select("id,payload").eq("user_id", userId).order("id").range(from, to));
  for (const row of legacy) {
    const cleaned = scrubLearningOperation(scrubOperation({ id: row.id, wordId: row.id, word: row.payload, tombstones: [], createdAt: "" }, markers), times).word;
    if (JSON.stringify(cleaned) === JSON.stringify(row.payload)) continue;
    const query = cleaned ? client.from("wordbook_words").update({ payload: cleaned }) : client.from("wordbook_words").delete();
    const { error } = await query.eq("user_id", userId).eq("id", row.id);
    if (error) throw error;
  }
}
