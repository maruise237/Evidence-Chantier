// Wrapper navigator.geolocation avec gestion explicite des erreurs courantes
// (permission refusée, pas de signal en intérieur, timeout). On remonte un
// objet unifié plutôt qu'un GeolocationPosition brut pour que l'app puisse
// afficher clairement le cas "non disponible".

export interface GpsResult {
  lat: number;
  lng: number;
  accuracy: number;
}

export async function getCurrentGps(timeoutMs = 12000): Promise<GpsResult | null> {
  if (!("geolocation" in navigator)) return null;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        }),
      // On ne throw pas — on retourne null pour que l'app puisse filigraner
      // "Position non disponible" et continuer. Le bouton "Réessayer GPS"
      // est laissé à l'UI.
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 }
    );
  });
}
