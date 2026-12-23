# Draftroom 5A | Faut-il projeter la fin de la draft ?

**Oui, surtout pour départager les premières options.** Je recommande de préparer une 5B limitée à l’espérance finale et à la comparaison des picks d’un rôle. Le Fit immédiat garde son utilité pour comprendre ce que les champions révélés apportent déjà. Les deux classements convergent naturellement à la fin de la draft.

Étude hors application sur la version de `main` [7f5c45a](https://github.com/NicoHelemon/lol_drafter/commit/7f5c45af3cb772b277e4c2e69993cbf3c8b3b61c). Les statistiques sont réelles, les drafts sont construites. **Un gain de 0,01 est un gain de Draft index selon le modèle. Il ne mesure aucune variation démontrée du taux de victoire.**

## Ce qui changerait pour un joueur

Prenons un lobby sans pools renseignés, avec Gnar Top et Galio Mid déjà choisis par les alliés. Parmi les cinq options Jungle reconstituées, Master Yi a le meilleur Fit (+0,265). Taliyah est derrière (+0,234). En projetant la fin de la draft, Master Yi donne un avantage attendu de +0,106 et Taliyah de +0,217.

D’où vient cet écart ? Master Yi profite davantage de Galio. Taliyah perd environ 0,012 point d’avantage sur les deux interactions connues, puis récupère environ 0,101 point sur les cinq matchups futurs et 0,019 sur les deux futurs alliés. Le reste vient du changement de distribution des autres picks par unicité. **Le calcul permet de montrer pourquoi un choix moins séduisant dans l’immédiat peut devenir intéressant.** Cet exemple a été choisi pour sa lisibilité et son écart élevé.

### Cinq options proches de ce que la Room propose déjà

Sur les rôles anonymes, j’ai reconstitué les trois Best Fits et les compléments populaires, avec cinq options populaires quand aucun Fit n’est informatif. Les deux classements comparent exactement les mêmes champions. La projection utilise toujours l’ensemble de la population pour les autres rôles.

| Picks révélés | Rôles comparés | Spearman | Premier choix différent | Communs aux deux top 3 | Gain moyen | Gain ≥ 0,010 |
|---:|---:|---:|---:|---:|---:|---:|
| 2 | 96 | 0,842 | 37,5 % | 2,90 | +0,01114 | 31,3 % |
| 4 | 72 | 0,878 | 33,3 % | 2,97 | +0,00634 | 22,2 % |
| 6 | 48 | 0,942 | 12,5 % | 3,00 | +0,00164 | 4,2 % |
| 8 | 24 | 0,988 | 8,3 % | 3,00 | +0,00007 | 0 % |
| 9 | 12 | 1,000 | 0 % | 3,00 | 0 | 0 % |

Après deux ou quatre picks, la projection choisit un autre premier champion **60 fois sur 168**. Les deux méthodes retiennent presque toujours les mêmes trois noms. L’intérêt principal est donc de les ordonner. À huit picks, les deux inversions sont pratiquement sans enjeu. Le repère de 0,010 sert à lire les résultats. Ce n’est pas une règle de produit.

**À zéro pick**, tout le monde a le même Fit. Il serait trompeur de mesurer des changements face à l’ordre alphabétique. Sur les cinq options populaires, l’écart moyen entre le premier choix projeté et un choix uniforme est de 0,042 point. Les 120 lignes d’ouverture anonymes répètent les dix mêmes rôles sur douze trajectoires. Une espérance globale de zéro par symétrie est parfaitement compatible avec des espérances différentes après avoir imposé un champion.

### Et si l’on connaît les pools ?

Même liste de départ de huit champions par rôle, mêmes picks révélés, 124 décisions alliées par hypothèse entre deux et huit picks. Les champions déjà pris sont retirés.

| Pools disponibles pour projeter | Spearman | Premier choix différent du Fit | Gain moyen interne |
|---|---:|---:|---:|
| Aucun | 0,887 | 20,2 % | +0,00448 |
| Un allié | 0,881 | 22,6 % | +0,00491 |
| Deux alliés | 0,876 | 24,2 % | +0,00480 |
| Cinq alliés | 0,858 | 29,8 % | +0,00646 |
| Deux équipes | 0,827 | 31,5 % | +0,00883 |

Changer de modèle change aussi la manière d’évaluer le gain. J’ai donc refait la comparaison sous une seule loi, celle des deux équipes scoutées. Les choix de la projection anonyme y perdent en moyenne 0,00426 point face à l’optimum, ceux des cinq pools alliés 0,00309. Ajouter le scouting adverse aux cinq pools alliés change le premier choix dans 19,4 % des cas. Ces résultats dépendent de la qualité supposée des listes. Le duo fait même légèrement mieux que les cinq alliés sur cette petite série.

### Deux autres décisions à examiner

- **Mid allié, deux équipes scoutées.** Lucian et Sylas ont été révélés face à Varus et Zyra. Xerath devance Katarina en Fit (+0,099 contre −0,002). La projection préfère Katarina (+0,163 contre +0,081). Le futur Mid adverse explique à lui seul environ +0,050 du renversement. Les quatre autres postes inconnus y contribuent aussi.
- **Bot ennemi, pools communs.** Après six picks, Ezreal devance Kai’Sa selon le Fit (−0,030 contre −0,044). Du point de vue ennemi, Kai’Sa ramène le désavantage projeté de −0,200 à −0,134. Le matchup attendu contre le Bot allié encore libre explique environ +0,063. Choisir Kai’Sa retire aussi ce champion des options de l’autre camp.

Les décompositions sont dans `results/examples.csv`. Sur l’ensemble des supports autorisés, plus larges que les listes visibles, on obtient 942 changements sur 2 777 décisions à 2, 4, 6 ou 8 picks. Le gain moyen est +0,01093 sur toutes ces décisions, +0,03222 quand la tête change. Cette série sert à explorer le potentiel du modèle. Elle surestime l’espace de choix habituel d’un joueur.

## Quel moteur retenir ?

| Méthode | Résultat utile pour la décision |
|---|---|
| A. Simulation conjointe existante | Excellente base pour la distribution et les risques. À 5 000 tirages, le meilleur candidat est retrouvé dans 83,1 % des essais avant filtrage, avec un regret moyen de 0,00859. |
| B. Neuf rôles communs, insertion des candidats | Très bon compromis pour un seul rôle. À 5 000 scénarios, 95 % de premiers choix corrects et 0,000074 de regret moyen. |
| C. Espérance exacte mutualisée | Tous les rôles en un calcul, sans fluctuation de simulation. Sur dix rôles anonymes, 117 ms en médiane et 167 ms au 95ᵉ percentile dans Chromium à chaud. |
| D. Combinaison recommandée | C sur les états usuels. B sur le rôle actif si le coût prédit ou les contrôles numériques rendent C inadapté. Garder A pour les analyses de distribution à la demande. |

Le regret est la perte d’espérance par rapport au meilleur choix exact. Les comparaisons de simulation utilisent 16 couples état-rôle, dix graines et cinq budgets. Le coût d’un scénario B dépend du nombre de candidats insérés. Les budgets ne représentent pas un temps égal.

La cible de 200 à 300 ms paraît crédible **une fois le corpus décodé**, sur cette machine. La première ouverture locale de Chromium avec initialisation du Worker a pris 933 ms avant la première projection. Le cache disque nécessite encore une médiane de 258 ms de relecture et préparation. Un préchargement discret dans le lobby et la conservation du Worker ont donc plus de valeur qu’une optimisation des dernières millisecondes du calcul. Les mesures ne couvrent ni le réseau réel d’un joueur, ni son téléphone.

## Périmètre que je proposerais pour 5B

1. Conserver le score instantané, les règles de sélection et les Best Fits actuels. Calculer localement le score attendu et les écarts entre options, avec une orientation explicite par camp. Donner la priorité aux premières décisions. À neuf picks, le Fit suffit au classement.
2. Utiliser le même snapshot que la Room. Garder les sélections réactives, ignorer les réponses périmées, laisser le score instantané disponible pendant le chargement ou en cas d’échec.
3. Commencer par les options que le joueur peut déjà comparer. Une suggestion hors pool peut être testée isolément, sans modifier la distribution de référence. Reporter les quantiles, la robustesse, les bans et les swaps projetés.
4. Avant une généralisation, tester sur des drafts consenties et sur un appareil plus lent. Vérifier surtout si les Top 1 modifiés correspondent à des choix que les joueurs accepteraient réellement de jouer.

### Arbitrages à décider ensemble

- **Profil sans liste.** Je privilégierais la population générale si aucune intention n’a été saisie. Pour un pool explicite épuisé ou des listes incompatibles, suspendre la projection avec une raison courte et conserver la liberté de pick.
- **Rôle incertain.** Prendre l’affectation actuelle comme hypothèse révisable. Si le rôle n’est pas affecté, suspendre la projection jusqu’à clarification.
- **Visibilité.** Décider si l’on compare les seules options proposées ou aussi tout le catalogue à la demande. Éviter de présenter un gain minuscule comme une injonction à changer de champion.
- **Confiance.** Distinguer la couverture des données, la précision du calcul et l’incertitude sur les intentions des joueurs. Une espérance exacte peut reposer sur un pool mal renseigné.

Les méthodes, résultats complets, limites numériques et conditions de reproduction figurent dans `Technique-5A.md` et le fichier `README.md` de l’archive. Aucune modification du dépôt applicatif, de Supabase ou de la production.
