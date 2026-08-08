import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { getSession, clearSession } from "../lib/auth";
import type { Project, Evidence } from "../lib/types";

export default function ProjectsPage({ session }: { session: { userId: string; phone: string } }) {
  const nav = useNavigate();
  // refresh `session` est utilisé pour invalider en cas de retour login
  void session;

  void getSession(); // ensure clé
  const [projects, setProjects] = useState<Project[]>([]);
  const [lastEvidences, setLastEvidences] = useState<Record<string, Evidence>>({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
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

    // 1. projets dont je suis membre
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

    // 2. dernière preuve par projet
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
      // On s'ajoute automatiquement comme membre (chef).
      await supabase.from("project_members").insert({
        project_id: proj.id,
        user_id: sess.userId,
        role: "chef"
      });
    }
    setName(""); setAddress(""); setOwnerName(""); setOwnerPhone("");
    setCreating(false);
    await refresh();
  }

  function signOut() {
    clearSession();
    nav("/login");
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand">Mes chantiers</h1>
          <p className="text-xs text-slate-500">{projects.length} actif{projects.length !== 1 ? "s" : ""}</p>
        </div>
        <button onClick={signOut} className="touch px-3 rounded-full border border-slate-300 text-xs">Déconnexion</button>
      </header>

      <form onSubmit={createProject} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="font-semibold text-sm text-slate-700">Nouveau chantier</h2>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nom du chantier (Ex. Villa Bamako — Coulibaly)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange"
          required
        />
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Adresse (optionnel)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Propriétaire"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={ownerPhone}
            onChange={(e) => setOwnerPhone(e.target.value)}
            placeholder="WhatsApp proprio"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={creating}
          className="touch w-full rounded-xl bg-brand text-white text-sm font-semibold disabled:opacity-60"
        >
          {creating ? "Création…" : "Créer le chantier"}
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-slate-500">Chargement…</p>
      ) : projects.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-8">Aucun chantier — crée-en un ci-dessus.</p>
      ) : (
        <ul className="space-y-3">
          {projects.map((p) => {
            const last = lastEvidences[p.id];
            return (
              <li key={p.id}>
                <Link
                  to={`/projects/${p.id}`}
                  className="block rounded-2xl border border-slate-200 bg-white p-3 hover:border-brand-orange"
                >
                  <div className="flex gap-3">
                    {last ? (
                      <img
                        src={last.thumbnail_url ?? last.image_url}
                        alt=""
                        className="w-20 h-20 rounded-xl object-cover bg-slate-100"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-slate-100 flex items-center justify-center text-2xl">🏗️</div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-brand truncate">{p.name}</div>
                      <div className="text-xs text-slate-500 truncate">{p.address ?? "—"}</div>
                      <div className="mt-1 text-xs text-slate-400">
                        {last
                          ? `Dernière preuve : ${new Date(last.captured_at).toLocaleDateString("fr-FR")}`
                          : "Aucune preuve envoyée"}
                      </div>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
