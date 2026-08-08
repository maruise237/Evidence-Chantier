import { get, set, del, keys, createStore } from "idb-keyval";
import type { QueuedUpload } from "./types";

// File d'attente d'upload offline — IndexedDB via idb-keyval.
// Indépendante du Service Worker : on la parcourt au démarrage et on flush
// quand navigator.onLine repasse à true. Si le flush échoue, on remet en
// file avec attempts++.

let store: ReturnType<typeof createStore> | null = null;
function db() {
  if (!store) store = createStore("evidence-queue", "pending");
  return store;
}

export async function enqueueUpload(item: QueuedUpload): Promise<void> {
  await set(item.localId, item, await db());
}

export async function getAllQueued(): Promise<QueuedUpload[]> {
  const allKeys = await keys(await db());
  const out: QueuedUpload[] = [];
  for (const k of allKeys) {
    const v = await get<QueuedUpload>(k, await db());
    if (v) out.push(v);
  }
  return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeQueued(localId: string): Promise<void> {
  await del(localId, await db());
}

export async function updateQueued(localId: string, patch: Partial<QueuedUpload>): Promise<void> {
  const existing = await get<QueuedUpload>(localId, await db());
  if (!existing) return;
  await set(localId, { ...existing, ...patch }, await db());
}
