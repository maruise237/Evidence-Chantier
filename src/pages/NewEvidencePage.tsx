import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { applyWatermark } from "../lib/watermark";
import { compressForUpload } from "../lib/compression";
import { getCurrentGps } from "../lib/gps";
import { submitEvidence } from "../lib/uploadQueue";
import type { Project } from "../lib/types";
import {
  ArrowLeftIcon, CameraIcon, PinIcon, CommentIcon, CheckIcon, CloseIcon, LinkIcon, ShareIcon, ClockIcon
} from "../components/Icon";

export default function NewEvidencePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const nav = useNavigate();

  const [project, setProject] = useState<Project | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projectId ?? "");
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [comment, setComment] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [watermarkedBlob, setWatermarkedBlob] = useState<Blob | null>(null);
  const [watermarkedText, setWatermarkedText] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<"capture" | "apercu" | "succes">("capture");
  const [result, setResult] = useState<{ shareUrl: string; status: "envoyee" | "en_attente" } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeProjectId = selectedProjectId || projectId || "";

  useEffect(() => {
    if (activeProjectId) {
      supabase.from("projects").select("*").eq("id", activeProjectId).maybeSingle().then(({ data }) => {
        setProject(data ?? null);
      });
    }
    loadProjects();
    void refreshGps();
  }, [activeProjectId]);

  async function loadProjects() {
    const raw = window.localStorage.getItem("evidence.session");
    if (!raw) return;
    try {
      const sess = JSON.parse(raw);
      const { data: memberships } = await supabase
        .from("project_members")
        .select("project_id")
        .eq("user_id", sess.userId);
      const ids = (memberships ?? []).map((m: { project_id: string }) => m.project_id);
      if (ids.length === 0) { setProjects([]); return; }
      const { data: ps } = await supabase
        .from("projects")
        .select("*")
        .in("id", ids)
        .order("name");
      setProjects(ps ?? []);
    } catch { /* ignore */ }
  }

  async function refreshGps() {
    setGps(await getCurrentGps());
  }

  function phone(): string | null {
    try {
      const raw = window.localStorage.getItem("evidence.session");
      return raw ? (JSON.parse(raw).phone as string) : null;
    } catch { return null; }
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
        setStep("apercu");
      } catch (e) {
        setError("Impossible de traiter la photo : " + (e as Error).message);
      }
    };
    img.src = url;
  }

  async function submit() {
    if (!watermarkedBlob || !activeProjectId) return;
    setSubmitting(true);
    setError(null);
try {
      const compressed = await compressForUpload(watermarkedBlob);
      const item = {
        localId: crypto.randomUUID(),
        projectId: activeProjectId,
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
      setStep("succes");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

const capturedAt = new Date();
  const capturedAtStr = capturedAt.toLocaleString("fr-FR");

  const watermarkLines = watermarkedText.split("\n");

const shareUrl = result?.shareUrl
    ? `${window.location.origin}/report/${result.shareUrl.split("/report/").pop() ?? result.shareUrl}`
    : "";

  const waLink = result?.status === "envoyee" && shareUrl
    ? `https://wa.me/?text=${encodeURIComponent(`Preuve de chantier : ${project?.name ?? ""}\n${shareUrl}`)}`
    : "";

  if (step === "succes" && result) {
    return (
      <>
        <header className="app-header" style={{ textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ width: "2.5rem" }} />
            <h1 className="h2">Envoye</h1>
            <button onClick={() => nav("/projects")} className="icon-btn" aria-label="Fermer">
              <CloseIcon size={22} />
            </button>
          </div>
        </header>

        <section className="pad stack" style={{ gap: "1.5rem", alignItems: "center", paddingBottom: "6rem" }}>
          <div className="success-icon">
            <CheckIcon size={48} />
          </div>

          <div style={{ textAlign: "center" }}>
            <div className="meta" style={{ fontSize: "0.8rem", textTransform: "uppercase" }}>
              {project?.name ?? "Chantier"}
            </div>
            <h2 className="h2" style={{ margin: "0.25rem 0" }}>Preuve envoyee</h2>
            <p className="muted" style={{ fontSize: "0.875rem", lineHeight: "1.4" }}>
              {result.status === "envoyee"
                ? "La preuve a ete envoyee avec succes."
                : "La preuve sera envoyee automatiquement des que la connexion revient."}
            </p>
          </div>

          <div className="card" style={{ width: "100%" }}>
            <div className="info-row">
              <ClockIcon size={16} />
              <span className="meta">{capturedAtStr}</span>
            </div>
          </div>

          {result.status === "envoyee" && shareUrl && (
            <div className="link-card" style={{ width: "100%" }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <span className="meta" style={{ fontSize: "0.8rem", wordBreak: "break-all" }}>{shareUrl}</span>
                <button
                  className="icon-btn"
                  onClick={() => navigator.clipboard.writeText(shareUrl)}
                  aria-label="Copier le lien"
                >
                  <LinkIcon size={18} />
                </button>
              </div>
            </div>
          )}

          {result.status === "envoyee" && waLink && (
            <a href={waLink} target="_blank" rel="noreferrer" className="btn-primary" style={{ width: "100%", textAlign: "center", textDecoration: "none" }}>
              <ShareIcon size={18} />
              Partager par WhatsApp
            </a>
          )}

          {result.status === "envoyee" && shareUrl && (
            <a href={shareUrl} target="_blank" rel="noreferrer" className="btn-ghost" style={{ width: "100%", textAlign: "center", textDecoration: "none" }}>
              Voir le rapport public
            </a>
          )}

          {result.status === "en_attente" && (
            <div className="status-awaiting">
              <ClockIcon size={18} />
              <span>En attente d'envoi</span>
            </div>
          )}
        </section>
      </>
    );
  }

  return (
    <>
      <header className="app-header">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button onClick={() => nav(-1)} className="icon-btn" aria-label="Retour">
            <ArrowLeftIcon size={22} />
          </button>
          <h1 className="h2" style={{ margin: 0 }}>
            {step === "capture" ? "Nouveau rapport" : "Apercu"}
          </h1>
          <div style={{ width: "2.5rem" }} />
        </div>
      </header>

      <section className="pad stack" style={{ gap: "1rem", paddingBottom: "6rem" }}>
        {error && <p className="field__error">{error}</p>}

        {step === "capture" && (
          <>
            {projects.length > 1 && (
              <div className="field">
                <label className="field__label">Chantier</label>
                <select
                  className="select"
                  value={selectedProjectId || projectId || ""}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="gps-card">
              <PinIcon size={18} className={gps ? "accent" : "muted"} />
              <div>
                <div style={{ fontWeight: 500, fontSize: "0.875rem" }}>
                  {gps ? "Position GPS captee" : "Non disponible"}
                </div>
                {gps ? (
                  <div className="meta" style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem" }}>
                    {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}
                    <span className="muted"> (+-{Math.round(gps.accuracy)} m)</span>
                  </div>
                ) : (
                  <div className="muted" style={{ fontSize: "0.8rem" }}>Outdoor recommande</div>
                )}
              </div>
              <button onClick={() => void refreshGps()} className="icon-btn" aria-label="Actualiser GPS">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21.5 2v6h-6" />
                  <path d="M21.34 15.57a10 10 0 1 1-.57-8.38" />
                </svg>
              </button>
            </div>

            <div className="field">
              <label className="field__label">
                <CommentIcon size={14} /> Commentaire (optionnel)
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                maxLength={500}
                className="field__input"
                placeholder="Ex. Fin de la dalle RDC, 3 ouvriers presents."
              />
            </div>

            <label className="camera-zone" htmlFor="camera-input">
              <div className="shutter" />
              <div className="corner corner--tl" />
              <div className="corner corner--tr" />
              <div className="corner corner--bl" />
              <div className="corner corner--br" />
              <CameraIcon size={32} className="muted" />
              <span className="muted" style={{ fontSize: "0.8rem", marginTop: "0.5rem" }}>Appuyez pour prendre la photo</span>
              <input
                ref={videoRef}
                id="camera-input"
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

            <button
              onClick={() => videoRef.current?.click()}
              className="btn-primary"
              style={{ width: "100%" }}
            >
              <CameraIcon size={18} />
              Generer la preuve
            </button>
          </>
        )}

        {step === "apercu" && photoPreview && (
          <>
            <div className="photo-frame">
              <img src={photoPreview} alt="Apercu" className="photo-frame__img" />
              <div className="watermark">
                {watermarkLines.map((line, i) => (
                  <span key={i}>{line}</span>
                ))}
              </div>
            </div>

            <div className="card meta-list">
              <div className="meta-row">
                <span className="meta-row__label">Chantier</span>
                <span className="meta-row__value">{project?.name ?? "Chantier"}</span>
              </div>
              {project?.address && (
                <div className="meta-row">
                  <span className="meta-row__label">Adresse</span>
                  <span className="meta-row__value">{project.address}</span>
                </div>
              )}
              <div className="meta-row">
                <span className="meta-row__label">Prise de vue</span>
                <span className="meta-row__value">{capturedAtStr}</span>
              </div>
              {gps && (
                <div className="meta-row">
                  <span className="meta-row__label">Localisation</span>
                  <span className="meta-row__value" style={{ fontFamily: "var(--font-mono)" }}>
                    {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}
                  </span>
                </div>
              )}
              {comment && (
                <div className="meta-row">
                  <span className="meta-row__label">Note</span>
                  <span className="meta-row__value">{comment}</span>
                </div>
              )}
            </div>

            <button
              onClick={() => void submit()}
              disabled={submitting}
              className="btn-primary"
              style={{ width: "100%" }}
            >
              {submitting ? "Envoi en cours..." : "Envoyer la preuve"}
            </button>

            <button
              onClick={() => { setPhotoPreview(null); setWatermarkedBlob(null); setStep("capture"); }}
              className="btn-secondary"
              style={{ width: "100%" }}
            >
              Reprendre la photo
            </button>
          </>
        )}

        <canvas ref={canvasRef} className="hidden" />
      </section>
    </>
  );
}
