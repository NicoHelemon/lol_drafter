# Suggested swaps (4A)

## Périmètre

Suggested swaps est disponible en Open, Ranked et Tournament, y compris en observation. Chaque perspective laisse l’autre équipe en place. Les gains des deux perspectives ne sont donc pas additifs.

## Signalisation et actions

Le seuil inclusif sur le gain brut est défini par `MIN_HIGHLIGHTED_SWAP_GAIN = 0.020` dans [swapActions](../../src/domain/swapActions.ts). Il ne change ni le classement ni la sélection de Pareto.

- Sous le seuil pour les deux équipes, aucun indicateur ni bouton de détails.
- Seule la meilleure permutation de chaque équipe atteignant le seuil marque ses portraits. Un échange simple au maximum de chaque côté se présente uniquement par des flèches.
- Dès qu’une équipe atteint le seuil, on regarde les listes complètes des deux équipes. Plusieurs options dans une même équipe donnent **View alternatives**. Une permutation complexe sans alternative donne **View swaps**. Les détails restent repliés au départ et conservent aussi les gains sous le seuil.

Le survol ou le focus clavier des flèches montre les destinations et le gain. Échap ferme l’infobulle. Survoler une ligne du panneau souligne ses champions.

Pour deux champions, les deux flèches réutilisent les permissions et la commande du glisser-déposer. On recherche un sens de déplacement autorisé et on vérifie les deux champions actuels. Le clic échange les champions immédiatement ou crée la demande habituelle entre deux propriétaires humains alliés (cinq secondes). Sur écran tactile, une confirmation indique d’abord les noms, destinations et modalités. Sans permission, la consultation reste possible. Les rôles des joueurs restent fixes. La version de Room invalide le dialogue et le contrôle de version existant dans `move_draft_pick` protège aussi contre les changements distants non encore reçus.

À partir de trois champions, les flèches ouvrent uniquement le détail correspondant. Aucune décomposition en échanges successifs. Le calcul des suggestions et l’exploration des alternatives restent sans écriture.

## Moteur

[Suggested swaps](../../src/domain/suggestedSwaps.ts) ordonne les postes occupés selon `ROLES`. Pour n picks, l’espace théorique hors identité contient 0, 0, 1, 5, 23 ou 119 alternatives. La recherche écarte en cours de construction les doublons et destinations impossibles. Elle conserve les cycles de toutes longueurs et leurs combinaisons. Les postes vides ne participent pas.

Un titulaire reste admissible. Pour changer de rôle, il faut figurer dans `rolePool` à destination (y compris un pool importé) ou atteindre simultanément 5 % des parties du champion sur ce rôle et 5 000 parties. Les Best Fits et compléments générés ne valent pas candidature. Seules les constantes de seuil sont partagées avec les Best Fits.

Pour chaque affectation finale, le moteur réutilise `teamAdvantage` sur une copie locale des picks. D reste le score allié moins le score ennemi. Le gain est D après moins D avant pour les alliés, l’inverse pour les ennemis. Aucun tirage ni projection des postes futurs. Les dénominateurs 9 et 5 restent fixes.

Toute interaction modifiée touche au moins un champion déplacé. Pour chacun, `scoreForTeam` doit avoir `known === total` dans les deux états. Une seule direction exploitable suffit, y compris une mesure nulle. Une paire inconnue entre deux champions immobiles s’annule. Le panneau signale les exclusions et le caractère provisoire des scores.

Seuls les gains positifs encore visibles à trois décimales sont retenus. Tri sur le gain brut décroissant, puis le nombre de déplacements croissant, puis la clé lexicographique des champions et postes dans l’ordre canonique. En parcourant ce tri, on garde chaque nouveau minimum strict du nombre de déplacements. L’ordre inverse donne la frontière de Pareto, du plus simple au plus complexe. Show all garde toutes les alternatives, ex æquo compris. Les indices et gains sont arrondis séparément à l’affichage.

## Données et invalidation

[StatisticsCache](../../src/data/shared.ts) mutualise les requêtes en vol et le cache de fragments par snapshot et couple champion–rôle. On ne demande que les rôles alternatifs participant à une permutation réalisable. Au maximum 20 clés par équipe, 40 pour les deux, soit un lot supplémentaire hors cache. Un fragment vide est exploitable comme absence d’observations. Une ligne omise par le serveur rend le chargement incomplet et autorise une nouvelle tentative.

[Le panneau](../../src/components/SuggestedSwaps.tsx) attend les scores de base puis charge le complément en parallèle des autres suggestions. L’index de comparaison reste local au panneau. Les paires supplémentaires ne rejoignent jamais le jeu de données de la Room ni les calculs de Best Fits. La clé inclut le snapshot, les sélections des deux équipes et les destinations réalisables. Un changement invalide immédiatement les résultats précédents. Le calcul suit aussi l’index de base et la calibration. Une erreur laisse la draft accessible et propose Retry. Aucune migration ni modification du pipeline.

## Vérification sur données réelles

Snapshot `454a42778a5282dfb96ed6697c6db6f96d479a46b7cbac3c559128fbac9f1ce6` du 18 décembre 2026. Drafts Open synthétiques à dix champions distincts, sans candidats explicites. Tirage uniforme par rôle parmi les 12 champions admissibles les plus joués, puis dans une série volontairement riche en flex parmi les 18 plus joués admissibles sur au moins deux rôles. Les deux équipes sont analysées séparément. Ces fréquences décrivent le corpus, pas la Solo Queue.

| Série | Drafts | Équipes avec alternative évaluable | Avec gain affichable | Meilleur gain à 3 déplacements ou plus | Alternatives évaluées | Bénéfiques |
|---|---:|---:|---:|---:|---:|---:|
| Populaires | 100 | 99/200 | 59/200 | 10/200 | 133 | 72 |
| Flex | 100 | 200/200 | 139/200 | 68/200 | 688 | 358 |

Aucune exclusion pour couverture dans ces deux séries. Les tests simulés couvrent les données manquantes et les candidatures exotiques.

### Cas à reproduire

Ordre Top, Jungle, Mid, Bottom, Support. Utiliser le même snapshot et ne pas ajouter de candidats alternatifs pour retrouver exactement ces classements.

1. **Alliés** Yone, Sylas, Ekko, Miss Fortune, Nami. **Ennemis** Aatrox, Wukong, Zed, Yunara, Thresh. L’échange Jungle/Mid gagne 0,017. Sylas Top, Ekko Jungle et Yone Mid gagnent 0,200. L’index passe de −0,144 à +0,056.
2. **Alliés** Irelia, Ekko, LeBlanc, Ashe, Xerath. **Ennemis** Zaahen, Sylas, Vladimir, Swain, Brand. Enemy swaps propose +0,208, +0,398 et +0,469 pour deux, trois et quatre déplacements. Le dernier donne Brand Jungle, Sylas Mid, Vladimir Bottom et Swain Support. L’index allié passe de +0,100 à −0,369. Show all contient 19 améliorations ennemies.

### Coût indicatif dans Chromium Cloud

Mesures après chargement des fragments de base, hors rendu. Un chargement à froid par exemple, 30 lectures à chaud et 40 évaluations des deux équipes, construction de l’index local comprise. Les volumes sont ceux du JSON décodé, pas du trafic compressé.

| Cas | Fragments complémentaires | JSON | Chargement à froid | Cache chaud moyen | Calcul médian / p95 |
|---|---:|---:|---:|---:|---:|
| 1 | 6 | 1,28 Mo | 539 ms | 0,04 ms | 2,2 / 5,2 ms |
| 2 | 17 | 3,32 Mo | 776 ms | 0,03 ms | 3,4 / 7,7 ms |

Une requête HTTP à froid par cas et aucune à chaud. La latence dépend du réseau. Le calcul reste local sur le fil principal.

Tests de référence dans [suggested-swaps.test.ts](../../tests/suggested-swaps.test.ts), [suggested-swaps.spec.ts](../../tests/browser/suggested-swaps.spec.ts) et [room-data.spec.ts](../../tests/browser/room-data.spec.ts).
