// Adresse de l'API, intégrée au bundle au moment du build (variable EXPO_PUBLIC_*, donc publique : jamais de secret ici).
// - En développement avec Expo Go : fichier app/.env, par ex. EXPO_PUBLIC_API_URL=http://192.168.1.20:3000
// - Dans l'APK : variable GitHub « API_URL » du dépôt, en https (Android refuse le http en clair dans un APK).
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export interface Health {
  status: string;
  service: string;
  version: string;
}

export async function fetchHealth(timeoutMs = 8000): Promise<Health> {
  if (!API_URL) throw new Error("Adresse de l'API non configurée (EXPO_PUBLIC_API_URL).");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}/health`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Réponse ${res.status} du serveur.`);
    return (await res.json()) as Health;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw new Error("Le serveur ne répond pas (délai dépassé).");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
