# Find best compositions — étape 2B
Voir aussi [Pool analysis](pool-analysis.md), seconde perspective indépendante du classement.

Recherche locale dans le Worker d’Analyze composition. Aucun changement des Rooms, de la collecte, de la calibration ou du schéma Supabase.

## Comportement de l’interface

- Le bouton + ajoute des candidats sans les sélectionner. Cliquer sur un candidat le sélectionne en doré et l’impose dans tous les calculs ; un second clic le désélectionne. Il n’existe plus de contrôle distinct Lock pick ou Change.
- Clear selections retire seulement les sélections explicites de l’équipe. Les candidats, profils importés, autres pools et bans sont conservés. Le sélecteur commence avec le filtre du rôle, désactivable pour les picks exotiques.
- Une carte ennemie vierge utilise la population générale pondérée par les parties sur le rôle (seuil 5 000). Un pool de plusieurs candidats est uniforme ; un singleton est déterminé ; une sélection dorée impose son champion. Un profil importé vide est signalé comme incomplet. Un pool devenu indisponible après exclusions ne revient jamais à la population générale.
- Avec cinq postes alliés personnalisés, Analyze composition lorsqu’une seule composition alliée légale subsiste, Find best compositions lorsqu’il y en a plusieurs. Un profil vide ou une incompatibilité désactive le calcul. Depuis la 3B bis, un poste allié anonyme mène directement à [Analyze pools](pool-analysis.md).
- `configurationSpace` vérifie la légalité sur les dix postes par appariement biparti. Après un premier appariement, supprimer successivement chacune des cinq arêtes alliées permet de distinguer une affectation alliée unique de plusieurs, sans énumérer les compositions. Cette vérification de présentation ne modifie pas le moteur de recherche.
- Les contraintes envoyées au Worker utilisent l’API existante : ses sélections imposées (`locks`) correspondent désormais directement aux champions dorés. Les candidats alliés ne sont pas pondérés par popularité.
- Les profils, leurs identités et tous leurs pools secondaires restent dans l’état de l’éditeur. `searchInput` est une projection de calcul pour les rôles fixes, sans modification des profils sauvegardés.
- Cinq résultats affichés initialement ; Show more permet d’en consulter jusqu’à 50 parmi les finalistes. Les en-têtes des quatre colonnes statistiques trient seulement les recommandations déjà retenues ; le rang initial par espérance reste visible.
- View details ouvre le moteur 2A, exact ou 100 000 simulations conditionnelles, sans modifier les sélections. Cinq analyses détaillées restent en cache dans l’onglet et le classement reste consultable.
- Select composition impose explicitement les cinq champions dans les cartes alliées. Les autres candidats, profils, populations adverses et bans sont conservés. Les résultats de recherche antérieurs sont invalidés lorsque ces contraintes changent.
- La page détaillée présente cinq cartes : moyenne, écart-type, intervalle central Q10–Q90, moyenne des 10 % les plus défavorables et proportion favorable. Les indices utilisent trois décimales. L’histogramme est symétrique autour de zéro, à pas 0,025, avec moyenne, Q10 et Q90.
- Les méthodes, nombres de scénarios, graines, contributions et couvertures directionnelles sont dans Calculation details. Toute interaction inconnue, même de masse très faible, conserve un avertissement visible ; un zéro connu reste distinct d’une interaction absente.

## Diversité

Classement initial par espérance, puis sélection gloutonne : conserver la meilleure composition et accepter la suivante seulement si elle diffère suffisamment de chacune des précédentes.

Distance : `5 - nombre de champions communs`, sans tenir compte des rôles.

- Best overall : classement pur, sans filtre de diversité.
- Balanced diversity, par défaut : au moins deux champions différents.
- High diversity : au moins trois champions différents.

La présélection interne conserve aussi des candidates diversifiées : on ne filtre pas seulement les cinq premiers résultats. Le filtre ne modifie ni les scores ni les pondérations. Il ne maximise pas un score global sur un ensemble de cinq compositions. Un manque de résultats est signalé comme un manque parmi les finalistes évalués, sans prétendre prouver une impossibilité globale.

## Calcul et précision

La factorisation conserve les valeurs Float64 et les masques directionnels du corpus :

`D(A,B) = (2/45) [C_A + somme_a F(a,B) - E_B]`.

Les adversaires communs excluent seulement les bans et les alliés imposés. Chaque composition A filtre ensuite ses propres conflits et renormalise les poids. Un appariement combinatoire vérifie la faisabilité indépendamment des scénarios observés. Les valeurs inconnues restent nulles dans le score et manquantes dans la couverture, distinctes des zéros observés.

1. Générer toutes les compositions alliées légales, leur constante de synergie et leur faisabilité adverse.
2. Si le produit cartésien adverse est au plus 50 000, énumérer son support légal pondéré. Utiliser l’exact si le coût réel est au plus 20 millions de confrontations, ou si son support est plus petit que l’échantillon exploratoire prévu : échantillonner davantage serait alors plus cher et moins précis.
3. Sinon explorer toutes les compositions avec 5 000 scénarios communs jusqu’à 4 000 candidates, 2 500 jusqu’à 8 000, puis 1 000 au-delà. Pas de phase à 100–250 scénarios non validée.
4. Conserver les 500 meilleures espérances et jusqu’à 50 candidates diversifiées par niveau. Réévaluer sur 5 000 nouveaux scénarios, ou exactement si cela coûte moins. Conserver les 50 meilleures espérances, jusqu’à 25 diversifiées par niveau et dix candidates selon chacune des deux mesures de queue.
5. Réévaluer ces finalistes exactement ou sur 100 000 scénarios communs indépendants. Calculation details indique pour chaque résultat le nombre de scénarios réellement compatibles, la méthode et l’erreur standard de sa moyenne Monte Carlo. Le classement approximatif n’est jamais présenté comme globalement optimal.

Les flux des trois phases sont dérivés de la graine utilisateur par XOR avec des constantes distinctes, convertis en uint32. Les adversaires Monte Carlo répétés sont conservés. Le nombre final de scénarios compatibles varie selon A : les 100 000 tirages communs ne signifient pas 100 000 tirages conditionnels par candidate.

Si moins de 100 scénarios compatibles subsistent en exploration, ou moins de 20 000 en phase finale Monte Carlo, utiliser le moteur 2A conditionné directement à A, exact si possible. Si ce moteur échoue à échantillonner efficacement, la recherche remonte une erreur de précision/échantillonnage ; elle ne classe pas silencieusement A comme impossible et ne publie pas de résultat partiel.

Les phases intermédiaires réutilisent les facteurs, les masques et les tampons. Pas d’histogramme par candidate ; seuls les finalistes et la phase de raffinement reçoivent les métriques de queue. Le chemin de secours 2A et l’énumération du support commun réutilisent leur moteur existant. Les histogrammes individuels visibles sont construits lors d’Analyze.

## Limites explicites

- Au plus 2 millions de combinaisons cartésiennes et 1 million de compositions alliées légales. Dépassement : demander de imposer des champions ou réduire les pools, sans troncature silencieuse.
- Matrice de facteurs limitée à 160 Mio, hors corpus et buffers. Dépassement explicite, sans réduction arbitraire des candidats.
- Progression par phase et annulation coopérative. Les messages d’un travail annulé ou invalidé sont ignorés.
- La diversité dépend des finalistes conservés. Aucune garantie d’optimalité globale d’une recherche approximative, ni de maximisation combinatoire de la diversité.
- Les temps sont ceux du calcul local ; ils dépendent du navigateur, du matériel et du nombre de replis conditionnels.

## Vérification reproductible

Tests unitaires : `npm test`. Tests navigateur : `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e -- tests/browser/analysis.spec.ts --project=accounts`.

Benchmark hors réseau, avec un snapshot compact déjà présent :

```bash
node scripts/statistics/benchmark_composition_search.mjs SNAPSHOT_DIR OUTPUT_DIR
```

Le dossier source doit contenir `context.json`, `generation.json` et `snapshot/analysis-v1/` de ce même snapshot. Aucun téléchargement ni écriture Supabase. Le script produit les mesures Chromium, les graines, les résultats individuels, les listes conservées à chaque présélection et une référence exhaustive indépendante pour le cas de scouting large. Ajouter `--quick` pour un seul petit cas.

Voir `find-best-compositions-validation.md` pour les mesures du snapshot du 17 décembre et les contrôles de qualité.
