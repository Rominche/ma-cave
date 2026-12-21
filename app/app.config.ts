import type { ConfigContext, ExpoConfig } from "expo/config";

// Complète app.json au moment du build.
// ANDROID_VERSION_CODE est fourni par la CI (numéro de run) : chaque APK a un versionCode plus grand que le
// précédent, ce qui permet d'installer la nouvelle version par-dessus l'ancienne sur le téléphone.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? "Ma cave",
  slug: config.slug ?? "ma-cave",
  android: {
    ...config.android,
    versionCode: Number(process.env.ANDROID_VERSION_CODE ?? 1),
  },
});
