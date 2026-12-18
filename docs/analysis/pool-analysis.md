# 3B — Global champion pool analysis

## Deux questions

Une seule composition alliée réalisable conserve le parcours [individuel](../statistics/SCOUTING_ANALYSIS.md).
Sinon, Find best compositions ouvre le [classement 2B](find-best-compositions.md).
Il compare les espérances conditionnelles de candidates. Pool analysis étudie au
contraire toutes les confrontations possibles, y compris celles sans finaliste.
Le premier accès déclenche un travail distinct du Worker. Le changement d’onglet
préserve les résultats et filtres. Le classement peut dépasser son budget sans
bloquer cet accès. Une modification effective des contraintes, de la graine ou
du snapshot annule la tâche et invalide les deux vues et les détails individuels.

## Loi et calcul

[pool.ts](../../src/analysis/pool.ts) utilise les mêmes entrées, le même corpus
compact (ou ses lignes brutes), le cache et les mêmes interactions ajustées que
2B. Ni les finalistes, ni leur tri, ni leur diversité n’entrent dans le calcul.

- Chaque candidat personnalisé commence avec un poids 1, y compris côté allié.
  Un pick imposé réduit le rôle à un singleton. Un rôle allié vide est incomplet.
  Une carte adverse générale utilise les nombres de parties du rôle à partir
  de 5 000 parties, sans seuil de proportion. Un pool épuisé reste invalide.
- Après bans et exclusions déterministes, un matching vérifie les dix postes.
  Toute répétition d’un champion entre rôles ou entre camps est interdite.
  Pour chaque affectation légale, la masse brute est le produit des dix poids.
  Une seule normalisation porte sur toutes les affectations légales.
- La marginale de A est donc proportionnelle à son poids initial multiplié par
  la masse adverse compatible Z_A. Avec huit autres picks fixés, Darius/Garen
  contre Darius/Malphite donne trois paires de poids 1/3. Garen apparaît deux
  fois plus souvent que Darius allié. Le modèle ne décrit ni préférences, ni
  ordre des picks, ni réponses stratégiques.

Jusqu’à **100 000** éléments du produit cartésien, énumérer toutes les combinaisons.
Ce seuil inclut les 59 049 combinaisons de trois candidats par poste et borne
les buffers au même nombre de lignes qu’en simulation. Sinon conserver 100 000
tirages acceptés, répétitions incluses, de poids unitaire. Le flux Mulberry32
local utilise la graine XOR 0x3b01da7a. Un conflit permet de rejeter immédiatement
la proposition entière sans tirer les rôles restants. Les poids ne changent jamais
en fonction des picks déjà tirés. La recherche 2B ne consomme aucun de ces tirages.

Si moins de 512 des 4 096 premières propositions sont acceptées, conserver les
succès puis tirer directement les affectations légales. Pour les c premiers
champions et le masque S des postes à remplir, poser F(0,∅)=1 et F(0,S)=0 sinon.

    F(c,S) = F(c−1,S) + Σ[r dans S] poids(c,r) × F(c−1,S sans r)

Le premier terme ignore c. Les autres l’affectent chacun à un seul rôle.
Un tirage uniforme dans la masse totale localise par dichotomie le plus grand
champion utilisé, puis choisit son rôle proportionnellement aux termes de la
somme. Répéter sur le préfixe et le masque restants donne exactement le même
produit conditionné, en dix étapes. La table contient (champions + 1) × 1024
doubles. Le budget de deux millions de propositions produit une erreur explicite
en cas d’épuisement. Aucune distribution partielle n’est publiée.

## Résultats

Les 45 tables de paires conservent valeurs et couverture directionnelle séparées.
Chaque ligne utilise 2/45 × (10 synergies alliées − 10 adverses + 25 matchups).
Les métriques, quantiles compensés, histogramme au pas 0,025 et la queue basse
fractionnaire reprennent les conventions individuelles. La dispersion concerne
les deux équipes, sans mesurer l’incertitude des Delta 2. P(D > 0) ne prédit
pas le taux de victoire.

[Enemy threats](enemy-threats.md) conserve le partage proportionnel des ex æquo,
le seuil de 200 observations uniquement en simulation et les statuts distincts.
La faisabilité d’un pick non vu se teste sur les dix rôles. Impact est une
association qui inclut les changements de compositions alliées compatibles.
Les deux buffers d’indices ont le même ordre que les scores et masses. Les
sommes de masses et scores pondérés par rôle sont additives par champion dans
chaque camp grâce à l’unicité. Aucune suggestion de ban.

Worst matchups trie le score brut croissant, puis les identifiants par rôle
allié et adverse. Seules les dix affectations identiques sont dédupliquées
pour l’affichage. Best overall conserve cet ordre. Balanced et High exigent
gloutonnement une distance minimale de 2 et 3 avec chaque ligne retenue.
La distance vaut 10 moins les deux tailles d’intersection de champions calculées
séparément par camp, sans tenir compte des permutations internes. Cinq lignes
initiales, au plus 50. En simulation il s’agit des pires cas observés.

## Mesures locales

Artefact réel du 17 décembre 2026, snapshot b293f5ac, Node, corpus déjà chargé,
sans rendu ni pauses du Worker. Candidats les plus joués par rôle, identiques
des deux côtés sauf indication contraire. Temps en ms pour la graine 42,
mesures indicatives sur machine partagée. Le coût supplémentaire avant ouverture
est nul pour la simulation. La colonne 2B donne une recherche séparée.

| Cas | 2B | Préparation 3B | Distribution | Menaces et listes | Acceptation initiale |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3 par rôle | 35 | 0,7 | 49 | 15 | exact, 7 776 légales |
| 5 par rôle | 241 | 0,6 | 219 | 19 | 27,4 % |
| 10 alliés, général adverse | 5 307 | 26 | 425 | 20 | 74,5 % |
| 4 alliés, Top et Mid imposés, Top et Jungle adverses imposés, reste général | 1 537 | 9 | 236 | 17 | 76,6 % |
| Même liste de 10 Top sur tous les postes | 14 700 | 2 | 390 | 131 | 0/4 096 puis tirage direct |

Buffers principaux en simulation, 2,8 Mo pour les équipes et scores, plus
0,8 Mo de poids au maximum en exact. Les variations positives de mémoire
ArrayBuffer observées atteignent environ 4,5 Mio, hors tas JS et corpus.
Le ramasse-miettes empêche d’en déduire un pic précis.

Sur trois graines supplémentaires (11, 90, 173), en forçant la simulation du
petit cas symétrique, moyennes de −0,000381 à +0,000641 contre 0 en exact,
écarts-types de 0,2110 à 0,2123 contre 0,2113. Sur les quatre graines, la
moyenne face au général varie de −0,00959 à −0,00810 et celle du cas de fort
chevauchement de −0,000105 à +0,000282. Les scores extrêmes et le classement
des menaces rares peuvent varier davantage.

[Tests mathématiques](../../tests/pool.test.ts) sur distributions exactes,
inversion, pondération, réduction à 2A et identités avant filtrage. Pour
100 000 tirages, la marge 0,008 dépasse cinq erreurs types binomiales au
pire cas. Les comparaisons de deux moyennes indépendantes utilisent cinq
erreurs types combinées. [Tests navigateur](../../tests/browser/analysis.spec.ts)
pour les onglets, les détails et l’invalidation en cours de calcul.
