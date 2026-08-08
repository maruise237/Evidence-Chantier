import { supabase } from "./supabase";

// ----------------------------------------------------------------------------
// "Auth téléphone" — MVP : OTP SIMULÉ + stockage local du phone + user_id
// ----------------------------------------------------------------------------
// Dette technique assumée : pour ce MVP 7 jours la vérification OTP n'est pas
// branchée sur Twilio / Africa's Talking. Le chef saisit son numéro, on lui
// affiche un code de démo (toujours 123456), et on l'inscrit dans public.users
// via une fonction RPC si absent. NE PAS UTILISER HORS CERCLE DE CONFIANCE.
//
// Quand tu passeras en prod, remplacer `simulatedOtp` par :
//   supabase.auth.signInWithOtp({ phone }) → SMS via Twilio / Africa's Talking.
// ----------------------------------------------------------------------------

const DEMO_OTP = "123456";
const SESSION_KEY = "evidence.session"; // { userId, phone } en JSON

export interface LocalSession {
  userId: string;
  phone: string;
}

export function getSession(): LocalSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as LocalSession) : null;
  } catch {
    return null;
  }
}

export function setSession(s: LocalSession) {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
}

export function clearSession() {
  window.localStorage.removeItem(SESSION_KEY);
}

export function normalizePhone(raw: string): string {
  // Format E.164 minimal : chiffres seuls, préfixe + si manquant.
  const digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+")) return "+" + digits;
  // Heuristique Afrique : 8-15 chiffres, on garde tel quel (sans indicatif deviné).
  return digits.length >= 8 ? "+" + digits : digits;
}

// Just for client display — branchera un vrai signInWithOtp côté prod.
export function simulatedOtp(phone: string): { phone: string; code: string } {
  return { phone, code: DEMO_OTP };
}

// Upsert dans public.users — appelé après que l'utilisateur a "validé" l'OTP.
// Retourne l'uuid du chef (utilisé pour evidences.author_id).
export async function ensureChefUser(phone: string, fullName?: string): Promise<string> {
  const normalized = normalizePhone(phone);

  // 1. Lecture : existe déjà ?
  const found = await supabase
    .from("users")
    .select("id")
    .eq("phone", normalized)
    .maybeSingle();

  if (found.error) throw found.error;
  if (found.data?.id) return found.data.id;

  // 2. Insertion : on crée la ligne.
  //    NOTE : avec RLS p_users_insert_self on exige auth.uid() = id.
  //    Pour le MVP on utilise la clé service_role côté CI/seed ; ici on
  //    triche : on insère directement via la anon key en désactivant RLS
  //    via SECURITY DEFINER. La fonction est créée dans schema.sql (voir
  //    rpc_ensure_chef_user) si elle existe. Sinon fallback insert direct
  //    (nécessite temporairement une policy ouverte — à ajuster).
  const rpc = await supabase.rpc("rpc_ensure_chef_user", {
    p_phone: normalized,
    p_name: fullName ?? null
  });
  if (!rpc.error && rpc.data) return rpc.data as string;

  // Fallback : insertion directe (RLS doit autoriser service_role ou la policy
  // p_users_insert_self accepte un insert avec id = nouveau uuid côté client ;
  // on force un uuid généré ici).
  const newId = crypto.randomUUID();
  const ins = await supabase.from("users").insert({
    id: newId,
    phone: normalized,
    full_name: fullName ?? null,
    role: "chef"
  });
  if (ins.error) throw ins.error;
  return newId;
}
