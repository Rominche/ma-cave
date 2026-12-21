# Déployer l'API sur Scaleway

*Décembre 2026. Une fois ces étapes faites, chaque push sur `main` qui touche `server/` ou `deploy/` construit
l'image, la pousse sur le registre et met l'Instance à jour, puis vérifie que `https://<ton domaine>/health` renvoie
bien le nouveau commit.*

## Ce qui tourne sur l'Instance

| Élément | Rôle |
|---|---|
| `deploy/cloud-init.yaml` | Installation au premier démarrage : Docker, utilisateur `deploy`, pare-feu (22, 80, 443), mises à jour de sécurité automatiques |
| `deploy/compose.yml` | La pile, dans `/opt/ma-cave` : l'API (aucun port ouvert vers l'extérieur) et **Caddy** devant elle |
| `deploy/Caddyfile` | Caddy obtient et renouvelle seul le certificat https (Let's Encrypt) pour ton domaine |
| Job `deploy` de [`server-image.yml`](../.github/workflows/server-image.yml) | Copie la pile, écrit `/opt/ma-cave/.env`, tire la nouvelle image, redémarre, vérifie la version en ligne |

PostgreSQL rejoindra `compose.yml` quand l'API en aura besoin (voir l'étude).

## 1. Console Scaleway

Tout se fait dans le même **projet** Scaleway, région **Paris**.

1. **Container Registry** > *Create namespace*
   - Nom : `ma-cave`, région `fr-par`, visibilité **privée**.
   - L'adresse du namespace sera `rg.fr-par.scw.cloud/ma-cave`.
2. **IAM** > *Applications* > *Create application* : `github-ma-cave`.
   - **Policy** : sur le projet, jeu de permissions `ContainerRegistryFullAccess`.
   - **API keys** > *Generate API key* pour cette application. Garder la **secret key** (affichée une seule fois) ;
     l'*access key* ne sert pas.
3. **Instances** > *Create Instance*
   - Zone : `fr-par-1` (ou 2).
   - Image : **Ubuntu 24.04**.
   - Type : le plus petit proposé suffit pour l'instant (1 à 2 vCPU, 1 à 2 Go). Le prix mensuel est affiché sur
     cette page.
   - **Adresse IPv4 publique** : oui (IP *flexible*, elle reste la même aux redémarrages).
   - **Clés SSH** : garde tes clés habituelles, pour pouvoir te connecter toi-même.
   - *Advanced options* > **Cloud-init** : coller tout le contenu de [`deploy/cloud-init.yaml`](../deploy/cloud-init.yaml).
   - Créer, puis **noter l'adresse IPv4 publique**.
   - Groupe de sécurité : celui par défaut laisse entrer le trafic ; le pare-feu de l'Instance (ufw) ne laisse passer
     que 22, 80 et 443. Pour verrouiller aussi au niveau Scaleway, n'autoriser en entrée que ces trois ports.

L'installation par cloud-init prend 2 à 5 minutes après le démarrage. Pour vérifier (avec ta propre clé) :

```bash
ssh root@<IP> cloud-init status --wait
```

## 2. DNS chez ton registrar

Créer un enregistrement **A** : `api.<ton domaine>` vers l'IP de l'Instance (TTL court, par exemple 300).
Vérifier qu'il répond avant le premier déploiement, sinon Caddy ne pourra pas obtenir le certificat :

```powershell
Resolve-DnsName api.mondomaine.fr -Type A
```

## 3. Secrets et variables GitHub

Commandes à lancer toi-même (les secrets sont lus sans s'afficher) ; remplacer les valeurs d'exemple.

La clé privée de déploiement a été créée dans `~/.ssh/ma-cave-deploy` (sa partie publique est déjà dans
`deploy/cloud-init.yaml`) :

```powershell
Get-Content -Raw $HOME\.ssh\ma-cave-deploy | gh secret set DEPLOY_SSH_KEY -R Rominche/ma-cave
```

La secret key Scaleway de l'étape 1.2 (la commande la demande) :

```powershell
gh secret set SCW_SECRET_KEY -R Rominche/ma-cave
```

```powershell
gh variable set SCW_REGISTRY -R Rominche/ma-cave --body "rg.fr-par.scw.cloud/ma-cave"
```

```powershell
gh variable set DEPLOY_HOST -R Rominche/ma-cave --body "51.15.0.0"
```

```powershell
gh variable set API_DOMAIN -R Rominche/ma-cave --body "api.mondomaine.fr"
```

`API_DOMAIN` sert aussi à l'APK : il appellera `https://api.mondomaine.fr` (sauf si une variable `API_URL` est
définie).

## 4. Premier déploiement

```powershell
gh workflow run server-image.yml -R Rominche/ma-cave
```

Suivre le run dans l'onglet **Actions**. Le job `deploy` se termine par « En ligne : … » quand
`https://api.mondomaine.fr/health` renvoie le commit déployé. Puis reconstruire l'APK, pour qu'il intègre l'adresse :

```powershell
gh workflow run android-apk.yml -R Rominche/ma-cave
```

Sur le téléphone, l'appli doit afficher « Connecté · version <commit> ».

## En cas de problème

| Symptôme | Piste |
|---|---|
| Job `deploy` sauté | Une des valeurs `DEPLOY_HOST`, `API_DOMAIN`, `DEPLOY_SSH_KEY` manque (avertissement dans le run) |
| `Permission denied (publickey)` | Cloud-init pas encore terminé, ou collé incomplet : `ssh root@<IP> cloud-init status --long` |
| `/health` ne répond pas en https | DNS pas encore propagé, ou port 80/443 fermé dans le groupe de sécurité ; le job affiche les logs de Caddy |
| Le job affiche une ancienne version | `docker compose pull` a échoué (clé Scaleway sans droit sur le registre) |

Sur l'Instance, la pile se pilote à la main au besoin :

```bash
ssh deploy@<IP> -i ~/.ssh/ma-cave-deploy
cd /opt/ma-cave && docker compose ps && docker compose logs --tail 100
```

## Sécurité

- La clé SSH de déploiement n'ouvre que le compte `deploy` (sans mot de passe, sans sudo, mais membre du groupe
  `docker`, ce qui revient à pouvoir administrer les conteneurs). La garder hors du dépôt.
- La clé Scaleway n'est jamais stockée sur l'Instance : connexion au registre le temps du `pull`, puis déconnexion.
- Le dépôt et l'APK sont publics, donc l'adresse de l'API aussi : avant d'y mettre de vraies données, l'API devra
  exiger une authentification (prévu dans l'étude).
