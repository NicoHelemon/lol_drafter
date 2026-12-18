# 3B et 3B bis — Global champion pool analysis

## Deux questions

Avec cinq postes alliés personnalisés, une seule composition réalisable
conserve le parcours [individuel](../statistics/SCOUTING_ANALYSIS.md).
Plusieurs compositions personnalisées ouvrent Find best compositions et le [classement 2B](find-best-compositions.md).
Il compare les espérances conditionnelles de candidates. Pool analysis étudie au
contraire toutes les confrontations possibles, y compris celles sans finaliste.
Le premier accès déclenche un travail distinct du Worker. Le changement d’onglet
préserve les résultats et filtres. Le classement peut dépasser son budget sans
bloquer cet accès. Une modification effective des contraintes, de la graine ou
du snapshot annule la tâche et invalide les deux vues et les détails individuels.

## 3B bis — rôles anonymes et analyse partielle

Dès qu’un poste allié est anonyme, Analyze pools ouvre la distribution sans
lancer le classement ni afficher ses onglets. Ce parcours reste valable quand
les contraintes déterminent de fait une seule combinaison. La faisabilité
repose sur un appariement des dix postes avec des champions distincts, sans
énumérer les compositions alliées. Le seuil exact reste indépendant de ce choix.

- Pour chaque camp, une carte sans sélection, candidat ni profil utilise les
  parties sur le rôle comme poids à partir de 5 000 parties, sans seuil de part
  de rôle. Supprimer le dernier candidat manuel rétablit cette population.
- Un profil importé vide bloque le calcul jusqu’à ajout d’un candidat ou retrait
  du profil. Un pool personnalisé épuisé après exclusions reste incompatible.
  La clé des résultats distingue ces états avant toute exclusion.
- Les deux camps utilisent la même préparation dans le Worker. Les lignes brutes
  couvrent aussi les rôles anonymes face à un rôle adverse personnalisé.
  La sélection par fonction de répartition pondère chaque rôle anonyme. Les
  alliés personnalisés conservent leur tirage uniforme et leur flux aléatoire.
- Le premier filtre Allied picks tient compte des rôles personnalisés qui
  admettent réellement plusieurs choix, y compris rares ou non observés.
  Un seul donne le rôle, plusieurs donnent Custom pools. Sans rôle variable
  ou avec cinq rôles personnalisés, All roles reste la valeur initiale.
  Enemy picks commence toujours sur All roles. Les filtres sont locaux.

### Vérifications et mesures de la 3B bis

Le jeu synthétique pondéré à trois candidats par rôle produit 7 776
confrontations légales symétriques. Les tests vérifient les marginales et
impacts par rôle, la moyenne nulle et les masses de chaque signe. Le test à
cinq candidats utilise 100 000 tirages et une tolérance de cinq erreurs types.
Un autre test retrouve les fréquences 5/11 et 6/11 d’un pool solo et compare
les moyennes conditionnelles aux sélections imposées. Les cinq cas complets
de la 3B, graine 42, ont redonné les mêmes empreintes des scores, poids,
affectations, couvertures, contributions et diagnostics que le commit 8557a21.

Snapshot du 17 décembre 2026, b293f5ac, déjà en mémoire. Médianes Node sur
cinq graines (42, 11, 90, 173, 13) après échauffement, en ms. Le temps de
distribution inclut les scores et métriques. Les pauses du Worker, le réseau
et le rendu sont exclus. Chaque ligne correspond à 100 000 tirages acceptés.

| Cas | Préparation | Distribution | Diagnostics | Acceptation |
| --- | ---: | ---: | ---: | ---: |
| Dix anonymes | 13,1 | 180,4 | 14,3 | 78,2 % |
| Solo Top | 9,6 | 180,5 | 9,8 | 78,0 % |
| Duo Top et Jungle | 12,1 | 186,2 | 10,6 | 74,9 % |
| Partiel avec trois bans | 5,3 | 195,8 | 12,8 | 71,0 % |

En solo Top, graine 42, les impacts sont Camille +0,037, Renekton +0,020,
Malphite +0,010, Darius −0,027 et Garen −0,041. Ces écarts concernent
uniquement le pool et le snapshot de cet exemple. Le duo ajoute Lee Sin,
Nocturne, Darius, Vi et Graves en Jungle. Le cas partiel ajoute Ahri et Leona
imposées dans des camps opposés, Jhin ou Caitlyn en ADC adverse et les bans
Garen, Miss Fortune et Nami. Avant la symétrisation de la 3C, la moyenne sur dix rôles anonymes variait de
−0,00166 à +0,00123 selon la graine, pour un écart-type voisin de 0,220.

## Symétrie des camps

À partir de la 3C, le moteur compare les listes de champions disponibles
triées et vérifie la proportionnalité exacte des poids pour chacun des cinq
couples de rôles. Les exclusions et la contrainte d’unicité sont communes.
Aucune décision ne dépend de la moyenne mesurée. Les distributions
asymétriques conservent leur calcul antérieur.

Dans ce seul cas, chaque confrontation de poids w contribue pour w/2 avec
D et w/2 avec −D en échangeant les équipes. En exact, ce regroupement
préserve la loi déjà symétrique. En Monte-Carlo, les 100 000 tirages
indépendants restent les seules observations. Les scores et les équipes
brutes ne sont ni dupliqués ni modifiés. Worst matchups continue de lister
uniquement les confrontations réellement évaluées. Les compteurs de rejet,
d’acceptation et de tirage direct restent inchangés.

- Moyenne et médiane nulles, variance égale au second moment, probabilités
  favorables et défavorables égales à la moitié de la masse non nulle.
  Les contributions internes sont opposées et la contribution croisée est
  nulle. Les couvertures internes des deux équipes sont moyennées.
- [Calcul des quantiles](../../src/analysis/symmetric.ts) par les plus grands
  20 % de |D|. Q10 utilise la borne inférieure du quantile et Q90 son
  opposé. En cas de palier de la fonction de répartition, cette convention
  choisit les deux extrémités extérieures. L’espérance de la queue répartit
  la masse restante au prorata des ex æquo.
- Chaque barre positive [a,b[ a une barre miroir ]−b,−a]. Le zéro est
  partagé par moitié entre les deux barres centrales, en gris. Les effectifs
  pondérés des barres totalisent toujours N.
- Pour un champion-rôle, la fréquence et le seuil de 200 utilisent
  (effectif allié + effectif adverse)/2. Une apparition dans un tirage
  apporte donc 0,5 à chaque camp. La somme des scores alliés est la
  demi-différence des deux sommes brutes. Les présences extrêmes sont
  communes, les impacts sont opposés. À impact égal, les deux classements
  départagent par ordre de rôle puis identifiant numérique. Les miroirs
  ne fournissent aucune observation indépendante pour une erreur type.

Sur le snapshot b293f5ac, graine 20261216, Qiyana Jungle passe de
+0,07414 et −0,06469 à ±0,06943 avec exactement les mêmes scores bruts.

## Loi et calcul

[pool.ts](../../src/analysis/pool.ts) utilise les mêmes entrées, le même corpus
compact (ou ses lignes brutes), le cache et les mêmes interactions ajustées que
2B. Ni les finalistes, ni leur tri, ni leur diversité n’entrent dans le calcul.

- Chaque candidat personnalisé commence avec un poids 1, y compris côté allié.
  Un pick imposé réduit le rôle à un singleton. Un profil vide est incomplet.
  Une carte anonyme utilise les nombres de parties du rôle à partir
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

### Champion insights

Un seul tableau permet de consulter les deux camps dans Pool analysis.
**Allied picks** est sélectionné par défaut, par Impact décroissant.
**Enemy picks** commence par les impacts les plus négatifs. Les tris,
filtres par rôle et limites de lignes sont indépendants. Cinq lignes sont
visibles initialement. Changer de perspective ne sollicite pas le Worker.
Depuis la 3C, [Suggested bans](suggested-bans.md) est disponible dans les deux
modes. Appliquer un ban relance la distribution. Quand les cinq alliés sont
déterminés, notamment dans View details, [Enemy picks](enemy-threats.md)
est la perspective initiale et Allied picks est masqué.

Pour chaque champion-rôle C, [le Worker](../../src/analysis/enemies.ts)
reprend les mêmes scores bruts D et les mêmes poids w (1 en simulation).
Si M est la masse totale et m la masse contenant C, Appearance vaut m/M.
La moyenne conditionnelle est la somme des wD contenant C divisée par m.
Impact soustrait la moyenne globale à cette moyenne conditionnelle. Imposer
C sur son rôle, toutes choses égales par ailleurs, conserve les mêmes poids
relatifs entre confrontations compatibles. La moyenne obtenue est donc
cette espérance conditionnelle. Les contraintes sur les autres champions
peuvent changer, ce qui exclut une interprétation causale ou stratégique.

Pour Best 10% presence, prendre la masse B strictement au-dessus de Q90 et
la masse E à Q90. Appliquer à chaque ex æquo la fraction
f = (M/10 − B)/E, bornée entre 0 et 1 pour les erreurs d’arrondi.
La présence vaut (B_C + f E_C)/(M/10), où les indices C restreignent les
sommes aux confrontations contenant C. Le Lift divise cette présence par
Appearance. Le même calcul utilise les scores strictement sous Q10 côté
adverse. Les quatre identités par rôle se vérifient avant filtrage.

Le classement de chaque camp écarte les picks garantis (Impact nul),
impossibles, réalisables non observés et ceux sous 200 observations en
Monte-Carlo. En exact, toute masse positive variable est classée.
La faisabilité d’un pick non vu se teste sur les dix rôles.
Les deux buffers d’indices ont le même ordre que les scores et masses. Les
sommes de masses et scores pondérés par rôle sont additives par champion dans
chaque camp grâce à l’unicité. La 3C utilise ces sommes pour Suggested bans.

### Worst matchups

Worst matchups trie le score brut croissant, puis les identifiants par rôle
allié et adverse. Seules les dix affectations identiques sont dédupliquées
pour l’affichage. Le panneau est fermé par défaut. Le premier exemple est
le pire cas, suivi des exemples Balanced (distance minimale 2). Si nécessaire,
la liste brute complète les exemples par distance minimale 1, puis 0 pour les
permutations. Cet ordre de présentation ne modifie aucune métrique.
La distance vaut 10 moins les deux tailles d’intersection de champions calculées
séparément par camp, sans tenir compte des permutations internes. Cinq lignes
initiales, au plus 50. En simulation il s’agit des pires cas observés.

### Coût supplémentaire de la vue alliée

Comparaison locale avec 75e26c5 sur le même artefact et les mêmes scénarios
(graine 42), médiane de 18 différences de temps avec ordre alterné après
échauffement. Les points de reprise du Worker sont remplacés par des promesses
immédiates. Le volume est celui des lignes alliées sérialisées par V8, hors
tas temporaire et rendu. Les résultats adverses et les listes Worst matchups
sérialisés sont identiques avant et après sur les trois cas.

| Pools | Scénarios | Temps ajouté | Octets ajoutés |
| --- | ---: | ---: | ---: |
| 3 par rôle des deux côtés | 7 776 exacts | 0,25 ms | 2 184 |
| 5 par rôle des deux côtés | 100 000 simulés | 3,31 ms | 3 660 |
| 10 alliés par rôle contre le général | 100 000 simulés | 2,56 ms | 7 307 |

Un parcours supplémentaire de cinq positions par scénario suffit.
Les accumulateurs temporaires occupent cinq lignes par champion du catalogue.
Aucun buffer de scénarios supplémentaire. Les tests comparent les deux camps
par symétrie et confrontent les moyennes conditionnelles à des picks imposés,
en exact puis sur trois exemples simulés avec cinq erreurs types combinées.

## Mesures locales avant Allied picks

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
petit cas symétrique avant la 3C, moyennes de −0,000381 à +0,000641 contre 0 en exact,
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
