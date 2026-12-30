# Find best compositions — étape 5E.2B
Voir aussi [Pool analysis](pool-analysis.md), seconde perspective indépendante du classement.

Recherche locale dans le Worker d’Analyze composition. Aucun changement des Rooms, de la collecte, de la calibration ou du schéma Supabase.

## Comportement de l’interface

- Le bouton + ajoute des candidats sans les sélectionner. Cliquer sur un candidat le sélectionne en doré et l’impose dans tous les calculs ; un second clic le désélectionne. Il n’existe plus de contrôle distinct Lock pick ou Change.
- Unselect all retire seulement les sélections explicites de l’équipe. Les candidats, profils importés, autres pools et bans sont conservés. Le sélecteur commence avec le filtre du rôle, désactivable pour les picks exotiques.
- Une carte ennemie vierge utilise la population générale pondérée par les parties sur le rôle (seuil 5 000). Un pool de plusieurs candidats est uniforme ; un singleton est déterminé ; une sélection dorée impose son champion. Un profil importé vide est signalé comme incomplet. Un pool devenu indisponible après exclusions ne revient jamais à la population générale.
- Avec cinq postes alliés personnalisés, Analyze composition lorsqu’une seule composition alliée légale subsiste, Find best compositions lorsqu’il y en a plusieurs. Un profil vide ou une incompatibilité désactive le calcul. Depuis la 3B bis, un poste allié anonyme mène directement à [Analyze pools](pool-analysis.md).
- `configurationSpace` vérifie la légalité sur les dix postes par appariement biparti. Après un premier appariement, supprimer successivement chacune des cinq arêtes alliées permet de distinguer une affectation alliée unique de plusieurs, sans énumérer les compositions. Cette vérification de présentation ne modifie pas le moteur de recherche.
- Les contraintes envoyées au Worker utilisent l’API existante : ses sélections imposées (`locks`) correspondent désormais directement aux champions dorés. Les candidats alliés ne sont pas pondérés par popularité.
- Les profils, leurs identités et tous leurs pools secondaires restent dans l’état de l’éditeur. `searchInput` est une projection de calcul pour les rôles fixes, sans modification des profils sauvegardés.
- Cinq résultats affichés initialement ; Show more permet d’en consulter jusqu’à 50 parmi les finalistes. Les en-têtes des quatre colonnes statistiques trient seulement les recommandations déjà retenues ; le rang initial par espérance reste visible.
- View details ouvre le moteur 5E.2A avec les cinq alliés imposés, sans modifier les sélections. Cinq analyses détaillées restent en cache dans l’onglet et le classement reste consultable.
- Select composition impose explicitement les cinq champions dans les cartes alliées. Les autres candidats, profils, populations adverses et bans sont conservés. Les résultats de recherche antérieurs sont invalidés lorsque ces contraintes changent.
- La page détaillée présente cinq cartes : moyenne, écart-type, intervalle central Q10–Q90, moyenne des 10 % les plus défavorables et proportion favorable. Les indices utilisent trois décimales. L’histogramme est symétrique autour de zéro, à pas 0,025, avec moyenne, Q10 et Q90.
- Les méthodes, nombres de scénarios, graines, contributions et couvertures directionnelles sont dans Calculation details. Toute interaction inconnue, même de masse très faible, conserve un avertissement visible ; un zéro connu reste distinct d’une interaction absente.

## Classement et diversité

**Best overall** ouvre le classement par espérance décroissante, même au dernier poste libre. Le départage utilise l’identifiant des cinq affectations dans l’ordre des rôles uniquement lorsque les moyennes avant arrondi sont égales.

Balanced et High parcourent indépendamment le classement complet. Chaque composition doit avoir respectivement au moins deux ou trois champions différents de chacune des compositions déjà retenues. La distance ignore les rôles. Deux permutations peuvent donc avoir des scores différents et une distance nulle. Chaque liste s’arrête à 50 ou à épuisement.

Le worker évalue les distributions de l’union des trois listes, une fois par affectation. Il publie d’abord les cinq premières lignes de chaque mode, puis les compléments vers 25 et 50. Les rangs sont définitifs dès la première publication. Le tri local porte sur le palier affiché. Un changement de mode ramène à cinq lignes. Une ouverture de détail non mémorisé pendant le calcul attend la fin de la recherche pour réutiliser le même worker.

## Calcul et précision

Après les bans et les sélections, la génération rejette les doublons. Un appariement sur les postes adverses vérifie la faisabilité indépendamment des simulations. La recherche refuse les espaces dépassant deux millions de combinaisons cartésiennes ou un million de compositions alliées légales.

Pour chaque champion adverse potentiel, le moteur représente les poids des rôles par un facteur `1 + Σ wᵣ xᵣ`. Le produit utilise 32 coefficients, un par sous-ensemble des cinq rôles. Un même champion ne peut occuper deux postes et tout terme avec un rôle répété est nul. Le coefficient des cinq rôles donne la masse légale. Le moteur retire les facteurs des cinq alliés par substitution puis normalise les contributions sur les seules réponses compatibles. Le score conserve le facteur 2/45, les interactions ajustées et le signe négatif des synergies ennemies. Les valeurs inconnues restent nulles dans le score et manquantes dans la couverture.

Une masse fragile ou un contrôle numérique incohérent entraîne un recalcul avec les moments vérifiés de 5E.2A sur les pools réduits. Si ce calcul échoue aussi, la recherche repart avec le protocole historique. Son éventuelle présélection est signalée et l’optimalité globale n’est alors plus garantie. Les repêchages par statistiques de queue sont réservés à ce repli approximatif.

La distribution utilise l’énumération pondérée jusqu’à 50 000 combinaisons cartésiennes adverses. Au-delà, elle utilise les adversaires compatibles parmi 100 000 tirages communs. En dessous de 20 000 tirages compatibles, le moteur réévalue directement la distribution conditionnelle. La dispersion reste centrée sur la moyenne empirique. Calculation details précise la méthode et l’effectif de chaque ligne. Les statistiques simulées peuvent varier dans View details, qui utilise un autre flux de tirages.

Le cache des facteurs conserve au plus 64 colonnes champion-rôle, soit environ 67 Mio à 100 000 tirages hors autres tampons. Il recycle les colonnes sans retirer de candidats. Une modification des contraintes ou de l’instantané invalide le classement et les publications tardives.

## Vérification reproductible

Tests unitaires : `npm test`. Tests navigateur : `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e -- tests/browser/analysis.spec.ts --project=accounts`.

Benchmark hors réseau, avec un snapshot compact déjà présent :

```bash
node scripts/statistics/benchmark_composition_search.mjs SNAPSHOT_DIR OUTPUT_DIR
```

Le dossier source doit contenir `context.json`, `generation.json` et `snapshot/analysis-v1/` de ce même snapshot. Aucun téléchargement ni écriture Supabase. Le script produit les mesures Chromium, les graines, les résultats individuels, les finalistes et une référence exhaustive indépendante pour le cas de scouting large. Ajouter `--quick` pour un seul petit cas.

Voir la [galerie 5E.2B](../exact-search/README.md) et les [mesures historiques de la 2B](find-best-compositions-validation.md).
