// Incrustation d'un filigrane SUR LA PHOTO avant l'upload.
// 100% côté client via Canvas — pas d'aller-retour serveur, mais aussi non
// infalsifiable (n'importe qui avec les devtools peut le retirer). C'est une
// preuve de bonne foi, pas une preuve cryptographique. À documenter aux
// utilisateurs (propriétaire diaspora) pour qu'ils n'en surestiment pas la
// valeur juridique.

export interface WatermarkInput {
  image: HTMLImageElement;
  projectName: string;
  projectAddress?: string | null;
  capturedAt: Date;
  gps: { lat: number; lng: number; accuracy: number } | null;
  authorPhone?: string | null;
}

export interface WatermarkResult {
  blob: Blob;
  text: string;        // texte exact incrusté (sauvegardé aussi dans DB)
  width: number;
  height: number;
}

const FONT_RATIO = 0.022;       // ~2.2% de la hauteur pour le texte
const PLATE_PADDING_RATIO = 0.018;
const MAX_DIMENSION = 1600;     // après watermark, on redimensionne pour data

export async function applyWatermark(input: WatermarkInput): Promise<WatermarkResult> {
  const { image, projectName, projectAddress, capturedAt, gps, authorPhone } = input;
  const canvas = document.createElement("canvas");
  let { naturalWidth: w, naturalHeight: h } = image;
  // Bornes : on évite d'envoyer une photo 8000×6000 sur du 3G.
  const scale = Math.min(1, MAX_DIMENSION / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponible");

  // 1. Photo entière.
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  // 2. Construction du texte.
  const dateStr = capturedAt.toLocaleString("fr-FR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
  const gpsStr = gps
    ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)} (±${Math.round(gps.accuracy)}m)`
    : "Position non disponible";

  const lines = [
    `Chantier : ${projectName}`,
    projectAddress ? `Adresse : ${projectAddress}` : null,
    `Date : ${dateStr}`,
    `GPS : ${gpsStr}`,
    authorPhone ? `Photo : ${authorPhone}` : null
  ].filter(Boolean) as string[];

  // 3. Bandeau semi-opaque en bas — fond foncé avec opacité 0.55 sur 0.7 haut.
  //    C'est la garde-fou accessibilité : texte BLANC sur photo claire => fond
  //    semi-transparent. Testé lisible sur photos de chantier typiques (béton,
  //    ciel blanc, gravier).
  const fontSize = Math.max(16, Math.round(canvas.height * FONT_RATIO));
  ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
  const lineHeight = Math.round(fontSize * 1.35);
  const padding = Math.round(canvas.height * PLATE_PADDING_RATIO);
  const plateHeight = lineHeight * lines.length + padding * 2;
  const plateY = canvas.height - plateHeight;

  ctx.fillStyle = "rgba(15, 23, 42, 0.7)"; // slate-900/70
  ctx.fillRect(0, plateY, canvas.width, plateHeight);

  // 4. Texte blanc.
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";
  lines.forEach((line, i) => {
    ctx.fillText(line, padding, plateY + padding + i * lineHeight);
  });

  // 5. Export JPEG (taille raisonnable après watermark).
  const blob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob a échoué"))),
      "image/jpeg",
      0.85
    )
  );

  return {
    blob,
    text: lines.join(" • "),
    width: canvas.width,
    height: canvas.height
  };
}
