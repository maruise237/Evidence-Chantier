import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ensureChefUser, normalizePhone, setSession, simulatedOtp, clearSession, getSession
} from "../lib/auth";
import { BuildingIcon } from "../components/Icon";

export default function LoginPage() {
  const nav = useNavigate();
  const existing = getSession();
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [name, setName] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [otp, setOtp] = useState("");
  const [expected, setExpected] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function requestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!phone.trim()) {
      setError("Saisis ton numero de telephone.");
      return;
    }
    const norm = normalizePhone(phone);
    if (norm.length < 8) {
      setError("Numero trop court.");
      return;
    }
    setPhone(norm);
    const { code } = simulatedOtp(norm);
    setExpected(code);
    setStep("otp");
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (otp.trim() !== expected) {
      setError("Code incorrect.");
      return;
    }
    setLoading(true);
    try {
const userId = await ensureChefUser(phone, name || undefined);
      const sess = { userId, phone };
      setSession(sess);
      nav("/projects");
    } catch (e) {
      setError("Echec de connexion — verifie ta configuration Supabase.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

async function signOut() {
    setSigningOut(true);
    clearSession();
    nav("/login");
  }

  return (
    <div className="app">
      <main className="app-main--bare">
        <section className="auth-stack">
          <div className="brand-lockup">
            <div className="brand-lockup__logo">
              <BuildingIcon size={32} />
            </div>
            <h1 className="brand-lockup__name">Evidence-Chantier</h1>
            <p className="brand-lockup__tagline">Preuve de chantier fiable, envoyee en un clic.</p>
          </div>

          {existing && (
            <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div className="muted" style={{ fontSize: "0.75rem" }}>Connecte</div>
                <div className="meta">{existing.phone}</div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                disabled={signingOut}
                className="btn-ghost"
                style={{ padding: "0.5rem 1rem" }}
              >
                Deconnexion
              </button>
            </div>
          )}

          {step === "phone" ? (
            <form onSubmit={requestOtp} className="stack" style={{ gap: "1rem" }}>
              <div className="field">
                <label className="field__label">Nom (optionnel)</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="field__input"
                  placeholder="Ex. Moussa Diarra"
                  autoComplete="name"
                />
              </div>

              <div className="field">
                <label className="field__label">Telephone</label>
                <div className="phone-input">
                  <span className="phone-input__prefix">+221</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="field__input"
                    style={{ flex: 1 }}
                    placeholder="77 123 45 67"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                  />
                </div>
              </div>

              {error && <p className="field__error">{error}</p>}

              <button type="submit" className="btn-primary">
                Recevoir le code
              </button>

              <p className="notice">
                Version test — toute personne qui connait ton numero peut se connecter.
                A passer sur Twilio / Africa's Talking avant facturation.
              </p>
            </form>
          ) : (
            <form onSubmit={verifyOtp} className="stack" style={{ gap: "1rem" }}>
              <p className="muted" style={{ fontSize: "0.875rem", lineHeight: "1.5" }}>
                Code envoye au <span className="meta">{phone}</span>.
                <br />
                <span className="muted" style={{ fontSize: "0.75rem" }}>
                  (Demo MVP : utilise le code <strong>123456</strong>)
                </span>
              </p>

              <div className="field">
                <label className="field__label">Code a 6 chiffres</label>
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="otp-input"
                  inputMode="numeric"
                  maxLength={6}
                  required
                />
              </div>

              {error && <p className="field__error">{error}</p>}

              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? "Connexion..." : "Valider"}
              </button>

              <button
                type="button"
                onClick={() => setStep("phone")}
                className="btn-ghost"
              >
                Modifier le numero
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
