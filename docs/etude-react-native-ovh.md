# Étude rapide : Ma cave en app React Native, serveur sur OVH

*Décembre 2026. Étude préliminaire : rien n'est engagé. L'accès à la configuration OVH sera fourni plus tard, les
choix d'hébergement ci-dessous sont donc à confirmer sur l'existant.*

> **Mise à jour (21 décembre 2026)** : l'hébergement se fera finalement chez **Scaleway** (Instance + Container
> Registry) et non chez OVH. L'architecture reste la même (Docker Compose, PostgreSQL auto-hébergé, Caddy) ; dans la
> suite, lire « Scaleway » à la place d'« OVH » et « Object Storage Scaleway » pour les sauvegardes. Le squelette
> (API, appli Expo, CI) est en place : voir [ci.md](ci.md).

## En bref

- **Faisable sans surprise.** Toute la logique actuelle (`index.html`) se répartit entre une app React Native (écrans)
  et une petite API Node.js sur ton cloud OVH (appels à Claude, base de données, photos).
- **La clé de l'API Claude reste sur le serveur.** Elle n'est jamais mise dans l'app : une clé embarquée dans une app
  mobile se récupère en quelques minutes.
- **Base PostgreSQL auto-hébergée** dans un conteneur sur la VM OVH (pas de base managée), avec une sauvegarde
  chiffrée chaque nuit hors de la VM.
- **Le serveur MCP est conservé** : on lui ajoute une source PostgreSQL, il renvoie toujours le format `ma-cave` v1,
  et ses 6 outils ne changent pas.
- **Gain principal** : Claude peut enfin **chercher sur le web** (outil `web_search` de l'API), ce qui est impossible
  depuis l'artifact.
- **Coût de fonctionnement estimé : 10 à 25 € par mois** (VM, stockage, API Claude), plus les frais de magasin
  d'applications si tu publies sur iOS.
- **Publicité : non, pas pour un usage personnel.** Les revenus seraient de quelques centimes par mois, et la publicité
  pour l'alcool est très encadrée (loi Évin). Détail en [fin de document](#la-publicité-peut-elle-payer-les-serveurs-).

## Architecture cible

![Architecture cible : app mobile, reverse proxy, API, PostgreSQL, MCP sur une VM OVH](graphes/architecture-cible.svg)

Version interactive : [graphes/architecture-cible.html](graphes/architecture-cible.html) (à ouvrir dans un
navigateur après clonage).

| Brique | Choix proposé | Pourquoi |
|---|---|---|
| App mobile | React Native avec **Expo** (TypeScript) | Un seul code pour iOS et Android, caméra et galerie prêtes à l'emploi (`expo-image-picker`), mises à jour sans repasser par les stores (EAS Update). |
| Cache local | `expo-sqlite` | Consulter sa cave hors ligne, dans une cave en sous-sol sans réseau. |
| Reverse proxy | **Caddy** | HTTPS automatique (Let's Encrypt), un seul port ouvert (443). |
| API | **Node.js + Fastify** (TypeScript) | Même langage que l'app et que le MCP actuel ; reprise directe des prompts de `index.html`. |
| Base | **PostgreSQL** dans Docker, sur la VM | Exigence « pas de BDD managée ». Une seule base pour l'API et le MCP. |
| Photos | Volume disque de la VM | Simple ; quelques Mo par bouteille. Passage à OVH Object Storage possible plus tard. |
| Sauvegardes | `pg_dump` chiffré + photos vers **OVH Object Storage** | La sauvegarde doit vivre hors de la VM. Ce n'est pas une base managée : juste du stockage de fichiers. |
| Déploiement | **Docker Compose** sur une VM OVH Public Cloud | Toute la pile démarre avec une commande ; facile à reconstruire. |
| Claude | API Messages, SDK `@anthropic-ai/sdk`, côté serveur uniquement | La clé ne quitte jamais le serveur. |

### Lecture d'une étiquette, de bout en bout

![Séquence : photo, envoi à l'API, lecture par Claude, validation par l'utilisateur](graphes/sequence-photo.svg)

Version interactive : [graphes/sequence-photo.html](graphes/sequence-photo.html).

La règle actuelle est reprise telle quelle : **nez, bouche, accords et garde ne sont remplis que s'ils sont écrits sur
l'étiquette**. Rien n'est enregistré avant ta validation.

## Ce qui change par rapport à l'artifact

| Aujourd'hui (artifact) | Demain (app + OVH) |
|---|---|
| `window.claude.use('db')`, collections `wines` et `producteurs` | Tables PostgreSQL `wines` et `producteurs`, mêmes champs. Les champs structurés (`cepages`, `mentions`, `accordsIA`, `retours`) en `jsonb`. |
| `assets` et `/_blob/<id>` | `POST /photos`, fichiers sur la VM, `photoId` inchangé dans le modèle |
| `sample` (Claude via claude.ai, sans web) | `POST /claude/...` sur l'API, qui appelle l'API Messages. **Recherche web possible** (`web_search`) pour la fiche pro, avec sources citées. |
| Export manuel `ma-cave.json` pour le MCP | Le MCP lit directement PostgreSQL. L'export reste disponible (sauvegarde personnelle). |
| Carte SVG dessinée par la page (tuiles bloquées) | Carte avec tuiles possible (`react-native-maps`), ou on garde le SVG actuel. |
| Accès : ton compte claude.ai | Accès : ton propre compte dans l'app (connexion par lien e-mail ou mot de passe + jeton de session) |
| Coût : inclus dans ton abonnement Claude | Coût : VM + facture API Claude à l'usage (voir plus bas) |

### Recherche web et règle « pas de déduction »

Avec `web_search`, la fiche pro pourra citer **ce qu'un professionnel a réellement écrit** (fiche technique du
domaine, caviste), avec le lien vers la source. C'est différent d'une déduction : on rapporte un texte trouvé, avec sa
source, et l'app l'affiche comme tel. Les champs `nez`, `gout`, `accords` et `garde` restent réservés à l'étiquette et
à toi ; ce qui vient du web va dans `fichePro`, avec la source.

## Le serveur MCP

Exigence déjà inscrite dans `CLAUDE.md` : **le MCP est rapatrié et continue**.

1. Ajouter dans `mcp/` une source `PostgresSource` à côté de la source fichier actuelle (`createStore`), qui lit les
   tables et renvoie exactement le format `ma-cave` v1. Les 6 outils (`resume_cave`, `chercher_vins`, `detail_vin`,
   `lister_vignerons`, `detail_vigneron`, `contexte_accords`) ne changent pas.
2. Le MCP se connecte avec un **rôle PostgreSQL en lecture seule** : même en cas de bug, il ne peut rien écrire.
3. Les tests actuels (`cd mcp && npm test`) restent valables ; on ajoute les mêmes tests sur la source PostgreSQL.
4. Bonus de la migration : le MCP peut être exposé en HTTP (transport *streamable HTTP*) derrière Caddy avec un jeton,
   ce qui règle la tâche « MCP distant » du backlog. Des outils d'écriture (noter un retour d'accord, sortir une
   bouteille) deviennent possibles, mais restent une décision à prendre plus tard.

## Étapes de migration

| # | Étape | Résultat vérifiable |
|---|---|---|
| 1 | Préparer la VM OVH : Docker, pare-feu (443 et SSH par clé seulement), nom de domaine | `https://<domaine>` répond avec un certificat valide |
| 2 | Écrire l'API et le schéma PostgreSQL à partir du modèle de données de `CLAUDE.md` | Tests d'API au vert |
| 3 | Brancher Claude côté serveur : extraction d'étiquette, sommelier, accords, fiche pro avec `web_search` ; quota par jour | Une photo de test donne la même fiche qu'aujourd'hui |
| 4 | Importer la cave actuelle : export `ma-cave.json` depuis l'artifact, puis import en base (photos comprises) | Même nombre de vins et de vignerons, mêmes photos |
| 5 | Ajouter la source PostgreSQL au MCP | `npm test` au vert sur les deux sources |
| 6 | App Expo : cave, filtres, ajout par photo, accords, vignerons, sommelier | Tests de bout en bout (Maestro ou Detox) repris de `tests/run.mjs` |
| 7 | Sauvegardes nocturnes et **un test de restauration** | Base restaurée sur une VM vierge |
| 8 | Installer sur ton téléphone ; l'artifact reste en lecture le temps de valider | Une semaine d'usage réel sans retour en arrière |

Ordre de grandeur : quelques sessions de travail en boucle agentique, l'essentiel du code métier existant étant repris.

## Coûts de fonctionnement (estimation, à vérifier sur ton compte OVH)

| Poste | Estimation | Remarque |
|---|---|---|
| VM OVH Public Cloud (2 vCPU, 4 Go) | environ 8 à 15 € / mois | Peut-être déjà couverte par ton cloud existant |
| Object Storage (sauvegardes) | moins de 1 € / mois | Quelques Go |
| Nom de domaine | environ 1 € / mois | Si tu n'en as pas déjà un |
| API Claude | 1 à 10 € / mois | Lecture d'étiquette : 1 à 4 centimes ; question au sommelier : 5 à 10 centimes ; recherche web en plus |
| Apple Developer Program | 99 $ / an | Obligatoire pour garder l'app sur ton iPhone au-delà de 7 jours |
| Google Play | 25 $ une fois | Facultatif : sur Android, l'APK peut s'installer directement |

**Total : environ 10 à 25 € par mois**, plus 99 $ par an pour iOS.

Pour plafonner la facture : choisir le modèle par usage (un modèle léger pour la lecture d'étiquette, un modèle plus
fort pour le sommelier), mettre en cache le prompt système, fixer un quota par jour dans l'API et une limite de
dépense dans la console Anthropic.

**Alternative moins chère à considérer** : une **PWA** (l'app web actuelle installée sur l'écran d'accueil) avec la
même API sur OVH. Pas de frais de magasin, pas de React Native à apprendre ; on perd un peu de confort natif (caméra,
hors-ligne moins robuste). React Native se justifie surtout si l'app doit un jour être publiée pour d'autres.

## La publicité peut-elle payer les serveurs ?

**Réponse courte : non, pour une app personnelle.**

1. **Le volume est trop faible.** Une bannière publicitaire rapporte de l'ordre de quelques dizaines de centimes à
   quelques euros pour mille affichages. Avec un seul utilisateur, cela fait quelques centimes par mois, loin des 10 à
   25 € de serveur.
2. **L'alcool est un secteur très encadré.**
   - En France, la **loi Évin** n'autorise la publicité pour l'alcool en ligne que sous conditions (pas sur des services
     destinés aux jeunes ou au sport, pas de formats intrusifs, contenu limité à des informations objectives sur le
     produit) et impose le message sanitaire.
   - Les régies publicitaires (Google AdMob par exemple) restreignent les annonces liées à l'alcool, et les stores
     demandent une **classification d'âge** (17+ ou 18+) pour une app centrée sur le vin.
3. **Publicité = données personnelles.** Il faudrait un bandeau de consentement RGPD, la demande de suivi
   d'Apple (ATT) et une politique de confidentialité : beaucoup de travail pour un gain nul.
4. **Ton usage passerait après la régie.** Une app de cave remplie de bannières perd son intérêt.

**Si un jour l'app est ouverte au public**, des pistes plus réalistes que la bannière :

- **Abonnement** léger ou version gratuite limitée (par exemple 20 lectures d'étiquette par mois), qui couvre
  directement le coût de l'API Claude, le seul coût qui grandit avec les utilisateurs.
- **Affiliation avec des cavistes** (lien « racheter ce vin »), à condition de respecter la loi Évin.
- Dans les deux cas : **avis d'un juriste** avant toute monétisation liée à l'alcool, et statut fiscal à prévoir.

Pour un usage personnel, le plus simple reste de considérer 10 à 25 € par mois comme le prix de l'outil, et de les
réduire avec le choix du modèle Claude et les quotas.

## Décisions à prendre

- [x] React Native (Expo) ou PWA ? **Expo** (21/12/2026)
- [ ] iOS, Android ou les deux ? (iOS implique 99 $ par an) : **Android d'abord**, APK installé directement
- [x] VM existante sur ton cloud OVH ou nouvelle VM dédiée ? **Scaleway** à la place d'OVH (21/12/2026)
- [ ] Nom de domaine à utiliser
- [ ] App strictement personnelle, ou partagée avec des proches ? (change l'authentification et les règles d'accès)
- [ ] Quand migrer : l'artifact actuel continue de fonctionner en attendant
