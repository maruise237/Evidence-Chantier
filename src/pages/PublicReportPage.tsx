import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import type { Evidence, Project } from "../lib/types";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import { DownloadIcon, ShareIcon, BuildingIcon } from "../components/Icon";

const icon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [0, -34]
});

export default function PublicReportPage() {
  const { shareToken } = useParams<{ shareToken: string }>();
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shareToken) return;
    void load();
  }, [shareToken]);

  async function load() {
    setLoading(true);
    setError(null);
    const { data: ev, error: e1 } = await supabase
      .from("evidences")
      .select("*")
      .eq("share_token", shareToken!)
      .maybeSingle();
    if (e1 || !ev) {
      setError("Ce rapport n'existe pas ou n'est plus accessible.");
      setLoading(false);
      return;
    }
    setEvidence(ev as Evidence);
    const { data: p } = await supabase
      .from("projects")
      .select("*")
      .eq("id", (ev as Evidence).project_id)
      .maybeSingle();
    setProject(p ?? null);

    if (shareToken) {
      void supabase.rpc("bump_shared_count", { p_token: shareToken });
    }
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="pub-wrap">
        <div className="empty-state">
          <div className="muted">Chargement...</div>
        </div>
      </div>
    );
  }

  if (error || !evidence) {
    return (
      <div className="pub-wrap">
        <div className="empty-state">
          <BuildingIcon size={40} className="muted" />
          <p>{error ?? "Rapport introuvable."}</p>
        </div>
      </div>
    );
  }

  const hasGps = evidence.gps_lat != null && evidence.gps_lng != null;
  const capturedStr = new Date(evidence.captured_at).toLocaleString("fr-FR");
  const capturedDate = new Date(evidence.captured_at).toLocaleDateString("fr-FR", {
    day: "numeric", month: "long", year: "numeric"
  });
  const capturedTime = new Date(evidence.captured_at).toLocaleTimeString("fr-FR", {
    hour: "2-digit", minute: "2-digit"
  });

  const watermarkLines = evidence.watermark_text
    ? evidence.watermark_text.split("\n")
    : [];

  const waLink = project?.owner_phone
    ? `https://wa.me/${project.owner_phone.replace(/\D/g, "")}`
    : null;

  return (
    <>
      <header className="topbar">
        <div className="topbar__inner">
          <div className="pub-brand">
            <BuildingIcon size={18} />
            <span>Evidence-Chantier</span>
          </div>
          <span className="verified">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            Verifie
          </span>
        </div>
      </header>

      <main className="pub-wrap">
        <span className="muted" style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Preuve de chantier
        </span>
        <h1 className="pub-title">{project?.name ?? "Chantier"}</h1>
        {project?.address && (
          <p className="muted" style={{ fontSize: "0.875rem", lineHeight: "1.4", marginBottom: "1.5rem" }}>
            {project.address}
          </p>
        )}

        <div className="photo-frame photo-frame--wide">
          <img
            src={evidence.image_url}
            alt={`Preuve capturee le ${capturedStr}`}
            className="photo-frame__img"
            loading="lazy"
          />
          {watermarkLines.length > 0 && (
            <div className="watermark">
              {watermarkLines.map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </div>
          )}
        </div>

        <div className="report-grid">
          {hasGps && (
            <div className="map-card">
              <MapContainer
                center={[evidence.gps_lat!, evidence.gps_lng!]}
                zoom={16}
                className="h-full w-full"
                scrollWheelZoom={false}
                style={{ height: "100%", width: "100%" }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={[evidence.gps_lat!, evidence.gps_lng!]} icon={icon}>
                  <Popup>
                    Preuve capturee ici.<br />
                    <a
                      href={`https://www.google.com/maps?q=${evidence.gps_lat},${evidence.gps_lng}`}
                      target="_blank" rel="noreferrer"
                    >Ouvrir dans Google Maps</a>
                  </Popup>
                </Marker>
              </MapContainer>
            </div>
          )}

          <div className="card meta-list" style={{ margin: 0 }}>
            <div className="meta-row">
              <span className="meta-row__label">Date</span>
              <span className="meta-row__value">{capturedDate}</span>
            </div>
            <div className="meta-row">
              <span className="meta-row__label">Heure</span>
              <span className="meta-row__value">{capturedTime}</span>
            </div>
            {hasGps && (
              <div className="meta-row">
                <span className="meta-row__label">GPS</span>
                <span className="meta-row__value" style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem" }}>
                  {evidence.gps_lat!.toFixed(5)}, {evidence.gps_lng!.toFixed(5)}
                </span>
              </div>
            )}
            {evidence.gps_accuracy && (
              <div className="meta-row">
                <span className="meta-row__label">Precision</span>
                <span className="meta-row__value">+-{Math.round(evidence.gps_accuracy)} m</span>
              </div>
            )}
            {evidence.comment && (
              <div className="meta-row">
                <span className="meta-row__label">Note</span>
                <span className="meta-row__value">{evidence.comment}</span>
              </div>
            )}
          </div>
        </div>

        <div className="cta-row">
          <a
            href={evidence.image_url}
            download={`preuve-${project?.name ?? "chantier"}.jpg`}
            target="_blank"
            rel="noreferrer"
            className="btn-primary"
            style={{ flex: 1, textAlign: "center", textDecoration: "none" }}
          >
            <DownloadIcon size={16} />
            Telecharger la preuve
          </a>
          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              style={{ flex: 1, textAlign: "center", textDecoration: "none" }}
            >
              <ShareIcon size={16} />
              Contacter
            </a>
          )}
        </div>

        <p className="muted" style={{ fontSize: "0.7rem", textAlign: "center", lineHeight: "1.4", paddingTop: "1rem" }}>
          Preuve de bonne foi generee par le chef de chantier.
          Le filigrane est informatif et non infalsifiable.
        </p>
      </main>
    </>
  );
}
