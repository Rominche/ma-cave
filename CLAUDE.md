# Ma cave — règles du projet et de la boucle agentique

Application d'inventaire de cave à vin, publiée comme **artifact Claude**.
On photographie une étiquette, Claude extrait les infos, l'utilisateur ajoute son avis et le nombre de bouteilles.
Recherche par filtres et par description libre (« un rouge fruité assez léger »).

- Artifact : slug `b706578f-1a39-4680-a2a2-034e6434033d` (voir `artifact.json`), privé au propriétaire.
- Langue de l'interface et des échanges : **français**.

## Architecture

- `index.html` : toute l'app (HTML + CSS + JS, sans build). Mobile d'abord.
- Runtime claude.ai via `window.claude.use(...)` :
  - `db` : collections `wines` (un document par vin) et `producteurs` (règles : lecture/écriture `admin`, donc propriétaire et éditeurs seulement).
  - `assets` : photos des étiquettes (JPEG réduit à 1400 px) ; on stocke `photoId`, servi par `/_blob/<id>`.
  - `sample` (avec images) : lecture d'étiquette, fiche pro, sommelier en conversation, accords par vin.
    Claude n'a **pas accès au web** depuis un artifact : ne jamais présenter ses connaissances comme une source vérifiée.
  - `downloads` : export `ma-cave.json` (bas de la page Bouteilles).
- `mcp/` : serveur MCP en lecture seule qui lit l'export (`npm test` dans `mcp/`). Voir `mcp/README.md`.
  **Le format d'export `ma-cave` v1 est un contrat** entre l'app et le MCP : tout champ ajouté au modèle doit rester
  exportable ; toute modification incompatible exige `version: 2` et sa prise en charge dans `mcp/cave.js`.
  **En cas de migration hors artifact, le MCP est conservé** : on lui ajoute une source qui lit la nouvelle base et
  renvoie le même format ; les outils exposés à l'agent ne changent pas.
- `server/` et `app/` : **squelette de la migration** (API Fastify en TypeScript, Node 22 ; appli Expo en TypeScript).
  Ils ne font encore que vérifier la connexion (`GET /health`). Tests : `cd server && npm test` ;
  `cd app && npm run typecheck`. `app/AGENTS.md` donne les règles Expo (toujours `npx expo install`, doc versionnée).
  Les dossiers natifs `app/android` et `app/ios` sont générés (`expo prebuild`) et jamais versionnés.
  CI : `.github/workflows/server-image.yml` (image vers le Container Registry Scaleway) et `android-apk.yml`
  (APK publié dans la release `android-latest`), configuration dans `docs/ci.md`.
  `deploy/` : pile de production (API + Caddy) et cloud-init de l'Instance Scaleway ; le job `deploy` de
  `server-image.yml` met l'Instance à jour après chaque image (`docs/deploiement-scaleway.md`).
  La boucle ne touche pas à ces dossiers tant que la migration est dans « À discuter ».
- `docs/` : documentation et études (`docs/README.md`). Graphes faits avec Archify : on modifie le `.json` de
  `docs/graphes/`, puis on régénère le `.html` et le `.svg` (commandes dans `docs/README.md`).
- `tests/mock-claude.js` : faux runtime pour tester hors de claude.ai.
- `tests/run.mjs` : tests de bout en bout Playwright (`node tests/run.mjs`) + captures dans `tests/shots/`.

### Modèle de données `wines/<id>` (NE PAS casser : des données réelles existent)

`nom, domaine, appellation, region, pays, millesime (number|null), couleur (rouge|blanc|rose|orange|effervescent|liquoreux),
cepages[], mentions[] (bio|nature|biodynamie|sans sulfites ajoutés|vegan), nez, gout, accords, garde, avis, note (0-5),
quantite, emplacement, photoId, creeLe, majLe` (dates ISO).

Champs ajoutés pour les accords : `fichePro` (texte : connaissances de Claude préfixées « D’après les connaissances de
Claude (à vérifier) : », ou texte collé par l'utilisateur), `accordsIA` ({plats:[{plat,pourquoi}], service, date}),
`retours` ([{plat, ok, date, mot?}] : accords réussis ou ratés, transmis à Claude dans chaque demande).

Estimation de la cave (encart replié en bas de la page Bouteilles, volontairement discret) : `prixAchat` (number|null,
€ par bouteille, saisi par l'utilisateur) et `valeur` ({min, max, confiance (bonne|moyenne|faible), date} : fourchette
en € par bouteille donnée par Claude sur demande, sans accès aux cotes ; toujours affichée comme un ordre de grandeur).

`producteurId` (optionnel) relie explicitement un vin à une fiche vigneron ; sinon le lien se fait par le nom du domaine
(normalisé, sans « Domaine », « Château »…).

### Modèle de données `producteurs/<id>` (page « Vignerons », `#vignerons`)

`nom, type (vigneron|chateau|cooperative|negoce|caviste|autre), commune, region, pays, adresse, site (https://…),
telephone, email, notes, lat, lng, precision (domaine|commune|region|manuel), creeLe, majLe`.

La carte est un SVG dessiné par la page (les tuiles externes sont bloquées dans un artifact) : contours générés par
`tools/build-geo.cjs` dans la constante `GEO`. La localisation passe par Claude (`sample`) ou par saisie manuelle.

Ajouter des champs est permis ; renommer ou changer le type d'un champ existant exige une migration à la lecture,
qui accepte encore l'ancien format.

## La boucle (une itération = une tâche)

1. Lire `BACKLOG.md`, prendre **la première tâche non cochée de « À faire »**. Ne jamais prendre une tâche de « À discuter ».
2. L'implémenter dans `index.html` en gardant le style existant (palette lie-de-vin, Young Serif + Figtree, cibles de 44 px).
3. Ajouter ou adapter les tests dans `tests/run.mjs` et le mock si besoin. Lancer `node tests/run.mjs` et, si la tâche
   touche aux données ou à `mcp/`, `cd mcp && npm test` : **tout doit passer**.
   Regarder au moins une capture de `tests/shots/` pour vérifier le rendu à 390 px.
4. Publier sur l'artifact :
   - `get_artifact` pour obtenir la version en ligne, puis `publish_files` (slug ci-dessus, `base_version`, `label` court).
   - Si la tâche ajoute une capacité : `declare_capabilities` **avant** de publier le code qui l'utilise
     (la déclaration est complète : reprendre les capacités existantes de `artifact.json`).
   - Mettre à jour `artifact.json` si les capacités changent.
5. Dans `BACKLOG.md` : cocher la tâche et la déplacer dans « Fait » avec la date et la version publiée.
6. Un commit par tâche (message en français, impératif), puis push.
7. Passer à la tâche suivante.

### Quand s'arrêter

- Plus de tâche dans « À faire ».
- Une tâche demande une décision de l'utilisateur (goût, coût, données) : la déplacer dans « À discuter » avec la question
  précise, puis passer à la suivante.
- Deux échecs de suite sur la même tâche (tests ou publication) : noter le blocage dans « À discuter » et s'arrêter.

### Interdits

- **Faire déduire par Claude le nez, la bouche, les accords ou la garde d'un vin** (profil type d'appellation ou de
  cépage). Ces champs ne viennent que de l'étiquette ou de l'utilisateur. Volonté explicite de l'utilisateur.

- Écrire ou supprimer des données réelles de la cave (`db_write`) ou des photos (`delete_asset`) sans demande explicite.
- Changer qui peut voir l'artifact.
- Appeler `sample` en boucle ou au chargement : uniquement sur une action de l'utilisateur.
- Injecter des données (db, réponses de Claude) en HTML sans `esc()`.
