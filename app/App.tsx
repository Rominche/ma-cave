import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { API_URL, fetchHealth, type Health } from "./src/api";

// Palette de l'artifact (lie-de-vin).
const C = { vin: "#6B1E2E", vinFonce: "#4A1420", creme: "#FBF6F0", texte: "#2B1B1E", doux: "#7A6266", ok: "#2E7D4F" };

type Etat = { kind: "chargement" } | { kind: "ok"; health: Health } | { kind: "erreur"; message: string };

export default function App() {
  const [etat, setEtat] = useState<Etat>({ kind: "chargement" });

  const verifier = useCallback(async () => {
    setEtat({ kind: "chargement" });
    try {
      setEtat({ kind: "ok", health: await fetchHealth() });
    } catch (err) {
      setEtat({ kind: "erreur", message: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  useEffect(() => {
    verifier();
  }, [verifier]);

  return (
    <View style={styles.page}>
      <Text style={styles.titre}>Ma cave</Text>
      <Text style={styles.sousTitre}>Squelette de l'application mobile</Text>

      <View style={styles.carte}>
        <Text style={styles.libelle}>Serveur</Text>
        <Text style={styles.url} selectable>
          {API_URL || "non configuré"}
        </Text>
        {etat.kind === "chargement" && <ActivityIndicator color={C.vin} style={styles.marge} />}
        {etat.kind === "ok" && (
          <Text style={[styles.statut, { color: C.ok }]}>
            Connecté · version {etat.health.version}
          </Text>
        )}
        {etat.kind === "erreur" && <Text style={[styles.statut, { color: C.vin }]}>{etat.message}</Text>}
      </View>

      <Pressable
        onPress={verifier}
        accessibilityRole="button"
        style={({ pressed }) => [styles.bouton, pressed && { backgroundColor: C.vinFonce }]}
      >
        <Text style={styles.boutonTexte}>Vérifier à nouveau</Text>
      </Pressable>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.creme, alignItems: "center", justifyContent: "center", padding: 24 },
  titre: { fontSize: 36, fontWeight: "700", color: C.vin },
  sousTitre: { fontSize: 15, color: C.doux, marginTop: 4, marginBottom: 32 },
  carte: {
    alignSelf: "stretch",
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: "#EADFD6",
  },
  libelle: { fontSize: 13, fontWeight: "600", color: C.doux, textTransform: "uppercase", letterSpacing: 0.5 },
  url: { fontSize: 15, color: C.texte, marginTop: 6 },
  statut: { fontSize: 16, fontWeight: "600", marginTop: 12 },
  marge: { marginTop: 12 },
  bouton: {
    marginTop: 24,
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 24,
    backgroundColor: C.vin,
    alignItems: "center",
    justifyContent: "center",
  },
  boutonTexte: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
