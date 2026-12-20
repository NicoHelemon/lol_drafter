# 3A — Enemy threats & worst enemy compositions
La [3B](pool-analysis.md) réutilise ces diagnostics sur les deux équipes et remplace la liste individuelle par Worst matchups dans son propre onglet.
La [3C](suggested-bans.md) agrège les apparitions brutes avant les filtres pour calculer les gains de ban.

## Contrat de calcul

Dans [le Worker](../../src/analysis/analysis.worker.ts), la branche d’analyse
individuelle appelle [enemyDiagnostics](../../src/analysis/enemies.ts) après
`finish()`. L’analyse directe et View details utilisent la même branche et le
même cache de détails. Aucun travail supplémentaire dans la recherche 2B.
Les contrôles d’annulation interviennent entre les phases et par blocs de
16 384 scénarios pendant la sélection. Le temps est inclus dans `statisticsMs`.

Pour chaque tirage accepté i, le poids w vaut la masse conditionnelle exacte
ou 1 en simulation. Les répétitions restent dans les sommes. Pour chaque
champion-rôle C, conserver le nombre de lignes, la masse m, la somme s des
w × D, la masse b strictement sous Q10 et la masse e à Q10. Ces quantités
s’additionnent entre les rôles d’un champion car il apparaît au plus une fois
par équipe. Avec M, B et E les masses correspondantes sur tous les scénarios
et t = M / 10, la fraction de chaque ex æquo est f = (t − B) / E, bornée
à [0, 1] pour les arrondis. Q10 est celui des métriques existantes sur scores bruts.

- Appearance = m / M.
- Mean = s / m et Impact = Mean − moyenne globale quand m > 0.
- Worst 10% presence = (b + f × e) / t. Lift = présence / appearance si m > 0.

Le filtrage est uniquement visuel. Les choix déjà exclus par les alliés ou bans
sont absents des pools préparés. Pour un choix restant sans occurrence, le support
exact ou un appariement avec ce choix imposé en simulation distingue impossibilité
et absence de tirage. Un seul choix réalisable sur un rôle est garanti et reçoit
un impact nul. Le compteur minimal de 200 ne s’applique qu’aux simulations.
La couverture conserve les compteurs directionnels de l’analyse complète.

## Présentation

Les menaces se trient sur les valeurs non arrondies, puis par rôle et ID.
Les pires équipes sont extraites par tas minimum sur les indices des scénarios
(score allié croissant, puis identifiants dans l’ordre des postes). Les doublons
de même affectation ont le même score et sont adjacents. La sélection gloutonne
compare les ensembles de champions avec une distance minimale de 0, 2 ou 3.
Les trois listes conservent jusqu’à 50 indices chacune. Le panneau replié
utilise automatiquement Balanced (distance 2), puis complète depuis la liste
brute avec les changements d’au moins un champion, enfin les permutations de
rôles distinctes. Le premier exemple reste le minimum. Les tris, filtres et
changements d’affichage ne déclenchent aucun tirage. En simulation, seuls les
adversaires observés peuvent figurer dans la liste. Aucune causalité ni
recommandation de ban n’est déduite de ces associations.

## Vérifications et mesures locales

Snapshot compact du 17 décembre 2026, `b293f5ac…`, k du snapshot, aucun ban.
Node 24 avec GC exposé, une chauffe puis médianes sur les graines 42, 71232,
20261217, 10 et 11. Durée initiale de la construction du moteur à finish()
sur données préparées. Diagnostic mesuré séparément sur les mêmes buffers,
hors attente du planificateur du Worker, téléchargement et rendu. Mémoire
temporaire estimée par hausse de heapUsed + arrayBuffers aux points de contrôle
après GC initial. Le volume ajouté au résultat est mesuré par sérialisation V8.
Ces mesures dépendent de la machine et du GC et ne bornent pas le pic du navigateur.

| Cas | Scénarios | Initial | Ajout | Mémoire temporaire observée | Résultat ajouté |
|---|---:|---:|---:|---:|---:|
| Général A | 100 000 | 84,2 ms | 15,4 ms | 1 361 Kio | 50,1 ko |
| Général B | 100 000 | 73,3 ms | 12,0 ms | 1 290 Kio | 49,6 ko |
| Pools de cinq par poste A | 3 000 exacts | 6,9 ms | 4,1 ms | 396 Kio | 4,1 ko |
| Top et Jungle limités à trois A | 100 000 | 58,8 ms | 15,2 ms | 2 015 Kio | 28,5 ko |

A = 58/64/103/202/89, B = 266/56/134/81/43. Pools de scouting construits
avec les plus joués disponibles par poste et pondérés uniformément.
En général, 58 à 62 couples sur 339 à 342 sont sous 200 occurrences.
Leur masse divisée par cinq vaut 1,61 à 1,76 % des places. À 100 occurrences,
0 à 4 seraient masqués, à 500 environ 130. Aucun couple sous 200 dans les
cinq premiers des deux cas généraux ou du cas mixte. Garder 200 comme
garde-fou initial. Cette étude limitée ne prouve aucune optimalité du seuil.

Tests dans [enemies.test.ts](../../tests/enemies.test.ts) et
[analysis.spec.ts](../../tests/browser/analysis.spec.ts).
