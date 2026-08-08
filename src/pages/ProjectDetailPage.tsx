import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import type { Project, Evidence } from "../lib/types";

export default function ProjectDetailPage(_props: { session: { userId: string; phone: string } }) {
  const { projectId } = useParams<{ projectId: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [evidences, setEvidences] = useState<Evidence[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId) return;
    void load();
  }, [projectId]);

  async function load() {
    if (!projectId) return;
    setLoading(true);
    const [{ data: p }, { data: ev }] = await Promise.all([
      supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
      supabase.from("evidences").select("*")
        .eq("project_id", projectId)
        .order("captured_at", { ascending: false })
    ]);
    setProject(p ?? null);
    setEvidences((ev ?? []) as Evidence[]);
    setLoading(false);
  }

  if (loading) return <p className="text-sm text-slate-500">Chargement…</p>;
  if (!project) return <p className="text-sm text-red-600">Chantier introuvable.</p>;

  return (
    <div className="space-y-4">
      <Link to="/projects" className="text-xs text-slate-500">← Mes chantiers</Link>
      <header>
        <h1 className="text-xl font-bold text-brand">{project.name}</h1>
        <p className="text-sm text-slate-500">{project.address ?? "Adresse non renseignée"}</p>
        {project.owner_name && (
          <p className="text-xs text-slate-400 mt-1">
            Propriétaire : {project.owner_name}
            {project.owner_phone && (
              <>
                {" · "}
                <a className="underline" href={`https://wa.me/${project.owner_phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                  {project.owner_phone}
                </a>
              </>
            )}
          </p>
        )}
      </header>

      <Link
        to={`/projects/${projectId}/new`}
        className="touch flex items-center justify-center w-full rounded-xl bg-brand-orange text-white text-base font-semibold active:bg-brand-orangeDark"
      >
        📸 Nouvelle preuve
      </Link>

      <h2 className="text-sm font-semibold text-slate-700 mt-4">
        {evidences.length} preuve{evidences.length !== 1 ? "s" : ""}
      </h2>

      {evidences.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-6">Pas encore de preuve sur ce chantier.</p>
      ) : (
        <ul className="space-y-3">
          {evidences.map((ev) => (
            <li key={ev.id} className="rounded-2xl border border-slate-200 bg-white p-3">
              <div className="flex gap-3">
                <img
                  src={ev.thumbnail_url ?? ev.image_url}
                  alt=""
                  className="w-24 h-24 rounded-xl object-cover bg-slate-100"
                  loading="lazy"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-brand truncate">
                    {ev.comment || "(sans commentaire)"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {new Date(ev.captured_at).toLocaleString("fr-FR")}
                  </div>
                  {ev.gps_lat && ev.gps_lng && (
                    <a
                      href={`https://www.google.com/maps?q=${ev.gps_lat},${ev.gps_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-brand-orange underline"
                    >
                      Voir la position
                    </a>
                  )}
                  <div className="mt-2 flex gap-2">
                    <a
                      href={`/report/${ev.share_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="touch inline-flex items-center justify-center px-3 rounded-full border border-slate-300 text-xs"
                    >
                      👁 Aperçu
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Preuve de chantier — ${project.name}\n${new Date(ev.captured_at).toLocaleString("fr-FR")}\n${window.location.origin}/report/${ev.share_token}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="touch inline-flex items-center justify-center px-3 rounded-full bg-brand text-white text-xs"
                    >
                      💬 WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
