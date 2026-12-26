import { SCHEMA_VERSION } from "@/lib/learning";
import type { OfflineSnapshot } from "@/lib/sync";

const databaseName = "spin-word-offline";
const storeName = "snapshots";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) database.createObjectStore(storeName, { keyPath: "userId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("端末内ストレージを開けませんでした。"));
  });
}

export async function readOfflineSnapshot(userId: string): Promise<OfflineSnapshot | null> {
  if (typeof indexedDB === "undefined") return null;
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).get(userId);
    request.onsuccess = () => resolve((request.result as OfflineSnapshot | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("端末内データを読み込めませんでした。"));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("端末内データを読み込めませんでした。")); };
  });
}

export async function writeOfflineSnapshot(snapshot: OfflineSnapshot): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put({ ...snapshot, schemaVersion: SCHEMA_VERSION });
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("端末内データを保存できませんでした。")); };
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error("端末内データの保存が中断されました。")); };
  });
}
