# Ma cave

Inventaire de ma cave à vin. Je photographie une étiquette ; Claude en tire l'appellation, le millésime,
la couleur, les cépages, le nez et la bouche. J'ajoute mon avis et le nombre de bouteilles.
Je retrouve un vin par filtres (orange, nature, bio, Bordeaux…) ou en le décrivant : « un vin fruité assez léger ».

- **App** : https://claude.ai/artifact/Pbqgk3y51i6ewG3S4iEuFA (artifact Claude, privé)
- **Tests** : `node tests/run.mjs` (Playwright)
- **Agent conversationnel** : serveur MCP en lecture seule dans [`mcp/`](mcp/README.md)
- **Migration en cours** : API dans [`server/`](server/), appli mobile Expo dans [`app/`](app/), image Docker et APK
  construits par GitHub Actions, déploiement sur Scaleway : voir [`docs/ci.md`](docs/ci.md) et
  [`docs/deploiement-scaleway.md`](docs/deploiement-scaleway.md)
- **Développement** : en boucle agentique, voir [`CLAUDE.md`](CLAUDE.md) et [`BACKLOG.md`](BACKLOG.md)
