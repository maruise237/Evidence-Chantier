import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import type { Evidence, Project } from "../lib/types";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";

// Fix icône Leaflet (sinon invisible en bundling Vite).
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

    // +1 partage (analytics).
    if (shareToken) {
      void supabase.rpc("bump_shared_count", { p_token: shareToken });
    }
    setLoading(false);
  }

  if (loading) return (
    <div className="min-h-full flex items-center justify-center text-slate-500">Chargement…</div>
  );

  if (error || !evidence) return (
    <div className="min-h-full flex items-center justify-center px-6 text-center">
      <div>
        <p className="text-2xl">🔒</p>
        <p className="mt-2 text-slate-700">{error ?? "Rapport introuvable."}</p>
      </div>
    </div>
  );

  const hasGps = evidence.gps_lat != null && evidence.gps_lng != null;

  return (
    <div className="min-h-full bg-slate-50">
      <header className="bg-brand text-white px-4 py-5">
        <div className="mx-auto max-w-2xl">
          <p className="text-xs uppercase opacity-70">Preuve de chantier</p>
          <h1 className="text-xl font-bold mt-1">{project?.name ?? "Chantier"}</h1>
          {project?.address && <p className="text-sm opacity-80">{project.address}</p>}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-5 space-y-4">
        <img
          src={evidence.image_url}
          alt={`Preuve capturée le ${new Date(evidence.captured_at).toLocaleString("fr-FR")}`}
          className="w-full rounded-2xl shadow-md"
          loading="lazy"
        />

        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
          <div className="text-xs uppercase text-slate-500">Date et heure</div>
          <div className="font-mono text-sm">
            {new Date(evidence.captured_at).toLocaleString("fr-FR")}
          </div>

          {hasGps && (
            <>
              <div className="text-xs uppercase text-slate-500 pt-2">Position GPS</div>
              <div className="font-mono text-sm">
                {evidence.gps_lat!.toFixed(5)}, {evidence.gps_lng!.toFixed(5)}{" "}
                (±{evidence.gps_accuracy ? Math.round(evidence.gps_accuracy) : "?"} m)
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-200 h-64">
                <MapContainer
                  center={[evidence.gps_lat!, evidence.gps_lng!]}
                  zoom={16}
                  className="h-full w-full"
                  scrollWheelZoom={false}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[evidence.gps_lat!, evidence.gps_lng!]} icon={icon}>
                    <Popup>
                      Preuve capturée ici.<br/>
                      <a
                        href={`https://www.google.com/maps?q=${evidence.gps_lat},${evidence.gps_lng}`}
                        target="_blank" rel="noreferrer"
                      >Ouvrir dans Google Maps</a>
                    </Popup>
                  </Marker>
                </MapContainer>
              </div>
            </>
          )}

          {evidence.watermark_text && (
            <>
              <div className="text-xs uppercase text-slate-500 pt-2">Filigrane incrusté</div>
              <p className="text-xs text-slate-600 leading-relaxed">{evidence.watermark_text}</p>
            </>
          )}

          {evidence.comment && (
            <>
              <div className="text-xs uppercase text-slate-500 pt-2">Note du chef</div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{evidence.comment}</p>
            </>
          )}
        </div>

        <p className="text-[11px] text-slate-400 text-center pt-2">
          Preuve de bonne foi générée par le chef de chantier. Le filigrane est informatif et non infalsifiable.
        </p>
      </main>
    </div>
  );
}
