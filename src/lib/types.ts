// Types partagés entre client et requêtes Supabase.
// Ces types sont la source de vérité ; ils doivent rester alignés avec
// supabase/schema.sql (enums evidence_status, evidence_type).

export type EvidenceStatus = "en_attente" | "envoyee" | "echec";
export type EvidenceType = "photo" | "video" | "audio";

export interface Project {
  id: string;
  name: string;
  address?: string | null;
  owner_name?: string | null;
  owner_phone?: string | null;
  owner_email?: string | null;
  description?: string | null;
  status: "actif" | "termine" | "annule";
  start_date?: string | null;
  end_date?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Evidence {
  id: string;
  project_id: string;
  author_id?: string | null;
  type: EvidenceType;
  status: EvidenceStatus;
  image_url: string;
  thumbnail_url?: string | null;
  gps_lat?: number | null;
  gps_lng?: number | null;
  gps_accuracy?: number | null;
  captured_at: string;
  watermark_text?: string | null;
  comment?: string | null;
  share_token: string;
  shared_count: number;
  created_at: string;
  updated_at: string;
}

export interface QueuedUpload {
  // File + métadonnées capturées avant l'upload — file d'attente offline IndexedDB.
  localId: string;            // uuid v4 généré côté client
  projectId: string;
  blob: Blob;                 // photo filigrannée (JPEG)
  comment: string;
  gps: { lat: number; lng: number; accuracy: number } | null;
  capturedAt: string;         // ISO 8601 côté client
  watermarkText: string;
  attempts: number;
  lastError?: string;
  createdAt: string;
}
