import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ensureChefUser, normalizePhone, setSession, simulatedOtp, clearSession, getSession
} from "../lib/auth";

export default function LoginPage({ onLogin }: { onLogin: (s: { userId: string; phone: string }) => void }) {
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
      setError("Saisis ton numéro de téléphone.");
      return;
    }
    const norm = normalizePhone(phone);
    if (norm.length < 8) {
      setError("Numéro trop court.");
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
      const session = { userId, phone };
      setSession(session);
      onLogin(session);
      nav("/projects");
    } catch (e) {
      setError("Échec de connexion — vérifie ta configuration Supabase.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    clearSession();
    onLogin(null as unknown as { userId: string; phone: string });
    nav("/login");
  }

  return (
    <div className="min-h-full flex flex-col px-6 pt-10">
      <header className="mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand text-white text-3xl">📷</div>
        <h1 className="mt-4 text-2xl font-bold text-brand">Evidence-Chantier</h1>
        <p className="text-slate-500 text-sm">Photo horodatée et géolocalisée, envoyée au propriétaire en un clic.</p>
      </header>

      {existing && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">Connecté</div>
            <div className="font-mono text-sm">{existing.phone}</div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            className="touch px-4 rounded-full border border-slate-300 text-sm"
          >
            Déconnexion
          </button>
        </div>
      )}

      {step === "phone" ? (
        <form onSubmit={requestOtp} className="space-y-4">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Nom (optionnel)</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-brand-orange"
              placeholder="Ex. Moussa Diarra"
              autoComplete="name"
            />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Téléphone</span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base font-mono focus:outline-none focus:ring-2 focus:ring-brand-orange"
              placeholder="+223 70 00 00 00"
              inputMode="tel"
              autoComplete="tel"
              required
            />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            className="touch w-full rounded-xl bg-brand-orange text-white text-base font-semibold active:bg-brand-orangeDark"
          >
            Recevoir le code
          </button>
          <p className="text-xs text-slate-500 leading-relaxed">
            Version test — toute personne qui connaît ton numéro peut se connecter.
            À passer sur Twilio / Africa's Talking avant facturation.
          </p>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="space-y-4">
          <p className="text-sm text-slate-600">
            Code envoyé au <span className="font-mono">{phone}</span>.
            <br />
            <span className="text-xs text-slate-500">(Démo MVP : utilise le code <strong>123456</strong>)</span>
          </p>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Code à 6 chiffres</span>
            <input
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-2xl tracking-[0.4em] text-center font-mono focus:outline-none focus:ring-2 focus:ring-brand-orange"
              inputMode="numeric"
              maxLength={6}
              required
            />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="touch w-full rounded-xl bg-brand-orange text-white text-base font-semibold active:bg-brand-orangeDark disabled:opacity-60"
          >
            {loading ? "Connexion…" : "Valider"}
          </button>
          <button
            type="button"
            onClick={() => setStep("phone")}
            className="touch w-full text-sm text-slate-500"
          >
            Modifier le numéro
          </button>
        </form>
      )}
    </div>
  );
}
