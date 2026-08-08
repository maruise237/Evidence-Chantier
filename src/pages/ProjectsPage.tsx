import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { getSession, clearSession } from "../lib/auth";
import type { Project, Evidence } from "../lib/types";
import { BuildingIcon, PlusIcon, LogoutIcon } from "../components/Icon";

export default function ProjectsPage() {
  const nav = useNavigate();

  const [projects, setProjects] = useState<Project[]>([]);
  const [lastEvidences, setLastEvidences] = useState<Record<string, Evidence>>({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");

  useEffect(() => {
    refresh();
  }, []);

  async function refresh() {
    setLoading(true);
    const sess = getSession();
    if (!sess) { setLoading(false); return; }

    const { data: memberships, error: mErr } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", sess.userId);
    if (mErr) { console.error(mErr); setLoading(false); return; }
    const ids = (memberships ?? []).map((m) => m.project_id);
    if (ids.length === 0) { setProjects([]); setLastEvidences({}); setLoading(false); return; }

    const { data: ps } = await supabase
      .from("projects")
      .select("*")
      .in("id", ids)
      .order("updated_at", { ascending: false });

    setProjects(ps ?? []);

    const { data: evs } = await supabase
      .from("evidences")
      .select("*")
      .in("project_id", ids)
      .order("captured_at", { ascending: false });
    const last: Record<string, Evidence> = {};
    (evs ?? []).forEach((e) => { if (!last[e.project_id]) last[e.project_id] = e; });
    setLastEvidences(last);
    setLoading(false);
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const sess = getSession();
    if (!sess) return;
    setCreating(true);

    const { data: proj, error } = await supabase
      .from("projects")
      .insert({
        name: name.trim(),
        address: address.trim() || null,
        owner_name: ownerName.trim() || null,
        owner_phone: ownerPhone.trim() || null,
        created_by: sess.userId
      })
      .select("*")
      .single();
    if (error) {
      console.error(error);
      setCreating(false);
      return;
    }
    if (proj) {
      await supabase.from("project_members").insert({
        project_id: proj.id,
        user_id: sess.userId,
        role: "chef"
      });
    }
    setName(""); setAddress(""); setOwnerName(""); setOwnerPhone("");
    setShowForm(false);
    setCreating(false);
    await refresh();
  }

  function signOut() {
    clearSession();
    nav("/login");
  }

  const today = new Date();
  const dayName = today.toLocaleDateString("fr-FR", { weekday: "long" });
  const dateStr = today.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const active = projects.filter((p) => p.status !== "termine");
  const done = projects.filter((p) => p.status === "termine");

  return (
    <>
      <header className="app-header">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <span className="muted" style={{ fontSize: "0.8rem" }}>{dayName} {dateStr}</span>
            <h1 className="h2">Mes chantiers</h1>
          </div>
          <button onClick={signOut} className="icon-btn" aria-label="Deconnexion">
            <LogoutIcon size={20} />
          </button>
        </div>
        <div className="row" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
          <span className="pill">{active.length} actif{active.length !== 1 ? "s" : ""}</span>
          <span className="pill">{Object.keys(lastEvidences).length} chantier{Object.keys(lastEvidences).length !== 1 ? "s" : ""}</span>
        </div>
      </header>

      <section className="pad stack" style={{ gap: "0.75rem" }}>
        {loading ? (
          <p className="muted" style={{ textAlign: "center", padding: "2rem 0" }}>Chargement...</p>
        ) : projects.length === 0 ? (
          <div className="empty-state">
            <BuildingIcon size={40} />
            <p>Aucun chantier</p>
            <p className="muted" style={{ fontSize: "0.8rem" }}>Cree ton premier chantier pour commencer.</p>
          </div>
        ) : (
          <>
            {active.map((p) => {
              const last = lastEvidences[p.id];
              return (
                <Link to={`/projects/${p.id}`} key={p.id} className="card project-card">
                  <div className="project-card__thumb">
                    {last ? (
                      <img
                        src={last.thumbnail_url ?? last.image_url}
                        alt=""
                        className="project-card__img"
                        loading="lazy"
                      />
                    ) : (
                      <BuildingIcon size={24} className="muted" />
                    )}
                  </div>
                  <div className="project-card__body">
                    <div className="project-card__title">{p.name}</div>
                    <div className="project-card__sub">{p.address ?? "Adresse non renseignee"}</div>
                    <div className="meta" style={{ fontSize: "0.7rem", marginTop: "0.25rem" }}>
                      {last
                        ? `Derniere preuve : ${new Date(last.captured_at).toLocaleDateString("fr-FR")}`
                        : "Aucune preuve envoyee"}
                    </div>
                  </div>
                </Link>
              );
            })}

            {done.length > 0 && (
              <>
                <div className="meta" style={{ marginTop: "0.5rem", fontSize: "0.8rem" }}>
                  Termines ({done.length})
                </div>
                {done.map((p) => {
                  const last = lastEvidences[p.id];
                  return (
                    <Link to={`/projects/${p.id}`} key={p.id} className="card project-card" style={{ opacity: 0.6 }}>
                      <div className="project-card__thumb">
                        {last ? (
                          <img
                            src={last.thumbnail_url ?? last.image_url}
                            alt=""
                            className="project-card__img"
                            loading="lazy"
                          />
                        ) : (
                          <BuildingIcon size={24} className="muted" />
                        )}
                      </div>
                      <div className="project-card__body">
                        <div className="project-card__title">{p.name}</div>
                        <div className="project-card__sub">{p.address ?? ""}</div>
                      </div>
                    </Link>
                  );
                })}
              </>
            )}
          </>
        )}
      </section>

      {!showForm ? (
        <section className="pad" style={{ paddingBottom: "6rem" }}>
          <button className="btn-secondary" onClick={() => setShowForm(true)} style={{ width: "100%" }}>
            <PlusIcon size={18} />
            Nouveau chantier
          </button>
        </section>
      ) : (
        <section className="pad" style={{ paddingBottom: "6rem" }}>
          <form onSubmit={createProject} className="card stack" style={{ gap: "0.75rem" }}>
            <div className="field">
              <label className="field__label">Nom du chantier</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field__input"
                placeholder="Villa Bamako — Coulibaly"
                required
              />
            </div>
            <div className="field">
              <label className="field__label">Adresse (optionnel)</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="field__input"
                placeholder="Quartier, commune, ville"
              />
            </div>
            <div className="field">
              <label className="field__label">Proprietaire</label>
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="field__input"
                placeholder="Nom du proprietaire"
              />
            </div>
            <div className="field">
              <label className="field__label">WhatsApp proprio</label>
              <input
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                className="field__input"
                placeholder="+221 77 123 45 67"
                inputMode="tel"
              />
            </div>
            <div className="row" style={{ gap: "0.5rem" }}>
              <button type="submit" disabled={creating} className="btn-primary" style={{ flex: 1 }}>
                {creating ? "Creation..." : "Creer"}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setShowForm(false)}>
                Annuler
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
