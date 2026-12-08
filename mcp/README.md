# Serveur MCP « ma-cave »

Partage les données de ta cave avec un agent conversationnel compatible MCP (Claude Desktop, Claude Code, Cursor…).
**Lecture seule** : l'agent consulte, il ne modifie rien.

## Outils

| Outil | Ce qu'il renvoie |
| --- | --- |
| `resume_cave` | Bouteilles en cave, vins différents, répartition par couleur, région, mention ; date de l'export |
| `chercher_vins` | Recherche texte (sans accents) + filtres couleur, région, mention, cépage, millésimes, en cave ou non |
| `detail_vin` | Fiche complète : nez, bouche, garde, fiche pro, avis, note, accords proposés, retours, vigneron |
| `lister_vignerons` | Vignerons et cavistes avec site, position, vins goûtés, bouteilles en cave |
| `detail_vigneron` | Fiche complète d'un vigneron et tous ses vins goûtés |
| `contexte_accords` | Vins en cave avec leur profil + historique des accords réussis ou ratés, pour conseiller un plat |

## Installation

1. Dans l'app, en bas de la page **Bouteilles** : **Télécharger ma-cave.json** (ou **Copier le JSON** et colle-le dans un
   fichier). Range-le par exemple dans ton dossier personnel : `~/ma-cave.json`.
2. Installe le serveur (Node 18 ou plus) :

   ```bash
   cd ma-cave/mcp && npm install
   ```

3. Déclare-le dans ton client MCP.

   **Claude Desktop** (`claude_desktop_config.json`) :

   ```json
   {
     "mcpServers": {
       "ma-cave": {
         "command": "node",
         "args": ["/chemin/vers/ma-cave/mcp/server.js"],
         "env": { "MA_CAVE_FICHIER": "/Users/moi/ma-cave.json" }
       }
     }
   }
   ```

   **Claude Code** :

   ```bash
   claude mcp add ma-cave --env MA_CAVE_FICHIER=$HOME/ma-cave.json -- node /chemin/vers/ma-cave/mcp/server.js
   ```

4. Demande à l'agent : « Qu'est-ce que j'ai comme blanc pour des huîtres ? », « Quels vignerons de Loire j'ai visités ? ».

Le fichier est relu dès qu'il change : réexporte depuis l'app après des changements, sans redémarrer le serveur.

## Données

Le fichier contient tes données personnelles (avis, notes de visite, contacts de vignerons). Ne le partage pas.
Les photos ne sont pas exportées. Les `fichePro` préfixées « D’après les connaissances de Claude » ne sont pas des sources
vérifiées, et le serveur le rappelle à l'agent.

## Le format d'export est le contrat

Le serveur ne dépend **pas** de l'artifact claude.ai : il lit le format `ma-cave` version 1
(`{format, version, exporteLe, vins[], vignerons[]}`, champs décrits dans `../CLAUDE.md`). Toute la logique est dans
`cave.js`, qui reçoit ce format ; `createStore()` n'est que la *source* (un fichier).

**En cas de migration hors artifact** (app hébergée, base Supabase…), le serveur MCP est conservé : on ajoute une
source qui lit la nouvelle base et renvoie le même format, puis on la choisit dans `server.js`. Les outils, leurs noms et
leurs réponses ne changent pas pour l'agent. On pourra alors ajouter des outils d'écriture (noter un retour d'accord,
retirer une bouteille), impossibles tant que les données vivent dans l'artifact.

## Tests

```bash
npm test
```

Lance le serveur avec `exemple-ma-cave.json` et appelle chaque outil via un vrai client MCP. Les tests de l'app
(`node tests/run.mjs` à la racine) vérifient en plus que l'export produit par l'app est lisible par `cave.js`.
