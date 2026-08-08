import imageCompression from "browser-image-compression";

// Compression côté client AVANT upload — protective des forfaits data 3G.
// browser-image-compression fait du re-encodage JPEG intelligent downscale + qualité.
//
// Cible : ≤ 600 Ko par photo, dimension max 1600 px (le watermark se charge du
// redimensionnement final, mais on précompresse ici pour sauver encore plus).

const OPTIONS = {
  maxSizeMB: 0.6,
  maxWidthOrHeight: 1600,
  useWebWorker: true,
  initialQuality: 0.82,
  fileType: "image/jpeg"
};

export async function compressForUpload(file: Blob): Promise<Blob> {
  // browser-image-compression attend un File ; on lui en passe un.
  const fileLike = new File([file], "evidence.jpg", { type: file.type || "image/jpeg" });
  return imageCompression(fileLike, OPTIONS);
}
