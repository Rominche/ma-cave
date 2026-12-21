# Documentation de Ma cave

| Document | Contenu |
|---|---|
| [Étude : React Native et serveur OVH](etude-react-native-ovh.md) | Transformation de l'artifact en app mobile, architecture avec PostgreSQL auto-hébergé, coûts, publicité (hébergement passé chez Scaleway) |
| [Déployer l'API sur Scaleway](deploiement-scaleway.md) | Étapes dans la console Scaleway, DNS, secrets GitHub ; déploiement automatique après chaque image |
| [Intégration continue](ci.md) | Développer sur le téléphone avec Expo Go, image serveur sur Scaleway, APK Android : configuration et installation |

## Graphes

Les graphes sont faits avec [Archify](https://github.com/tt-a1i/archify) (licence Apache-2.0). Pour chaque graphe,
`docs/graphes/` contient :

- `<nom>.json` : la source, **c'est elle qu'on modifie** ;
- `<nom>.html` : la version interactive (thème clair ou sombre, survol, explications) ;
- `<nom>.svg` : l'image statique affichée dans les documents Markdown.

Les textes de l'interface du visualiseur sont en français grâce à `meta.translations` (catalogue `fr` fourni avec
Archify, complété pour 29 messages).

### Régénérer un graphe

Avec Archify installé (le dossier du skill `archify`, noté `$ARCHIFY` ci-dessous), depuis la racine du dépôt :

```bash
node $ARCHIFY/bin/archify.mjs finalize architecture docs/graphes/architecture-cible.json docs/graphes/architecture-cible.html --quality showcase --json
```

```bash
rm docs/graphes/architecture-cible.svg && node $ARCHIFY/bin/export-svg.mjs docs/graphes/architecture-cible.html docs/graphes/architecture-cible.svg light
```

Remplacer `architecture` par `sequence` (et le nom de fichier) pour `sequence-photo`. `finalize` valide le graphe,
produit le HTML et le contrôle dans un vrai navigateur ; ses reçus (`*.finalize*.json`, `*.browser-check.json`,
`*.delivery.json`) ne sont pas versionnés.
