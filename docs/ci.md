# Intégration continue : image serveur (Scaleway) et APK Android

*Décembre 2026. Squelette : l'API ne fait que répondre sur `/health` et l'appli affiche si elle la joint. Le but est
de valider toute la chaîne (développement sur le téléphone, image sur Scaleway, APK installable) avant de migrer le
code métier de l'artifact.*

| Dossier | Contenu | Workflow |
|---|---|---|
| `server/` | API Node.js 22 + Fastify (TypeScript), `Dockerfile` | [`server-image.yml`](../.github/workflows/server-image.yml) : tests, image Docker, push sur le Container Registry Scaleway |
| `app/` | Appli React Native avec Expo (TypeScript) | [`android-apk.yml`](../.github/workflows/android-apk.yml) : APK signé, publié dans la release `android-latest` |

Les deux workflows se lancent à chaque push sur `main` qui touche leur dossier, sur les pull requests (construction
sans publication), et à la main depuis l'onglet **Actions** (bouton *Run workflow*).

## Développer sur le téléphone avec Expo Go

Pas besoin d'APK pour développer : l'appli **Expo Go** (Play Store) exécute le code directement depuis le PC.

1. Démarrer l'API en local (Node.js 22 requis) :
   ```bash
   cd server && npm install && npm run dev
   ```
2. Dans `app/`, copier `.env.example` en `.env` et y mettre l'adresse IP du PC sur le Wi-Fi
   (`ipconfig` sous Windows), par exemple `EXPO_PUBLIC_API_URL=http://192.168.1.20:3000`.
3. Lancer Expo :
   ```bash
   cd app && npm install && npx expo start
   ```
4. Scanner le QR code avec Expo Go. Le téléphone et le PC doivent être sur le même réseau Wi-Fi ; si le pare-feu
   Windows le demande, autoriser Node.js sur les réseaux privés.

Chaque modification du code s'affiche sur le téléphone en une seconde. Limite : Expo Go ne contient que les modules
natifs fournis par Expo (appareil photo, SQLite… suffisent pour Ma cave). Un module natif tiers demanderait un
*development build*.

## Image serveur sur Scaleway

### À faire une fois dans la console Scaleway

1. **Container Registry** > *Create namespace* : région `fr-par` (Paris), visibilité **privée**, nom par exemple
   `ma-cave`. L'adresse du namespace est alors `rg.fr-par.scw.cloud/ma-cave`.
2. **IAM** > créer une **application** (par exemple `github-ma-cave`) avec une politique donnant l'écriture sur le
   Container Registry du projet (jeu de permissions `ContainerRegistryFullAccess`), puis lui générer une **clé
   d'API**. Garder la *secret key*, elle n'est affichée qu'une fois.

### À faire une fois dans GitHub

*Settings > Secrets and variables > Actions* du dépôt :

| Type | Nom | Valeur |
|---|---|---|
| Secret | `SCW_SECRET_KEY` | la *secret key* de l'application IAM |
| Variable | `SCW_REGISTRY` | `rg.fr-par.scw.cloud/ma-cave` |

Ou en ligne de commande (la commande demande la valeur du secret, qui n'apparaît pas à l'écran) :

```bash
gh secret set SCW_SECRET_KEY
gh variable set SCW_REGISTRY --body "rg.fr-par.scw.cloud/ma-cave"
```

Tant que ces deux valeurs manquent, le workflow construit et teste l'image, sans la pousser, et le signale par un
avertissement.

### Résultat

À chaque push sur `main` touchant `server/` : `rg.fr-par.scw.cloud/ma-cave/ma-cave-api` avec deux étiquettes, le
commit court (par exemple `6b6e66b`) et `latest`. `GET /health` renvoie le commit complet dans `version`, pour savoir
ce qui tourne réellement.

Pour l'utiliser sur une Instance Scaleway (prochaine étape, pas encore automatisée) :

```bash
docker login rg.fr-par.scw.cloud/ma-cave -u nologin --password-stdin   # coller une clé en lecture seule
docker run -d --name ma-cave-api -p 3000:3000 --restart unless-stopped rg.fr-par.scw.cloud/ma-cave/ma-cave-api:latest
```

L'étude prévoit PostgreSQL auto-hébergé : c'est pourquoi une **Instance** avec Docker Compose (API, PostgreSQL, Caddy
pour le HTTPS) est préférée aux *Serverless Containers*, qui ne peuvent pas héberger la base.

## APK Android

### Adresse du serveur

Variable GitHub `API_URL`, intégrée dans l'APK au moment du build :

```bash
gh variable set API_URL --body "https://api.mondomaine.fr"
```

Elle doit être en **https** : Android refuse le `http://` en clair dans une appli installée (Expo Go, lui, l'accepte
pour le développement). Cette adresse est publique (elle se lit dans l'APK, et le dépôt est public) : l'API devra
exiger une authentification avant de servir de vraies données, comme prévu dans l'étude.

### Clé de signature (recommandé dès maintenant)

Android n'installe une mise à jour que si elle est signée avec la **même clé** que la version installée. Sans clé
configurée, la CI signe avec la clé de debug d'Expo : l'APK s'installe, mais passer ensuite à une vraie clé obligera à
désinstaller l'appli (et à perdre son cache local).

Créer la clé une fois, **hors du dépôt**, et la sauvegarder (gestionnaire de mots de passe) : perdue, elle oblige à
désinstaller l'appli.

```bash
keytool -genkeypair -v -keystore ma-cave-release.jks -alias ma-cave -keyalg RSA -keysize 4096 -validity 10000
```

Puis l'enregistrer dans les secrets GitHub (PowerShell, depuis le dossier de la clé) :

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("ma-cave-release.jks")) | gh secret set ANDROID_KEYSTORE_BASE64 -R Rominche/ma-cave
```

```bash
gh secret set ANDROID_KEYSTORE_PASSWORD -R Rominche/ma-cave
gh secret set ANDROID_KEY_ALIAS -R Rominche/ma-cave --body "ma-cave"
gh secret set ANDROID_KEY_PASSWORD -R Rominche/ma-cave
```

(`keytool` utilise le même mot de passe pour le magasin et la clé si on ne lui en donne pas un second.)

### Installer sur le téléphone

À chaque push sur `main` touchant `app/`, l'APK est publié à une adresse fixe :

**https://github.com/Rominche/ma-cave/releases/download/android-latest/ma-cave.apk**

L'ouvrir depuis le téléphone, accepter l'installation depuis le navigateur (*sources inconnues*) la première fois.
Les builds suivants s'installent par-dessus : le `versionCode` est le numéro du run GitHub, toujours croissant.
Chaque run garde aussi l'APK 14 jours dans ses artefacts (onglet **Actions**).

### Pourquoi pas EAS Build ?

EAS Build (le service de build d'Expo) est plus simple à démarrer, mais limité par un quota gratuit mensuel et
nécessite un compte Expo. Le build sur le runner GitHub (`expo prebuild` puis Gradle) est gratuit pour un dépôt
public, sans quota pratique, et garde la clé de signature dans les secrets GitHub. On pourra ajouter EAS Update plus
tard pour envoyer des corrections JavaScript sans réinstaller l'APK.
