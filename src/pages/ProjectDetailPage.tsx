import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { getSession } from "../lib/auth";
import type { Project, Evidence } from "../lib/types";
import {
  ArrowLeftIcon, CameraIcon, EyeIcon, ShareIcon, CommentIcon,
  PinIcon
} from "../components/Icon";

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [evidences, setEvidences] = useState<Evidence[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    void load();
  }, [id]);

  async function load() {
    setLoading(true);
    const sess = getSession();
    if (!sess || !id) { setLoading(false); return; }

    const { data: mem } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", sess.userId)
      .eq("project_id", id)
      .maybeSingle();
    if (!mem) { navigate("/projects", { replace: true }); return; }

    const { data: p } = await supabase
      .from("projects")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    setProject((p as Project) ?? null);

    const { data: evs } = await supabase
      .from("evidences")
      .select("*")
      .eq("project_id", id)
      .order("captured_at", { ascending: false });
    setEvidences((evs as Evidence[]) ?? []);
    setLoading(false);
  }

  if (loading) {
    return (
      <>
        <header className="app-header">
          <button className="btn-ghost" onClick={() => navigate("/projects")} style={{ marginRight: "auto" }}>
            <ArrowLeftIcon size={18} />
          </button>
          <span className="muted">Chargement...</span>
        </header>
      </>
    );
  }

  if (!project) {
    return (
      <>
        <header className="app-header">
          <button className="btn-ghost" onClick={() => navigate("/projects")} style={{ marginRight: "auto" }}>
            <ArrowLeftIcon size={18} />
          </button>
          <span className="muted">Projet introuvable</span>
        </header>
      </>
    );
  }

  const total = evidences.length;
  const envoyees = evidences.filter((e) => e.status === "envoyee").length;
  const attentes = total - envoyees;

  return (
    <>
      <header className="app-header">
        <button className="btn-ghost" onClick={() => navigate("/projects")} style={{ marginRight: "auto" }}>
          <ArrowLeftIcon size={18} />
        </button>
        <h1 className="h2" style={{ flex: 1, textAlign: "center", fontSize: "1rem" }}>{project.name}</h1>
        <div style={{ width: 36 }} />
      </header>

      <section className="pad" style={{ paddingBottom: "6rem" }}>
        <div className="row" style={{ gap: "0.5rem", marginBottom: "1rem", flexWrap: "wrap" }}>
          <span className="pill">{total} preuve{total !== 1 ? "s" : ""}</span>
          {attentes > 0 && (
            <span className="pill pill--warning">{attentes} en attente</span>
          )}
        </div>

{project.address && (
          <div className="card" style={{ padding: "1rem", marginBottom: "1rem" }}>
            <div className="row" style={{ gap: "0.5rem", alignItems: "center" }}>
              <PinIcon size={16} className="muted" />
              <span style={{ fontSize: "0.875rem" }}>{project.address}</span>
            </div>
          </div>
        )}

        <Link
          to={`/projects/${id}/new`}
          className="btn-primary"
          style={{ width: "100%", textDecoration: "none", marginBottom: "1.5rem" }}
        >
          <CameraIcon size={16} />
          Nouvelle preuve
        </Link>

        <div className="card__header">Preuves</div>
        {evidences.length === 0 ? (
          <div className="empty-state" style={{ padding: "2rem 0" }}>
            <CameraIcon size={40} />
            <p>Aucune preuve</p>
            <p className="muted" style={{ fontSize: "0.8rem" }}>Capturez votre premiere photo.</p>
          </div>
        ) : (
          <div className="stack" style={{ gap: "0.75rem" }}>
            {evidences.map((ev) => (
              <div key={ev.id} className="card project-card">
                <div className="project-card__thumb">
                  <img
                    src={ev.thumbnail_url ?? ev.image_url}
                    alt=""
                    className="project-card__img"
                    loading="lazy"
                  />
                </div>
                <div className="project-card__body">
                  <div className="meta" style={{ fontSize: "0.75rem" }}>
                    {new Date(ev.captured_at).toLocaleDateString("fr-FR")} a{" "}
                    {new Date(ev.captured_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                  {ev.comment && (
                    <div className="meta" style={{ fontSize: "0.75rem", marginTop: "0.25rem" }}>
                      <CommentIcon size={12} /> {ev.comment}
                    </div>
                  )}
                  <span className={`badge ${ev.status === "envoyee" ? "badge--success" : "badge--warning"}`}>
                    {ev.status === "envoyee" ? "Envoyee" : "En attente"}
                  </span>
                  <div className="row" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
                    <a
                      href={`/report/${ev.share_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-ghost"
                      style={{ padding: "0.375rem 0.75rem", fontSize: "0.75rem" }}
                    >
                      <EyeIcon size={14} />
                      Voir
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Preuve de chantier -- ${project.name}\n${new Date(ev.captured_at).toLocaleString("fr-FR")}\n${window.location.origin}/report/${ev.share_token}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary"
                      style={{ padding: "0.375rem 0.75rem", fontSize: "0.75rem" }}
                    >
                      <ShareIcon size={14} />
                      WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
