import { supabase, STORAGE_BUCKET, APP_URL } from "./supabase";
import { enqueueUpload, getAllQueued, removeQueued, updateQueued } from "./offlineQueue";
import { getSession } from "./auth";
import type { Evidence, QueuedUpload } from "./types";

// ----------------------------------------------------------------------------
// Upload + persistence
// ----------------------------------------------------------------------------
// Pipeline :
//   1. Upload du Blob vers Supabase Storage (chemin evidences/<projectId>/<uuid>.jpg).
//   2. INSERT dans public.evidences (status='envoyee').
//   3. Si erreur à n'importe quelle étape → on remet en file offline.

// Upload d'un seul fichier (utilisé en online direct, et par le flush offline).
async function uploadBlob(projectId: string, blob: Blob): Promise<string> {
  const path = `${projectId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw error;

  const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return pub.publicUrl;
}

async function insertEvidenceRow(item: QueuedUpload, imageUrl: string): Promise<Evidence> {
  const session = getSession();
  const row = {
    project_id: item.projectId,
    author_id: session?.userId ?? null,
    type: "photo" as const,
    status: "envoyee" as const,
    image_url: imageUrl,
    thumbnail_url: null,
    gps_lat: item.gps?.lat ?? null,
    gps_lng: item.gps?.lng ?? null,
    gps_accuracy: item.gps?.accuracy ?? null,
    captured_at: item.capturedAt,
    watermark_text: item.watermarkText,
    comment: item.comment || null
  };
  const { data, error } = await supabase
    .from("evidences")
    .insert(row)
    .select("*")
    .single();
  if (error) throw error;
  return data as Evidence;
}

// Enqueue OU upload immédiat selon la connectivité.
export async function submitEvidence(item: QueuedUpload): Promise<
  | { status: "envoyee"; evidence: Evidence; shareUrl: string }
  | { status: "en_attente"; localId: string }
> {
  try {
    if (!navigator.onLine) throw new Error("offline");
    const url = await uploadBlob(item.projectId, item.blob);
    const ev = await insertEvidenceRow(item, url);
    return {
      status: "envoyee",
      evidence: ev,
      shareUrl: `${APP_URL}/report/${ev.share_token}`
    };
  } catch (e) {
    await enqueueUpload(item);
    return { status: "en_attente", localId: item.localId };
  }
}

// Flush de TOUTE la file : appelé au boot et sur événement 'online'.
export async function flushQueue(onProgress?: (done: number, total: number) => void) {
  const items = await getAllQueued();
  let done = 0;
  for (const item of items) {
    try {
      const url = await uploadBlob(item.projectId, item.blob);
      await insertEvidenceRow(item, url);
      await removeQueued(item.localId);
    } catch (e) {
      await updateQueued(item.localId, {
        attempts: item.attempts + 1,
        lastError: String((e as Error).message ?? e)
      });
      // Pas la peine de continuer si le réseau est down : on arrête le flush.
      if (!navigator.onLine) break;
    }
    done++;
    onProgress?.(done, items.length);
  }
}
