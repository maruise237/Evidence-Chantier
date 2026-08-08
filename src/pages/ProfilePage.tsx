import { useNavigate } from "react-router-dom";
import { clearSession } from "../lib/auth";
import { getSession } from "../lib/auth";
import { ProfileIcon, LogoutIcon } from "../components/Icon";

export default function ProfilePage() {
  const navigate = useNavigate();
  const sess = getSession();

  function handleLogout() {
    clearSession();
    navigate("/login", { replace: true });
  }

  return (
    <>
      <header className="app-header">
        <h1 className="h2">Profil</h1>
      </header>

      <section className="pad" style={{ paddingBottom: "6rem" }}>
        <div className="card" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
          <div className="row" style={{ gap: "1rem", alignItems: "center" }}>
<div style={{
              width: 56, height: 56,
              borderRadius: "50%",
              background: "var(--accent)",
              display: "flex", alignItems: "center", justifyContent: "center"
            }}>
              <ProfileIcon size={24} />
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: "1.1rem" }}>
                {sess?.phone ?? "Utilisateur"}
              </div>
<div className="muted" style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
                Membre
              </div>
            </div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <div className="card__header">Informations</div>
          <div className="meta-row">
            <span className="meta-row__label">Telephone</span>
            <span className="meta-row__value">{sess?.phone ?? "--"}</span>
          </div>
<div className="meta-row">
            <span className="meta-row__label">Role</span>
            <span className="meta-row__value">Membre</span>
          </div>
          <div className="meta-row">
            <span className="meta-row__label">Utilisateur ID</span>
            <span className="meta-row__value" style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem" }}>
              {sess?.userId ?? "--"}
            </span>
          </div>
        </div>

        <button
          className="btn-primary"
          style={{ width: "100%", background: "var(--danger)", marginTop: "1.5rem" }}
          onClick={handleLogout}
        >
          <LogoutIcon size={16} />
          Se deconnecter
        </button>
      </section>
    </>
  );
}
