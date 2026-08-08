import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { getSession } from "../lib/auth";
import type { Project, Evidence } from "../lib/types";
import { ReportsIcon, EyeIcon, ShareIcon } from "../components/Icon";

type EvidenceWithProject = Evidence & { project?: Project };

export default function ReportsPage() {
  const [evidences, setEvidences] = useState<EvidenceWithProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "envoyee" | "en_attente">("all");

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const sess = getSession();
    if (!sess) { setLoading(false); return; }

    const { data: memberships } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", sess.userId);
    const ids = (memberships ?? []).map((m) => m.project_id);
    if (ids.length === 0) { setEvidences([]); setLoading(false); return; }

    const { data: projects } = await supabase
      .from("projects")
      .select("*")
      .in("id", ids);

    const projMap: Record<string, Project> = {};
    (projects ?? []).forEach((p) => { projMap[p.id] = p as Project; });

    const { data: evs } = await supabase
      .from("evidences")
      .select("*")
      .in("project_id", ids)
      .order("captured_at", { ascending: false });

    const withProjects = (evs ?? []).map((e) => ({
      ...e,
      project: projMap[e.project_id]
    }));

    setEvidences(withProjects);
    setLoading(false);
  }

  const filtered = filter === "all"
    ? evidences
    : evidences.filter((e) => e.status === filter);

  const envoyeeCount = evidences.filter((e) => e.status === "envoyee").length;
  const attenteCount = evidences.filter((e) => e.status === "en_attente").length;

  return (
    <>
      <header className="app-header">
        <h1 className="h2">Rapports</h1>
        <div className="row" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
          <span className="pill">{evidences.length} preuve{evidences.length !== 1 ? "s" : ""}</span>
          {attenteCount > 0 && (
            <span className="pill pill--warning">{attenteCount} en attente</span>
          )}
        </div>
      </header>

      <section className="pad" style={{ paddingBottom: "6rem" }}>
        <div className="row" style={{ gap: "0.5rem", marginBottom: "1rem" }}>
          <button
            className={`pill ${filter === "all" ? "pill--active" : ""}`}
            onClick={() => setFilter("all")}
          >
            Toutes
          </button>
          <button
            className={`pill ${filter === "envoyee" ? "pill--active" : ""}`}
            onClick={() => setFilter("envoyee")}
          >
            Envoyees ({envoyeeCount})
          </button>
          {attenteCount > 0 && (
            <button
              className={`pill ${filter === "en_attente" ? "pill--active" : ""}`}
              onClick={() => setFilter("en_attente")}
            >
              En attente ({attenteCount})
            </button>
          )}
        </div>

        {loading ? (
          <p className="muted" style={{ textAlign: "center", padding: "2rem 0" }}>Chargement...</p>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <ReportsIcon size={40} />
            <p>Aucun rapport</p>
            <p className="muted" style={{ fontSize: "0.8rem" }}>Les preuves apparaitront ici.</p>
          </div>
        ) : (
          <div className="stack" style={{ gap: "0.75rem" }}>
            {filtered.map((ev) => (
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
                  <div className="project-card__title">{ev.project?.name ?? "Chantier"}</div>
                  <div className="meta" style={{ fontSize: "0.75rem" }}>
                    {new Date(ev.captured_at).toLocaleDateString("fr-FR")} a {new Date(ev.captured_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                  {ev.comment && (
                    <div className="meta" style={{ fontSize: "0.75rem", marginTop: "0.25rem" }}>
                      {ev.comment}
                    </div>
                  )}
                  <div className="row" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
                    <span className={`badge ${ev.status === "envoyee" ? "badge--success" : "badge--warning"}`}>
                      {ev.status === "envoyee" ? "Envoyee" : "En attente"}
                    </span>
                  </div>
                  <div className="row" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
                    <a
                      href={`/report/${ev.share_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-ghost"
                      style={{ padding: "0.375rem 0.75rem", fontSize: "0.75rem" }}
                    >
                      <EyeIcon size={14} />
                      Apercu
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Preuve de chantier -- ${ev.project?.name ?? ""}\n${new Date(ev.captured_at).toLocaleString("fr-FR")}\n${window.location.origin}/report/${ev.share_token}`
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
