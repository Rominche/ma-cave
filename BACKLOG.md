# Backlog

La boucle prend la première tâche non cochée de « À faire ». Réordonne, ajoute ou supprime librement.
Une bonne tâche tient en une itération et a un critère « c'est fait quand… ».

## À faire

- [ ] **Détection des doublons à l'ajout** : quand la photo correspond à un vin déjà en cave (même nom/domaine/millésime),
      proposer « Ajouter N bouteilles à la fiche existante » au lieu de créer un doublon.
      Fait quand : le test ajoute deux fois la même étiquette et n'obtient qu'une fiche avec la quantité cumulée.
- [ ] **Statut de garde** : à partir du champ « À boire » (ex. « 2025 – 2032 »), afficher un badge « À boire »,
      « À garder » ou « Passe son apogée », et une puce de filtre « À boire maintenant ».
      Fait quand : filtre et badges testés sur trois vins aux fenêtres différentes.
- [ ] **Raccourcis du sommelier** : boutons prêts à l'emploi sous la zone de demande (« À offrir », « Apéritif »,
      « Avec une viande rouge », « Avec du poisson », « Vin léger d'été ») qui remplissent la demande et la lancent.
      Fait quand : un clic lance la recherche avec le bon texte.
- [ ] **Journal de dégustation** : quand on retire une bouteille, proposer (sans l'imposer) de noter la date, l'occasion
      et un avis ; afficher l'historique dans la fiche. Stockage : tableau `degustations[]` dans le document du vin.
      Fait quand : retirer, noter, puis rouvrir la fiche montre l'entrée.
- [ ] **Import** (l'export `ma-cave.json` existe déjà) : importer un JSON collé ou choisi, pour restaurer une sauvegarde
      et préparer une migration hors artifact.
      Fait quand : l'export puis l'import dans une cave vide recrée les mêmes fiches (photos exceptées).
- [ ] **Photo en grand** : toucher la photo dans la fiche l'ouvre en plein écran ; possibilité de remplacer la photo.
- [ ] **Deuxième photo (contre-étiquette)** : envoyer les deux images à Claude pour une meilleure extraction.
- [ ] **Vignette de l'artifact** : image d'aperçu (1200×630) sans données personnelles.

- [ ] **Vignerons : itinéraire de visite** : sélectionner plusieurs vignerons d'une région et obtenir un ordre de visite
      avec liens Google Maps (texte à copier), pour préparer un week-end.
- [ ] **Vignerons : filtre par région et par type** (caviste, coopérative…) sous la carte.

- [ ] **Retour avec un mot** : après « Réussi / Raté », pouvoir ajouter un commentaire (« trop tannique pour le saumon »).
- [ ] **Accord depuis la conversation** : bouton « On l'a bu avec ça » sur un vin proposé par le sommelier, qui crée
      le retour avec le plat de la question.
- [ ] **Dîner complet** : menu + nombre d'invités → un vin par plat, en vérifiant le stock (1 bouteille pour 4 à 5).
- [ ] **Conversation conservée** : garder la dernière conversation du sommelier entre deux visites.

## À discuter

- [ ] **Partage** : la cave sera-t-elle partagée (conjoint, amis en lecture seule) ? Cela change les règles d'accès.
- [ ] **Migration** hors artifact : étude dans [docs/etude-react-native-ovh.md](docs/etude-react-native-ovh.md).
      Décidé (21/12/2026) : **Expo**, Android d'abord, hébergement **Scaleway**. Squelette et CI en place
      ([docs/ci.md](docs/ci.md)). Reste à décider : nom de domaine, partage avec des proches, date de bascule.
      Exigence : **le serveur MCP est rapatrié et continue** (nouvelle source de données dans `mcp/`, même format
      `ma-cave` v1, mêmes outils). La migration permettra des outils d'écriture (retour d'accord, retirer une bouteille)
      et la fin de l'export manuel.
- [ ] **MCP distant** : pour un agent qui ne lance pas de serveur local (ChatGPT, agent hébergé), exposer le MCP en HTTP
      avec authentification. Plus simple après la migration.

## Fait

- [x] **Squelette de migration et CI** (2026-12-21) : API Fastify `server/` (route `/health`, Dockerfile), appli Expo
      `app/` qui affiche l'état du serveur, workflows GitHub : image vers le Container Registry Scaleway et APK
      Android publié dans la release `android-latest`. Déploiement sur une Instance Scaleway (Caddy, https, mise à
      jour automatique) : prêt, en attente de la création des ressources dans la console.

- [x] **Estimation de la cave** (2026-12-08, v0.5) : encart replié en bas de la page, fourchette de valeur par Claude
      (sur demande, sans accès aux cotes), prix d'achat facultatif sur la fiche, vins qui ont pris ou perdu de la valeur.
- [x] **MCP « ma-cave »** (2026-12-08, v0.4) : export `ma-cave.json` dans l'app (téléchargement ou copie), serveur MCP
      stdio en lecture seule (6 outils), tests du serveur et test de contrat app → MCP.

- [x] **Accords mets-vins** (2026-12-08, v0.3) : sommelier en conversation (questions de suivi, suggestion d'achat),
      bouton « Accords » par bouteille (5 plats + service, mémorisés), retours réussi / raté transmis à Claude,
      fiche pro par vin (connaissances de Claude signalées « à vérifier », ou texte collé).
- [x] **Bouteilles par vigneron** (2026-12-08, v0.2.1) : total en cave sur la fiche et dans la liste.

- [x] **Vignerons** (2026-12-08, v0.2) : page `#vignerons` avec carte de France zoomable, fiches (site, contact, notes,
      position via Claude), création des fiches depuis les domaines de la cave, « ce que j'ai goûté » par vigneron,
      lien vin → vigneron.
- [x] **Correctif** : les boutons `.btn` masqués (`hidden`) restaient visibles.

- [x] **MVP** (2026-12-08, v0.1) : ajout par photo avec lecture de l'étiquette par Claude, fiche éditable (avis, note,
      quantité, emplacement), inventaire avec +/−, filtres couleur/mentions/région/en cave, recherche texte,
      sommelier en langage naturel, tests de bout en bout.
