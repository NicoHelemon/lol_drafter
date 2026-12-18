# Draftroom

Application League of Legends pour préparer et suivre des drafts à plusieurs,
gérer des joueurs/équipes de scouting et analyser des compositions face à une
population adverse. React + TypeScript + Vite, frontend Netlify, Auth et données
partagées Supabase ; calcul statistique local dans un Web Worker.

**Pour reprendre le projet : [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md).**
Ce document rassemble l’état actuel, les décisions et les parcours de lecture.
Les anciens rapports restent disponibles comme preuves datées.

## Fonctionnalités

- **Create room** : créer une salle privée puis choisir Open draft (défaut),
  Ranked ou Tournament dans le lobby. Mode figé pendant la draft ; retour au
  lobby sans confirmation pour repartir à zéro et éventuellement changer de mode.
  Dix participants maximum, hôte/observateurs, pools, picks, bans, swaps consentis,
  historique partagé et import local de capture en Open seulement.
- **Manage players & teams** : bibliothèque privée de profils avec pseudo, rang,
  rôle principal et cinq pools ; équipes de cinq joueurs distincts. Imports en
  lobby : un profil remplace l’occupant du poste, déplacé en observateur.
- **Analyze composition** (`/analysis`) : pools locaux/importés, adversaires
  généraux pondérés par popularité, pools uniformes ou picks fixes ; analyse exacte
  ou Monte Carlo, recherche progressive et recommandations diversifiées. Aucune
  édition des Rooms ou profils sauvegardés.

Les Rooms sélectionnent un nouveau candidat ajouté pendant la draft. Dans
Analyze, ajouter un candidat et l’imposer sont deux actions distinctes. Les
règles de permissions restent contrôlées par les RPC, pas seulement l’interface.

## Développer et vérifier

Node 24/npm 11 ; Python 3.12 pour la suite statistique.

```sh
npm ci
npm run dev
python3 -m unittest discover -s tests/statistics -v
npm test
npm run build
npx playwright install chromium
npm run test:e2e
# Si Chromium est installé sur le système :
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e
```

Sans variables Supabase, les Rooms fonctionnent en démo locale fictive dans un
seul navigateur. L’analyse réelle requiert le cache statistique hébergé. Les
tests SQL utilisent PGlite, pas une base de production. Voir
[la CI](.github/workflows/ci.yml) pour les contrôles complets.

## Supabase et Netlify

Copier `.env.example` vers `.env.local` et renseigner les variables publiques
`VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`. Ne jamais placer de jeton
d’administration ou de clé `service_role` dans `VITE_*`, Git ou les logs.

Sur un projet neuf, examiner puis appliquer les **30 migrations** de
[`supabase/migrations`](supabase/migrations/) dans l’ordre, jusqu’à
`202612160030_single_seat_occupants.sql`. Sur une base existante, inspecter ce qui
est déjà installé et appliquer seulement les évolutions manquantes. **Ne pas
rejouer 004**, qui supprime les salles. Les migrations ne déploient pas à elles
seules la fonction de connexion par pseudo ou les jobs cron de maintenance.
Voir [le contexte technique](docs/PROJECT_CONTEXT.md#2-architecture-technique)
et [les comptes](docs/ui/PASSWORD_ACCOUNTS.md).

Activer les connexions Auth anonymes et vérifier la publication Realtime de
`rooms`. La configuration email/mot de passe et la fonction
`supabase/functions/account-password-login` complètent les comptes optionnels.

Netlify construit `main` selon [`netlify.toml`](netlify.toml), avec les deux
variables publiques et le fallback SPA. Les PR permettent une preview avant
fusion. `/deployment.json` identifie la révision réellement servie. Les tâches
de collecte/publication de statistiques sont indépendantes du déploiement web.

## Statistiques et score

Collecte backend des Delta 2 Against/Synergy Lolalytics, Emerald+, Solo/Duo,
Global, 14 jours. Aucun filtre de popularité/volume à l’acquisition ; aucun appel
Lolalytics déclenché par un pick. Le quotidien vérifie fraîcheur et intégrité
avant promotion atomique. La source est non officielle et ses restrictions sont
[documentées](docs/statistics/LIVE_PIPELINE.md).

Chaque direction est ajustée une fois par `delta2 × n/(n+k)`. Les synergies
utilisent la moyenne des directions, les matchups leur demi-différence. Fit
individuel divisé par 9, équipe par 5, y compris en draft partielle. Valeur
inconnue et zéro observé restent distincts dans la couverture. Ces indices ne
sont pas des probabilités de victoire.

L’analyse utilise un compact quotidien Float64 avec masques directionnels,
Worker et cache local ; les fragments bruts restent un repli validé. La population
générale adverse impose 5 000 parties sur le rôle et pondère par les effectifs,
puis conditionne à l’unicité des champions. Ce seuil diffère du filtre de rôle
à 5 % des sélecteurs et des critères Best Fit.

Références : [modèle actuel](docs/statistics/BIDIRECTIONAL_SCORING.md),
[refresh et absences source](docs/statistics/DAILY_REFRESH_RECOVERY.md),
[format compact et performances](docs/statistics/COMPACT_ANALYSIS.md),
[recherche 2B](docs/analysis/find-best-compositions.md).

## Catalogue et assets

173 champions dans le catalogue livré, portraits locaux ; provenance et rangs
dans [docs/ASSETS.md](docs/ASSETS.md). Pour actualiser, examiner les changements
produits par `npm run catalogue:update`, puis vérifier tests et build avant de
committer catalogue et images. Cela ne collecte pas de statistiques.

Projet communautaire non affilié à Riot Games. Les assets League of Legends
appartiennent à Riot Games.
