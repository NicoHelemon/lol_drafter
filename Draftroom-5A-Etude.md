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


---

# Draftroom 5A | Méthodes et résultats reproductibles

## 1. Point de départ vérifié

Lecture de `docs/PROJECT_CONTEXT.md` et confrontation du code aux documents de `docs/analysis` et `docs/statistics`. Référence GitHub `main` au commit `7f5c45af3cb772b277e4c2e69993cbf3c8b3b61c`. La copie de travail de référence `93dfe0e60a7152ae98f764dafee4bad2d4c4e9cc` possède le même arbre Git `c1613700fa5c17c127dcbc8716a093cd884b088c`. Les scripts vivent hors dépôt. Le module de référence fourni dans l’archive est un assemblage esbuild de fonctions du projet.

| Référence dans src | Comportement déterminant |
|---|---|
| domain/scoring.ts, weights.ts, candidates.ts, teamScore.ts | Fit à dénominateur 9, poids unitaires, score collectif divisé par 5, avantage allié moins ennemi. Les scores partiels gardent les dénominateurs finaux. |
| domain/shrinkage.ts, interactions.ts | Réduction de chaque direction avant consolidation. Distinguer valeur nulle, direction absente et données non chargées. |
| analysis/model.ts, exact.ts, simulation.ts | 2A fixe les alliés. Énumération pondérée jusqu’à 50 000 combinaisons adverses brutes, sinon 100 000 tirages. |
| analysis/search.ts | 2B optimise parmi des compositions alliées. Scénarios adverses réutilisés, renormalisés après conflits pour chaque composition. Selon le coût, énumération ou présélection et nouvelle évaluation des finalistes. Une optimisation ne donne pas la loi des futures décisions. |
| analysis/pool.ts, symmetric.ts | 3B et 3B bis préparent dix rôles, testent l’existence d’une affectation et énumèrent jusqu’à 100 000 combinaisons brutes. Sinon 100 000 confrontations légales. Après 4 096 essais et moins de 512 succès, passage au tirage direct par programmation dynamique. |
| analysis/enemies.ts, bans.ts | Impact conditionnel centré, apparitions, queues fractionnées aux égalités, distinction impossible, fixe, non vu et rare. Seuil de classement de 200 observations en simulation. En symétrie structurelle, miroir à poids égal, sans doubler les effectifs. |
| domain/rolePools.ts, progression.ts, automaticCandidates.ts, bestFits.ts | Séparer liste effective, champion réellement placé et propositions générées localement. |
| Suggested swaps 4A | Au plus 119 permutations non triviales, calcul sur les seuls picks révélés avec les contrôles actuels d’éligibilité, de couverture et de dominance. Le seuil visuel de +0,020 des swaps ne définit aucun seuil pour 5A. |
| data/shared.ts, analysis/analysis.worker.ts, compact.ts, cache.ts | La Room charge des données ciblées. Draft analysis sait réutiliser un corpus validé en mémoire ou dans IndexedDB et télécharger un artefact compact. |

### Snapshot figé

- Identifiant `454a42778a5282dfb96ed6697c6db6f96d479a46b7cbac3c559128fbac9f1ce6`.
- Collecte `lolalytics-2026-12-18T11:10:08.557162+00:00`, import le 18 décembre 2026 à 11 h 38 min 58 s UTC. Source publique Lolalytics non officielle, Emerald+, monde, file Ranked Solo/Duo, fenêtre glissante de 14 jours, delta2 en points de pourcentage.
- Copie statistique réelle disponible localement, sans appel distant. Snapshot de référence historique. Aucune affirmation sur la fraîcheur de la production.
- 173 champions, 865 entrées champion-rôle. Après seuil de 5 000 parties, 351 entrées par camp réparties entre Top 89, Jungle 70, Mid 78, ADC 48 et Support 66. La population générale 3B utilise les parties sur le rôle, y compris quand la part du rôle est inférieure à 5 %. Le filtre à 5 % concerne notamment les Best Fits.
- Modèle normal-normal-v1, k = 2 448,2958147854474. Fichier gzip de 3 414 270 octets, 6 801 624 décompressés. Intégrité, contexte, ordre des identifiants et empreintes contrôlés par le décodeur du projet. Les valeurs de l’artefact sont déjà ajustées. Les paires brutes de contrôle sont un extrait distinct du même contexte.

## 2. Loi étudiée

Pour chaque rôle r, garder un poids positif par choix possible. Une affectation complète x doit être injective sur les dix rôles. Avec les bans déjà retirés, sa probabilité vaut

    P(x | S) = 1[x injective] × ∏ᵣ w(r,xᵣ) / Z
    Z = somme des produits sur les affectations légales.

Une multiplication de toute une ligne par une constante positive s’annule dans le rapport. Les poids du laboratoire sont normalisés par rôle avant conditionnement, donc Z est la probabilité d’accepter dix tirages indépendants sur ces listes préparées. Elle dépend du préfiltrage des picks fixes. La distribution finale reste la même. Tirer successivement dans des listes amputées sans corriger leurs masses biaiserait les chances des premiers choix.

La probabilité d’un cinq allié est proportionnelle au produit de ses poids multiplié par la masse des réponses compatibles. Même si tous les pools personnalisés sont uniformes, elle peut varier entre compositions alliées. C’est essentiel pour reproduire 3B et pour éviter de substituer le problème 2B.

| Situation | Convention expérimentale et recommandation |
|---|---|
| Pick révélé | Fixer le champion à son poste même hors pool. Bannissement simultané ou doublon invalide l’état. Après un mouvement, reconstruire les contraintes. |
| Liste renseignée | Dédupliquer, poids égaux, bans et unicité. Un singleton autorisé est déterministe dans la projection, sans le faire passer pour un pick déjà révélé. |
| Aucun renseignement | Population générale pondérée. Les Best Fits et Popular fallbacks restent de simples options d’affichage. |
| Profil importé sans champion à ce rôle | 3B bloque explicitement un profil allié importé vide. Pour une Room, proposition à valider de le traiter comme inconnu tant qu’aucune liste n’est renseignée. Les essais utilisent une liste réellement absente pour simuler l’inconnu et testent le refus de 3B séparément. |
| Pool épuisé ou conflit collectif | Aucune loi conditionnelle. Même des listes non vides peuvent exiger le même champion. Tester le couplage global. Suspendre les chiffres, garder le pick manuel. Ne pas élargir silencieusement les intentions. |
| Champion absent du support | Un événement de probabilité nulle n’a pas de moyenne conditionnelle définie ici. Simuler une décision imposée en remplaçant la ligne, puis vérifier de nouveau la légalité. Un champion banni ou occupé reste indisponible. |
| Rôle incertain | Fixer le rôle affiché jusqu’au prochain changement. Si aucune affectation n’est connue, différer la projection. Une loi sur les affectations possibles nécessiterait un modèle supplémentaire. |
| Open et Tournament | Lire la liste temporaire effective de la Room, joueur humain ou fiche importée selon rolePool. Respecter les tours applicables pour les actions proposées. |
| Ranked | Ignorer entièrement la préparation adverse conservée. Utiliser seulement les listes ennemies temporaires de la draft Ranked et les picks révélés. Retour, historique et reset doivent reconstruire la clé depuis l’état effectif. |
| Édition, undo, redo | Recalcul local sur état courant validé. Les pools personnels persistants, profils et historique ne sont jamais modifiés par une projection. |

L’ordre des tours décide de ce qu’un joueur peut faire. À état S identique il n’entre pas dans cette loi. On n’anticipe ni les futurs bans, ni les swaps, ni une réponse optimisée. Un pool temporaire peut traduire une simple liste de réflexion. Son interprétation comme support strict reste une hypothèse produit importante.

## 3. Quantité estimée

Pour une direction observée, appliquer δ × n/(n+k). Si k est nul au sens de la valeur spéciale `null` du modèle, une observation valide reste connue et ajustée à zéro. Une calibration absente ou un chargement incomplet impose d’attendre. Pour les directions ajustées a et b, une synergie vaut (a+b)/2 et un matchup orienté vaut (a−b)/2. Une direction absente apporte zéro au numérateur. S’il manque les deux, la valeur reste inconnue, de contribution numérique nulle. Les indicateurs de couverture conservent 0, 1 ou 2 directions connues.

Une synergie est comptée par les deux joueurs du même camp. Un matchup est compté avec des signes opposés dans les deux scores. D’où, pour toute sous-draft à rôles distincts, en orientation alliée,

    D = (2/45) × (Σ synergies alliées + Σ matchups allié vers ennemi − Σ synergies ennemies).

Il y a au maximum 10 + 25 + 10 paires. Appelons Kₐᵦ chaque terme déjà signé et multiplié par 2/45. Les tests rapprochent cette écriture du vrai teamAdvantage à chaque préfixe de la Room de contrôle.

Pour insérer c au rôle vide r, s désigne les neuf autres rôles et ε vaut +1 côté allié, −1 côté ennemi. Le Fit est orienté pour le camp de c.

    D(c,s) = D₉(s) + ε × (2/5) × Fit(c,s).

L’identité suppose des dénominateurs fixes, des contributions bilinéaires indépendantes des autres choix et des affectations stables. Pour remplacer un champion, enlever d’abord l’ancien. D₉ n’est pas en général constant en moyenne entre deux candidats, car la distribution des neuf autres change avec l’exclusion de c. Quand il reste un seul rôle variable, D₉ est constant et les deux classements coïncident. À dix picks le score projeté vaut exactement le score final.

## 4. Trois méthodes testées

### A. Moteur 3B

Utiliser la moyenne des D et, pour chaque couple rôle-champion, la moyenne des D où il apparaît. Le score Impact de 3B soustrait la moyenne globale à cette dernière. Cette translation ne change pas le classement à rôle donné. Côté ennemi on minimise D. La distribution empirique permet aussi variance, quantiles, présence en queue et diagnostics de bans. Coût par confrontation acceptée dominé par le tirage légal et les 45 interactions, puis les tris et agrégations si l’on demande les diagnostics complets.

Pour comparer les budgets, le laboratoire force le vrai chemin Monte-Carlo 3B et lit les préfixes du même flux de 100 000 tirages. Le premier passage en tirage direct peut donc se produire au milieu du flux. La symétrie est testée sur les supports et poids proportionnels poste par poste. Le miroir de D vaut −D, chaque côté compte pour moitié. L’espérance symétrique de A est fixée à zéro. La symétrie ne se déduit jamais d’une moyenne petite.

### B. Neuf rôles communs

Tirer s sous la loi produit des neuf autres rôles conditionnée à leur unicité, sans consulter la liste cible. Pour chaque c, I_c(s) vaut 1 si c est absent de s. Les estimateurs utilisent

    μ_c = Σₛ I_c(s) D(c,s) / Σₛ I_c(s)
    μ   = Σₛ Σ_c w_c I_c(s) D(c,s) / Σₛ Σ_c w_c I_c(s).

Le premier rapport réutilise uniquement les scénarios compatibles avec le candidat. Le second redonne davantage de poids aux scénarios offrant plus de masse cible légale. Normaliser à l’intérieur de chaque scénario puis moyenner serait incorrect. Sur l’énumération pondérée de contrôle à huit picks, la bonne formule donne 0,08203836 et la moyenne mal normalisée 0,08203298. Le biais peut grandir avec les collisions. Le rapport global est cohérent, avec un biais possible à budget fini. Une absence de survivants exige un test de faisabilité avant toute conclusion.

Coût pour m options et N situations d’un rôle, hors tirages, O(N × (36 + 9m)). D₉ est partagé. La variance de la différence bénéficie de la covariance entre les deux scores, surtout quand les scénarios compatibles se recouvrent. On ne doit pas restreindre les deux moyennes à leur seule intersection. Le laboratoire utilise le rejet puis, si nécessaire, une table positive des masses de préfixes sur 512 masques et un tirage arrière. Répéter B pour dix rôles est nettement plus coûteux que cibler le rôle actif.

### C. Espérance exacte et toutes les conditionnelles

L’implémentation expérimentale se trouve dans `scripts/core.mjs`. Elle évite une énumération et un recalcul complet par candidat. R vaut 10, F est l’ensemble des rôles, E le nombre d’arêtes rôle-champion, C le nombre de champions actifs.

**Masses.** Associer à chaque champion c le facteur 1 + L_c, où L_c = Σᵣ w_rc x_r. Les variables commutent et x_r² = 0. Un masque représente l’ensemble des rôles déjà remplis. Le facteur linéaire autorise un champion au plus une fois. Les carrés nuls éliminent le remplissage double d’un rôle.

    Z[S] = coefficient de S dans ∏_c (1 + L_c)
    Z[∅] = 1 au départ
    Pour chaque champion, parcourir les masques en sens décroissant
    Z[S] += Σ_{r∈S} w_rc Z[S privé de r]

Le coefficient Z[F] normalise la loi. La table G_c enlève le facteur c et H_c représente son inverse. On les calcule en sens croissant avec

    G_c[S] = Z[S] − Σ_{r∈S} w_rc G_c[S privé de r]
    H_c[S] = 1[S vide] − Σ_{r∈S} w_rc H_c[S privé de r].

L’arête a = (r,c) a pour probabilité w_a G_c[F privé de r] / Z[F]. Deux arêtes a et b de rôles et champions distincts ont pour probabilité w_a w_b M_ab / Z[F]. Avec b = (t,d) et S = F privé de r et t,

    M_ab = Σ_{U inclus dans S ∩ support(c)} H_c[U] G_d[S privé de U].

On choisit pour c le champion de plus petit degré. Les paires incompatibles ont une masse nulle. On cumule T = Σ_{a<b} w_a w_b M_ab K_ab et les masses de couverture sans stocker une table de probabilités pour chaque paire. L’espérance vaut T/Z[F].

**Toutes les conditionnelles.** T et Z[F] sont multilinéaires dans les poids d’origine. Leur dérivée par rapport à w_a retire exactement ce facteur et ne garde que les affectations contenant a.

    μ_a = (∂T/∂w_a) / (∂Z[F]/∂w_a)
        = (∂T/∂w_a) / G_c[F privé de r].

Dans cette dérivation les échelles de normalisation par rôle restent fixes. Dériver une moyenne déjà normalisée ou renormaliser les autres poids en cours de dérivation donnerait une autre expression. L’accumulation inverse des dérivées remonte les produits de paires, puis les deux récurrences triangulaires. Pour terminer, ∂Z[S]/∂w_a vaut G_c[S privé de r] lorsque r appartient à S. Pas de matrice de dérivées secondes ni de table de triplets. Une masse nulle exclut la division.

**Coûts.** Préparer les interactions demande O(E²) dans ce prototype. Le calcul de Z et de toutes les marginales individuelles demande O((C+E) 2^R). Ajouter les paires demande une somme de 2^h sur les couples compatibles, h étant le nombre des autres rôles où peut jouer le champion de plus petit degré. Au pire h = R−2. Le passage inverse a le même ordre, avec deux tableaux de plus par champion. Mémoire O(C 2^R + E²). La mise en œuvre conserve tous les rôles, même fixés. Contracter les rôles déterminés réduirait encore le nombre de masques.

L’ouverture générale représente environ 2,37 × 10^18 combinaisons brutes. Le noyau visite 1 979 104 termes de convolution. Les grands pools de 30 par rôle, réalistes au sens des positions, en demandent 81 030 sur l’ouverture la plus coûteuse de la grille. Le degré de flexibilité est plus informatif que le nombre brut de compositions.

**Comparer un choix hors liste.** On peut étendre uniquement la ligne étudiée, garder la moyenne globale calculée sur les listes d’origine et lire séparément les conditionnelles de la ligne étendue. La loi des neuf autres rôles une fois le candidat fixé n’en dépend pas. Sur scout-8-4 Mid, 76 choix légaux dont 68 ajouts concordent avec 76 calculs forcés à moins de 10⁻⁹. L’espérance globale changerait de +0,09411 à +0,07864 si on injectait ces options dans le modèle. Étendre plusieurs lignes simultanément contaminerait aussi les conditionnelles des autres postes.

## 5. Protocole et valeur décisionnelle

### Grille principale

Douze graines produisent douze trajectoires de référence. Pour chaque poste, on classe les champions admissibles par tirage pondéré sans remise (clés exponentielles). Un ordre des dix rôles est mélangé. À chaque rôle, on retient le premier champion encore disponible de sa liste. Ces trajectoires servent à générer des états possibles, elles ne prétendent pas être des tirages de la loi étudiée. La loi de projection est recalculée à chaque état sans utiliser les picks futurs comme contraintes.

On décline chaque trajectoire à 0, 2, 4, 6, 8 et 9 picks sous douze hypothèses. Les listes synthétiques incluent habituellement le choix prévu pour garantir la faisabilité. Cela donne un scouting optimiste. La famille hors pool teste l’hypothèse inverse.

| Code | Données avant exclusions |
|---|---|
| anon | Dix rôles généraux |
| solo, duo | Un ou deux alliés tournants, huit candidats |
| allies, scout | Huit sur les cinq rôles alliés, puis sur les deux équipes |
| small, large | Quatre ou trente par rôle |
| hetero | Tailles 3, 15, générale, 6, 2, générale, 12, 4, 9, 3 en rotation |
| overlap | Mêmes six champions dans un rôle des deux camps, dont les deux picks prévus |
| flex | Pick prévu et jusqu’à sept autres admissibles à plusieurs postes |
| outside | Huit par rôle sans le futur pick du poste. Le pick révélé écrase cette restriction |
| bans | Dix exclusions de champions tirés selon leur popularité, alliés sur listes réduites contenant aussi les bannis pertinents, ennemis généraux |

864 états, 128 686 lignes de candidats positifs. Les rôles à moins de quatre options sont exclus des tableaux de valeur pour conserver un top 3 discriminant. Les estimations MC ont leur propre protocole. Pas de pondération par nombre de candidats ou par nombre de joueurs supposés. Chaque couple état-rôle admissible compte une fois. Les rôles adverses utilisent −D et leur propre Fit. Les données ne représentent pas des milliers de parties indépendantes. Selon la trajectoire, le taux de changement sur supports entiers varie de 22,3 à 41,4 % et le gain moyen de 0,0052 à 0,0156 entre deux et huit picks.

Trois comparaisons permettent de dissocier la taille de liste de l’effet des connaissances.

- `full` utilise tout le support légal du rôle. Le Fit est reconstruit à partir des mêmes interactions, avant tout arrondi d’affichage. C’est un contre-factuel quand le catalogue général est plus grand que les options proposées.
- `same` limite les cinq variantes anon, solo, duo, allies et scout aux mêmes huit candidats initiaux, moins les picks occupés. Les autres rôles gardent leur distribution respective. Pour vérifier la sensibilité à la qualité des pools, `sensitivity.csv` évalue ensuite les champions retenus sous une seule loi scoutée.
- `visible` reconstruit cinq options des seuls états anonymes, Best Fits activés, statistiques chargées. Éligibilité à 5 % de part de rôle et 5 000 parties, toutes les interactions révélées connues au moins dans un sens, sélection de trois candidats au maximum si les Fit ne sont pas tous égaux, complément populaire. La reconstruction utilise le catalogue admissible et le corpus complet. C’est une approximation des propositions de la Room, sans capture du DOM, filtre de largeur ou simulation des permissions. Cette liste est sélectionnée en partie par le Fit. Cela favorise son top 3.

Spearman utilise les rangs moyens. Une inversion est une paire strictement discordante parmi les paires comparables. Les scores sont arrondis à 12 décimales pour isoler les erreurs machine, les égalités résiduelles de top 3 sont départagées par identifiant. Hors ouverture, aucune égalité au meilleur Fit dans les panels. Le gain compare l’espérance du choix projeté à celle du meilleur Fit. Il est positif ou nul par construction. En cas de plusieurs premiers Fit, la référence serait leur moyenne uniforme. Une ligne entièrement à égalité est exclue des mesures de classement. La colonne flat indique le gain contre un choix uniforme parmi les candidats testés.

| Picks | n sur support entier | ρ | Inversions | Premier changé | Top 3 commun | Gain moyen | Gain ≥ 0,010 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 1 404 | — | — | — | — | — | — |
| 2 | 1 118 | 0,729 | 20,1 % | 47,5 % | 2,06 | 0,01788 | 38,8 % |
| 4 | 833 | 0,851 | 13,3 % | 35,7 % | 2,38 | 0,01007 | 25,7 % |
| 6 | 548 | 0,938 | 7,0 % | 14,6 % | 2,69 | 0,00308 | 9,5 % |
| 8 | 278 | 0,971 | 3,6 % | 12,2 % | 2,81 | 0,00102 | 3,2 % |
| 9 | 140 | 1 | 0 % | 0 % | 3 | 0 | 0 % |

Le gain moyen contre un choix uniforme à l’ouverture vaut 0,06116 sur le support entier et 0,0488 dans le panel commun. Entre deux et huit picks, alliés seuls sur support entier, 30,9 % de changements et +0,00989. Côté ennemi, 37,1 % et +0,01204 dans leur orientation. L’asymétrie des familles et la largeur des pools empêchent d’y voir un effet causal du camp.

### Séquences de draft

Trois séries supplémentaires, chacune de l’état initial au dixième pick, avec dix bans. Les alliés sont bleus. Ranked utilise dix slots de bans puis A BB AA BB AA B. Tournament utilise six bans, A BB AA B, quatre bans, B AA B. Open intercale librement les bans. Les listes explicites incluent ici des champions qui seront bannis. Seuls les bans déjà effectués sont retirés. Ces simulations rejouent les contraintes statistiques et l’ordre des actions, sans lancer de Room partagée.

| Mode | Hypothèse | Projection initiale | Plus grand mouvement absolu sur un ban | D final et projection finale |
|---|---|---:|---:|---:|
| Ranked | Duo, ennemis généraux | −0,03432 | 0,01153 | +0,08161 |
| Tournament | Deux équipes scoutées | −0,01430 | 0,16662 | −0,46170 |
| Open | Hétérogène | +0,01640 | 0,01449 | −0,16638 |

Un seul ban peut donc déplacer fortement une projection quand les listes sont serrées. Les 63 états figurent dans states.csv avec le détail des entrées dans inputs.json. Un parcours par mode est une vérification de comportement, pas une estimation par mode.

## 6. Précision, stabilité et regret

Seize états-rôles prédéfinis dans mc_inputs.json, dont un test de compétition extrême sur dix champions. Dix graines par état, cinq préfixes imbriqués, 160 comparaisons par méthode et budget. Référence C avec contrôles indépendants en section 7. Les moyennes sont d’abord calculées par état-rôle et graine, puis agrégées à poids égal. Les estimations A brutes demandent au moins une apparition effective. Les candidats sans estimation ne peuvent gagner. Le top 3 est calculé sur les quinze états ayant au moins trois choix. Le regret est la perte sur le score exact du premier retenu. Les essais sans recommandation sont signalés séparément et exclus de la moyenne de regret.

| Méthode | N | Erreur absolue globale | Erreur conditionnelle | Premier exact | Top 3 commun | ρ | Inversions | Regret moyen |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 2 000 | 0,00291 | 0,01269 | 75,6 % | 2,49 | 0,910 | 8,12 % | 0,011861 |
| A | 5 000 | 0,00168 | 0,00788 | 83,1 % | 2,59 | 0,942 | 5,90 % | 0,008591 |
| A | 10 000 | 0,00127 | 0,00579 | 87,5 % | 2,71 | 0,958 | 4,51 % | 0,004768 |
| A | 25 000 | 0,00076 | 0,00366 | 90,6 % | 2,83 | 0,973 | 3,17 % | 0,000686 |
| A | 100 000 | 0,00037 | 0,00179 | 93,1 % | 2,93 | 0,988 | 1,78 % | 0,000165 |
| B | 2 000 | 0,00262 | 0,00298 | 94,4 % | 2,95 | 0,992 | 1,05 % | 0,000076 |
| B | 5 000 | 0,00161 | 0,00188 | 95,0 % | 2,97 | 0,996 | 0,61 % | 0,000074 |
| B | 10 000 | 0,00110 | 0,00130 | 96,9 % | 2,97 | 0,993 | 0,77 % | 0,000030 |
| B | 25 000 | 0,00080 | 0,00091 | 97,5 % | 2,98 | 0,995 | 0,56 % | 0,000009 |
| B | 100 000 | 0,00042 | 0,00048 | 98,1 % | 3,00 | 0,999 | 0,13 % | 0,000007 |

À 5 000 scénarios, B se trompe huit fois, dont cinq sur la même ouverture Jungle avec une marge de 0,000347. Le pire regret est 0,00251. L’identité du premier est ici plus instable que la valeur de la décision. Sur un rôle avec seulement deux options, une inversion unique fait passer ρ de +1 à −1, d’où de petites non-monotonies.

**Rareté.** Pour les candidats de probabilité marginale inférieure à 0,5 %, sur les cas où ils existent et sont observés, erreur moyenne de 0,03436 pour A et 0,00142 pour B à 5 000. À 100 000, respectivement 0,00748 et 0,00043. B dépend de la compatibilité des neuf rôles, pas de la fréquence initiale du candidat. Il peut néanmoins manquer de survivants pour un champion très demandé ailleurs. L’insertion ne crée pas d’information supplémentaire sur ses données de matchups.

**Seuil actuel.** A200 applique le seuil de 200 à chaque préfixe comme test de sensibilité. À 2 000, 31,25 % des essais n’ont aucun candidat classé. À 5 000, 69,6 % des options sont couvertes en moyenne, 91,25 % des essais produisent un nom, 70,6 % retrouvent le meilleur, avec un regret moyen de 0,02341 quand un choix existe. Exemple dans le cas 13, graine de répétition 0, Sylas est optimal avec +0,13873 mais ses 162 apparitions l’écartent. Jarvan IV reste éligible avec 217 apparitions et une vraie moyenne de −0,07039. À 100 000, la couverture moyenne remonte à 97,6 %. Ceci ne remet pas en cause la règle de 3B à son budget normal. La transposer à un petit budget interactif exclurait parfois les meilleures réponses. L’exact n’a pas d’incertitude d’échantillonnage et n’a pas besoin de ce seuil.

**Scénarios communs.** Pour les deux meilleurs vrais choix, à 5 000, l’erreur absolue moyenne sur leur différence est 0,00139 avec scénarios partagés contre 0,00284 en décalant circulairement d’une graine le second choix. Les marges ne sont pas reconstruites en supposant deux estimateurs indépendants.

**Entre états.** Douze cas, dix répétitions. Ajout d’un ban hors liste cible, choisi près de 7 % de probabilité sur un autre rôle quand possible. B conserve le flux des propositions à neuf rôles et rejette toute proposition contenant le nouveau banni, puis complète jusqu’à 5 000. L’erreur sur le déplacement conditionnel tombe de 0,00305 à 0,00131. Le vrai premier change dans 16,7 % des essais, le premier simulé dans 15,0 % avec couplage et 16,7 % sans. Le regret après édition atteint respectivement 0,000062 et zéro. Le gain porte ici sur la stabilité numérique. Aucun avantage décisionnel systématique n’est démontré.

Pour un retrait de contrainte, un changement de poids ou l’ajout d’une option, réutiliser seulement les survivants exclurait des états devenus possibles. Réutiliser les uniformes avec la nouvelle transformation ou repartir de la loi complète. Une graine identique ne garantit pas seule un bon couplage si l’ordre de consommation change.

## 7. Contrôles et domaine de validité

65 contrôles de base et trois contrôles complémentaires réussis. Tolérance absolue de 10⁻⁹ sur les comparaisons numériques, erreur maximale des contrôles de base 7,23 × 10⁻¹⁴. Voir checks.csv et additional.csv. Les tests de rupture délibérés sont à part.

- Room avec paires brutes, 11 préfixes et 10 Fit. Écart maximal inférieur à 10⁻¹⁵. Score complet +0,03911124. Interaction absente, neutralité observée et un seul sens vérifiés séparément.
- Énumération 3B de 46 656 confrontations légales sur 59 049 combinaisons, puis 920 confrontations pondérées avec exclusions. Moyennes, probabilités, conditionnelles et tous les choix forcés concordent. Aucun doublon ou ban. Le second cas concorde aussi avec ExactAnalysis 2A.
- Échange des camps sur sept configurations, espérance et conditionnelles opposées. Zéro à la précision machine pour populations identiques et pools symétriques. À neuf picks, résidu maximal de la décomposition inférieur à 3 × 10⁻¹⁶.
- Sur les 927 états, erreur maximale de 2,36 × 10⁻¹⁵ pour la somme des probabilités par rôle et la recomposition de la moyenne par la loi totale. La plus petite probabilité publiée est supérieure à 0,0004. Le filtre expérimental de 10⁻¹⁰ protège les exports contre les traces numériques de zéros structurels. En 5B, prouver les cas limites par couplage forcé.
- Espace de 10! affectations uniformes, arête impossible, listes épuisées, profil vide, absence de couplage. Relecture déterministe de A et B à graine fixe. Vérification exhaustive des deux rapports de B.
- Cas MC de compétition extrême, dix mêmes champions sur tous les postes sauf une ligne limitée à deux. Le tirage direct termine la quasi-totalité des 100 000 observations de A. Le mécanisme de secours de B intervient également.

### Référence indépendante pour les grands espaces

Dans check.mjs, pour chaque arête a, réserver son rôle et son champion. Refaire une programmation dynamique sur les neuf autres postes avec des additions de masses positives. À chaque transition b de poids w, ajouter w Z_précédent à la masse et w (T_précédent + K_ab Z_précédent) au score incident. Multiplier par le poids de a et sommer. Chaque paire ayant deux extrémités, diviser le total par 2Z. La somme extérieure du score est compensée. Aucun quotient de polynômes, aucune différentiation ni simulation. Coût O(E² 2^(R−1)) adapté à la vérification hors ligne.

Sept moyennes globales et quatorze recalculs forcés sur des choix de faible et forte fréquence. Écart global maximal 1,86 × 10⁻¹⁵, conditionnel 1,36 × 10⁻¹⁶ au plus. Référence déterministe plus prudente à l’égard des soustractions, en double précision elle aussi. Elle partage la matrice statistique et la préparation des listes. Elle ne certifie ni l’exactitude de la source ni chaque conditionnelle des grands espaces. Les tests Room bruts et les petits espaces apportent un contrôle complémentaire.

### Ce qui peut casser

La division triangulaire de C soustrait des masses voisines. Sur dix rôles ayant les dix mêmes champions, donner partout un poids 100 au même champion et 1 aux autres laisse les 10! affectations équiprobables puisque chacune emploie ce champion une seule fois. Or Z tombe à 1,53 × 10⁻¹² et l’erreur de probabilité dépasse 53. Dix conditionnelles deviennent non finies. À un rapport de 20, l’erreur de probabilité atteint déjà 0,000021. **La formule exacte ne garantit pas la stabilité en double précision.** Ce cas concerne de futurs poids personnalisés, hors loi usuelle de la grille dont Z minimum est 0,357. Les résultats dégradés sont conservés dans adversarial.csv.

Prévoir un contrôle avant affichage. Tester Z, les bornes des probabilités, la finitude, les identités par rôle, la totalisation des 45 paires et la faisabilité des arêtes douteuses. Déclencher une méthode positive quand la masse est très faible ou le conditionnement suspect, même si la moyenne globale semble parfaite. Une garde initiale prudente autour de Z inférieur à 10⁻⁴ mérite des tests supplémentaires. Ce n’est pas une borne d’erreur universelle. Pour une option isolée très rare, préférer le calcul forcé ou le tirage direct conditionnel.

## 8. Latence, transfert et mémoire

Node 24.22.1 et Chromium 156.0.8078.79 sans interface, Intel Xeon Platinum 8573C, quota de quatre cœurs et 16 Gio. Serveur HTTP local de fichiers statistiques, Worker module dans Chromium et worker_threads dans Node. Aucun appel à la production. Environnement cloud partagé, autres expériences en cours pendant une partie des mesures. Deux passages de chauffe puis 24 répétitions par cellule, dix pour A. Percentiles empiriques par interpolation. Les queues sont indicatives sur ces effectifs.

### C à chaud, millisecondes

Temps total entre l’envoi de l’état et le retour de la réponse. Préparation et calcul sont les médianes internes de Chromium. Les médianes de phases ne s’additionnent pas exactement. Chaque mesure reconstruit les paires et les listes, en conservant le corpus décodé.

| État | Préparation | Calcul | Chromium p50 / p95 | Node p50 / p95 |
|---|---:|---:|---:|---:|
| Anonyme, 0 pick | 36,2 | 81,9 | 117,5 / 167,1 | 109,4 / 190,3 |
| Solo, 2 picks | 22,5 | 48,5 | 70,9 / 149,0 | 81,4 / 123,3 |
| 30 par poste, 0 pick | 23,5 | 27,5 | 61,1 / 92,5 | 51,3 / 86,9 |
| Scout, 4 picks | 0,8 | 5,3 | 8,3 / 21,3 | 8,7 / 15,8 |
| Anonyme, 6 picks | 6,5 | 22,2 | 33,3 / 64,6 | 40,3 / 54,9 |
| Anonyme, 9 picks | 0,5 | 7,2 | 8,7 / 17,9 | 11,2 / 16,8 |

À l’ouverture anonyme, calcul global seul en 57,6 / 114,0 ms dans Chromium et 70,7 / 101,4 ms dans Node. L’inverse ajoute un coût réel mais reste très inférieur à des centaines de recalculs forcés. Le surcoût de messagerie de C à l’ouverture, temps aller-retour moins phases internes, vaut 1,35 ms en médiane et 3,63 ms au p95 dans Chromium. Il englobe planification, copie structurée et réveil du thread principal. Deux tableaux de 702 doubles représentent environ 11 ko de réponse utile. Les matrices restent dans le Worker.

| Méthode | Chromium anonyme 0, p50 / p95 | Node anonyme 0 | Chromium scout 4 |
|---|---:|---:|---:|
| A 100 000 et diagnostics | 485 / 554 | 410 / 481 | 232 / 366 |
| B 5 000 sur un rôle | 51 / 90 | 52 / 80 | 5 / 7 |
| B 2 000 sur tous les rôles variables | 120 / 189 | 114 / 155 | 12 / 20 |
| B 5 000 sur tous les rôles variables | 269 / 334 | 234 / 313 | 29 / 51 |
| C toutes les moyennes | 117 / 167 | 109 / 190 | 8 / 21 |

A est forcé en simulation pour isoler ce chemin. Le moteur réel énumère les petits espaces. A calcule aussi une distribution, les diagnostics et les bans, dont seul un résumé revient du Worker. Il inclut la préparation commune du banc, dont une copie de matrice superflue pour A. Une version allégée serait plus rapide. Les budgets courts de A sont mesurés en précision par préfixe, sans extrapoler leur latence. Les mesures de B portent sur les configurations usuelles sans bascule en tirage direct. La logique de secours et la réduction explicite du générateur à 32 bits pour les très longues séries ont été consolidées après les chronométrages.

**Mémoire.** Une fois décodés, deux triangles de Float64 et deux masques de 373 680 entrées occupent 6 726 240 octets. Les tableaux supplémentaires du prototype C à l’ouverture occupent environ 12,12 Mo, dont 5,70 Mo pour le noyau. La représentation carrée et les blocs de paires 3B coexistent ici. Le total numérique à chaud avoisine 18,85 Mo. En phase de chargement s’ajoutent notamment 3,41 Mo compressés et 6,80 Mo de tampon décompressé, avec possibles copies. Il s’agit de tailles de tableaux, sans objets JS, navigateur ni mesure du pic RSS. Les scores et compositions d’une simulation 3B de 100 000 tirages représentent au moins 2,8 Mo supplémentaires avant agrégations.

**Limite de densité.** Stress séparé sous Node, un passage par taille avec les mêmes n champions éligibles aux dix postes. Pour n = 30 le noyau prend 103 ms, pour 60 environ 363 ms, pour 100 environ 1 018 ms, pour 173 environ 2 846 ms sur 343 millions de termes et 44,8 Mo de tableaux. Les listes réelles de 30 par rôle présentent bien moins de flexibilité. Estimer le nombre de termes avant calcul et éviter de démarrer une longue tâche synchrone sur un état manifestement dense.

### Démarrage et enchaînement des actions

- Dix chargements HTTP locaux avec manifeste et contexte, sans cache HTTP. Chromium, médiane 375 ms et p95 750 ms, dont décompression, validation et création du corpus en 251 ms médians, écriture IndexedDB en 46 ms. Premier tour 933 ms, démarrage du Worker inclus. Node, médiane 413 ms et p95 862 ms. Ces durées excluent le calcul des scores.
- Dix relectures IndexedDB Chromium sur le même Worker avec nouvelle construction du corpus. Médiane totale 258 ms, p95 447 ms, lecture binaire 18 ms et décodage 231 ms médians. Le banc utilise la classe de cache du projet sur une origine locale, une clé de signature de test et le vrai décodeur. Le contexte et le manifeste sont relus en local. Ce n’est pas une mesure du cache de production.
- À titre de planification seulement, 3,41 Mo à 10 Mbit/s coûtent environ 2,73 s de transfert brut, à 50 Mbit/s environ 0,55 s, avant délais réseau. Le chargement ciblé actuel des Rooms ne garantit pas les paires entre deux futurs champions. Le remplacer par un téléchargement bloquant dégraderait l’entrée en draft.
- Huit rafales de dix états à 25 ms d’intervalle. Une tâche en vol et une seule attente écrasable. En Chromium 3,25 calculs en moyenne pour dix entrées, soit 2,25 réponses devenues inutiles. Dernière entrée à sa réponse en 162 ms médians et 271 ms au p95. Node 164 / 216 ms. L’essai laisse finir le travail en cours. Il ne mesure pas une interruption préemptive.
- Chromium sur page de mesure vide, 2 289 intervalles requestAnimationFrame, médiane 16,7 ms, p95 16,8 ms, maximum 100 ms. Aucune longue tâche principale observée par PerformanceObserver. La charge de rendu React, le glisser-déposer, le transport temps réel, le mobile et la contention avec le vrai lobby restent à tester.

## 9. Proposition de conception pour 5B

1. Prendre un instantané local minimal des rôles, picks, bans et listes effectives, des conventions et de l’identifiant statistique. Clé canonique et numéro de génération. Aucune écriture transactionnelle, aucune donnée personnelle à ajouter aux caches publics. Le calcul ne conditionne jamais l’acceptation d’un geste.
2. Au lobby, après la préparation prioritaire de la Room, préchauffer à basse priorité si le réseau le permet. Réutiliser le cache de Draft analysis, sa signature et les deux snapshots conservés. Mémoire du Worker en premier, artefact validé IndexedDB, puis manifeste et binaire publics du même snapshot. Sur échec, le chemin existant sait relire des lignes et des lots de 20. Éviter un téléchargement massif de secours en pleine draft. Conserver le Fit et informer de l’indisponibilité. Ne jamais mélanger deux versions.
3. Réutiliser la préparation 3B et les tables immuables. À dix picks, retourner le score Room. À neuf, calcul affine direct. Pour le reste, préférer C tant que le coût prédit et les contrôles numériques conviennent. Si le support est minuscule, l’énumération 3B sert de solution simple et d’oracle. Détecter la symétrie par la structure et, si nécessaire, symétriser les sorties numériques. La symétrie seule ne justifie pas d’annuler les valeurs conditionnelles.
4. Si C dépasse le budget, proposer B ciblé sur le rôle actif, 2 000 puis 5 000 situations si nécessaire. Garder la même graine et les sommes cumulées pour raffiner. Contrôler les survivants de chaque choix, la marge et l’incertitude des différences appariées. Quand une option a trop peu de survivants, la forcer ou différer sa valeur. Sans rôle actif, éviter dix calculs B. La moyenne globale peut être estimée par un seul B sur un rôle à support complet. Le mode de secours reste à calibrer sur des appareils plus lents.
5. Ne publier que la génération correspondant encore à la Room. Regrouper les états transitoires. Découper les grosses boucles par blocs avec restitution réelle de la main au Worker pour lire les messages d’annulation. AbortController sert au chargement. Un drapeau seul ne coupe pas une boucle JavaScript synchrone. Conserver le dernier résultat uniquement si sa clé reste valable.
6. Commencer sans mises à jour incrémentales compliquées. Pour un pick déjà évalué dans le support, sa conditionnelle précédente est immédiatement la nouvelle moyenne si rien d’autre ne change. Vérifier les listes effectives après l’action. Les nouvelles conditionnelles demandent généralement un autre calcul. Mettre en cache quelques états pour undo/redo si les mesures le justifient.

### Évolutions possibles

Pour un champion c, les événements d’apparition par rôle sont disjoints. Pour l’ensemble de rôles J concerné, poser p = Σ p_rc et t = Σ p_rc μ_rc. Après exclusion, la moyenne vaut (μ−t)/(1−p), le gain allié (pμ−t)/(1−p). Avec les dix rôles on obtient l’effet global, avec les cinq adverses l’effet ennemi. Exclure p = 1, recalculer directement près de 1 et appliquer les règles d’éligibilité de la phase. La 3C exige notamment deux gains positifs, utilise le minimum pour classer et, en Monte-Carlo, au moins 100 apparitions ennemies, 100 survivants et deux gains supérieurs à 2,5 erreurs standards respectives. Aucune suggestion en symétrie. Le calcul des deux moyennes seul ne reproduit pas toute cette politique.

Les menaces de réponse et blind picks robustes nécessitent au minimum une distribution, des quantiles ou des conditionnelles supplémentaires. A ou B seraient alors naturels. Les swaps projetés pourraient fixer les affectations révisées et réutiliser la loi des rôles libres si les mêmes champions restent occupés et les listes inchangées. Les interactions révélées et leurs contributions aux rôles futurs seraient à recalculer. Les permissions et les règles de 4A restent indépendantes. Pour les poids personnels futurs, tester d’abord le conditionnement et la calibration sur données consenties.

**Décision recommandée.** Limiter la 5B à une projection explicable des choix plausibles et à l’avantage moyen, puis mesurer sur de vraies sessions la pertinence des changements proposés. Une validation des résultats de parties demanderait un protocole séparé tenant compte notamment du niveau, de la maîtrise, du patch et du biais de sélection.
