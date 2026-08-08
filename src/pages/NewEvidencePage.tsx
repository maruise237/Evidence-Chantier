import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { applyWatermark } from "../lib/watermark";
import { compressForUpload } from "../lib/compression";
import { getCurrentGps } from "../lib/gps";
import { submitEvidence } from "../lib/uploadQueue";
import type { Project } from "../lib/types";

export default function NewEvidencePage(_props: { session: { userId: string; phone: string } }) {
  const { projectId } = useParams<{ projectId: string }>();
  const nav = useNavigate();

  const [project, setProject] = useState<Project | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [comment, setComment] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null); // data URL
  const [watermarkedBlob, setWatermarkedBlob] = useState<Blob | null>(null);
  const [watermarkedText, setWatermarkedText] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ shareUrl: string; status: "envoyee" | "en_attente" } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!projectId) return;
    supabase.from("projects").select("*").eq("id", projectId).maybeSingle().then(({ data }) => {
      setProject(data ?? null);
    });
    void refreshGps();
  }, [projectId]);

  async function refreshGps() {
    setGps(await getCurrentGps());
  }

  async function handleFile(file: File) {
    setError(null);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        const wm = await applyWatermark({
          image: img,
          projectName: project?.name ?? "Chantier",
          projectAddress: project?.address ?? null,
          capturedAt: new Date(),
          gps,
          authorPhone: phone()
        });
        setWatermarkedBlob(wm.blob);
        setWatermarkedText(wm.text);
        setPhotoPreview(url);
      } catch (e) {
        setError("Impossible de traiter la photo : " + (e as Error).message);
      }
    };
    img.src = url;
  }

  function phone(): string | null {
    try {
      const raw = window.localStorage.getItem("evidence.session");
      return raw ? (JSON.parse(raw).phone as string) : null;
    } catch { return null; }
  }

  async function submit() {
    if (!watermarkedBlob || !projectId) return;
    setSubmitting(true);
    setError(null);
    try {
      const compressed = await compressForUpload(watermarkedBlob);
      const item = {
        localId: crypto.randomUUID(),
        projectId,
        blob: compressed,
        comment,
        gps,
        capturedAt: new Date().toISOString(),
        watermarkText: watermarkedText,
        attempts: 0,
        createdAt: new Date().toISOString()
      };
      const r = await submitEvidence(item);
      if (r.status === "envoyee") {
        setResult({ status: "envoyee", shareUrl: r.shareUrl });
      } else {
        setResult({ status: "en_attente", shareUrl: "" });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Rendu : on a 2 états UI
  //   • pré-capture : demande GPS + bouton "Prendre la photo"
  //   • post-capture : preview filigranée + commentaire + bouton "Envoyer"
  // ───────────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      <button onClick={() => nav(-1)} className="text-xs text-slate-500">← Retour</button>
      <h1 className="text-xl font-bold text-brand">Nouvelle preuve</h1>
      {project && <p className="text-sm text-slate-500">{project.name}</p>}

      {/* Bandeau GPS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 flex items-center justify-between">
        <div>
          <div className="text-xs uppercase text-slate-500">Position GPS</div>
          {gps ? (
            <div className="text-sm font-mono">
              {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}{" "}
              <span className="text-slate-400">(±{Math.round(gps.accuracy)} m)</span>
            </div>
          ) : (
            <div className="text-sm text-slate-500">Non disponible — outdoor recommandé</div>
          )}
        </div>
        <button onClick={() => void refreshGps()} className="touch px-3 rounded-full border border-slate-300 text-xs">
          {gps ? "Actualiser" : "Réessayer"}
        </button>
      </div>

      {!photoPreview ? (
        <label className="touch flex flex-col items-center justify-center w-full aspect-[4/3] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-100 text-slate-500 cursor-pointer">
          <span aria-hidden className="text-5xl">📷</span>
          <span className="mt-2 text-sm font-semibold">Prendre une photo</span>
          <span className="text-xs">La caméra s'ouvre automatiquement</span>
          <input
            ref={videoRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
        </label>
      ) : (
        <>
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-black">
            <img src={photoPreview} alt="Aperçu" className="w-full h-auto" />
          </div>

          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Commentaire (optionnel)</span>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              maxLength={500}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange"
              placeholder="Ex. Fin de la dalle RDC, 3 ouvriers présents."
            />
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          {result ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
              {result.status === "envoyee" ? (
                <>
                  <p className="text-sm font-semibold text-emerald-700">✅ Preuve envoyée</p>
                  <p className="text-xs text-slate-600">Tu peux maintenant partager le lien au propriétaire via WhatsApp.</p>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Preuve de chantier : ${project?.name ?? ""}\n${result.shareUrl}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="touch flex items-center justify-center w-full rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                  >
                    💬 Partager via WhatsApp
                  </a>
                  <button
                    onClick={() => nav(`/projects/${projectId}`)}
                    className="touch w-full rounded-xl border border-slate-300 text-sm"
                  >
                    Retour au chantier
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-amber-700 status-en-attente">⏳ En attente d'envoi</p>
                  <p className="text-xs text-slate-600">
                    Pas de réseau — la preuve sera envoyée automatiquement dès que la connexion revient.
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              <button
                onClick={() => void submit()}
                disabled={submitting}
                className="touch w-full rounded-xl bg-brand-orange text-white text-base font-semibold active:bg-brand-orangeDark disabled:opacity-60"
              >
                {submitting ? "Envoi en cours…" : "📤 Envoyer la preuve"}
              </button>
              <button
                onClick={() => { setPhotoPreview(null); setWatermarkedBlob(null); }}
                className="touch w-full rounded-xl border border-slate-300 text-sm"
              >
                Reprendre la photo
              </button>
            </>
          )}
        </>
      )}

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
