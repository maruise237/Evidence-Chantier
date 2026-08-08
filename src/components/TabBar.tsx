import { Link, useLocation } from "react-router-dom";

// Barre de navigation basse — uniquement pour routes auth.
// Le bouton primaire "Nouvelle preuve" est plus grand et orange (cf. critique
// UX : pas de concurrence visuelle avec l'action qui génère la valeur).
export default function TabBar() {
  const { pathname } = useLocation();
  if (!pathname.startsWith("/projects")) return null;

  return (
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-[0_-4px_12px_rgba(15,23,42,0.06)]"
    >
      <div className="mx-auto max-w-md flex items-end justify-around pb-[env(safe-area-inset-bottom)]">
        <Link
          to="/projects"
          className={`touch flex flex-col items-center justify-center flex-1 py-2 text-xs ${
            pathname === "/projects" ? "text-brand-orange" : "text-slate-500"
          }`}
        >
          <span aria-hidden className="text-2xl leading-none">🏠</span>
          <span className="mt-1">Chantiers</span>
        </Link>

        {/* Bouton proéminent */}
        <Link
          to={(pathname.match(/^\/projects\/([^/]+)/) ? `/projects/${pathname.split("/")[2]}/new` : "/projects")}
          aria-label="Nouvelle preuve"
          className="touch -mt-6 inline-flex items-center justify-center w-16 h-16 rounded-full bg-brand-orange text-white shadow-lg shadow-orange-500/30 active:bg-brand-orangeDark"
        >
          <span aria-hidden className="text-3xl leading-none">📸</span>
        </Link>

        <Link
          to="/projects"
          className="touch flex flex-col items-center justify-center flex-1 py-2 text-xs text-slate-500"
        >
          <span aria-hidden className="text-2xl leading-none">📋</span>
          <span className="mt-1">Rapports</span>
        </Link>
      </div>
    </nav>
  );
}
