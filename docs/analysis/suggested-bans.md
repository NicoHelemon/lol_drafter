# 3C — Suggested bans

## Modèle et implémentation

Le [Worker](../../src/analysis/enemies.ts) reprend les mêmes confrontations,
poids, indices D et conventions de couverture que [3A](enemy-threats.md)
et [3B](pool-analysis.md). Le [calcul commun](../../src/analysis/bans.ts)
additionne les cinq lignes de chaque champion par camp. L’unicité des dix
champions rend ces événements disjoints. Les filtres, rangs et seuils des
impacts champion-rôle n’interviennent jamais. Avec des alliés fixes, les cinq
choix sont déjà exclus des adversaires.

Pour chaque ensemble retiré R, conserver son effectif, sa masse m, sa somme
pondérée s des D et celle des carrés centrés. Soient M la masse totale et μ
la moyenne initiale. Conditionner sur le complément de R conserve les rapports
de poids des confrontations restantes. Le gain vaut (m μ − s) / (M − m).
Si la masse conservée tombe sous 1 % en exact, sommer directement les atomes
restants des buffers du Worker pour éviter une soustraction imprécise.

- G_enemy retire les occurrences adverses seules.
- G_global retire les occurrences des deux côtés. La moyenne après ban vaut
  μ + G_global. Le prochain tirage Monte-Carlo peut différer de cette estimation.
- Ban score = min(G_global, G_enemy). Une bonne option alliée peut réduire
  l’intérêt d’un ban. Écarter une mauvaise option alliée ne donne aucun bonus
  au-delà du bénéfice adverse. Ces valeurs sont en unités de l’indice de draft.

Tout candidat doit être observé en face et laisser une confrontation observée
sans lui. Cela exclut les bans, les picks imposés et les exclusions impossibles,
même lorsqu’un champion est obligatoire sans avoir de rôle ou de camp fixe.
L’absence de témoin en simulation ne démontre aucune impossibilité. Les poids
exacts ne subissent aucun seuil d’effectif. La tolérance de positivité est 1e−12.

Si les listes ordonnées par rôle sont identiques et leurs poids proportionnels,
échanger les camps conserve la distribution et inverse D, même après exclusion
bilatérale. Le gain global théorique est nul. On court-circuite le classement
et les autres diagnostics utilisent les [agrégats miroirs](pool-analysis.md#symétrie-des-camps).
Les mesures ci-dessous précèdent cette symétrisation.

## Bruit de simulation

Sur N tirages acceptés, avec K indicatrice de conservation et q sa moyenne,
l’influence appariée de la différence vaut

    ψ = K (D − μ_après) / q − (D − μ)
    SE = sqrt(Σ ψ² / (N (N − 1)))

Le calcul par moments évite de rescanner les tirages pour chaque champion.
Exiger au moins 100 apparitions ennemies et 100 survivants bilatéraux, puis
G_global et G_enemy chacun au-dessus de 2,5 fois sa propre SE. Les apparitions
alliées contribuent directement à la masse et à l’erreur globales. Aucun
minimum allié indépendant, car une option rare ou absente pèse peu et aucune
moyenne conditionnelle alliée n’est divisée par son petit effectif. À la graine
42, une seule recommandation du duo avait entre 1 et 99 apparitions alliées.
Ce filtre de stabilité ne corrige ni les comparaisons multiples ni les erreurs
des données sources. Une option jamais tirée peut échapper à l’estimation.

## Parcours

Changer d’onglet, trier et développer les lignes reste local. Ban ajoute un
champion aux dix emplacements partagés et invalide les réponses, le classement
et les détails pour la nouvelle configuration. La relance attend la nouvelle clé complète. En analyse
globale elle recalcule uniquement la distribution, individuelle si la composition
devient unique. Depuis View details elle reprend les cinq picks affichés sans
les imposer. Find best compositions demande explicitement un nouveau classement.
Retirer un ban invalide les résultats comme toute édition manuelle. Chaque
suggestion concerne une seule exclusion dans la configuration courante.

## Mesures de revue

Snapshot public `b293f5ac` du 17 décembre 2026. Pools reconstitués sans profil
utilisateur. Graines 42, 11, 90, 173 et 13, 100 000 tirages par essai.
Le chevauchement compte les champions du top 5 de la graine 42 retrouvés
avec chacune des quatre autres graines. Le plafond indique combien de
suggestions ont un score strictement inférieur au gain global à la graine 42.

| Configuration | Premier (42) | Score | Chevauchement | Plafond | Surcoût médian |
|---|---|---:|---|---:|---:|
| Exemple fixe | Thresh | 0,00739 | 4/5/4/4 | 0 sur 85 | +0,68 ms |
| Top seul | Sylas | 0,00270 | 3/2/2/3 | 9 sur 27 | +2,85 ms |
| Duo | Sylas | 0,00242 | 4/5/4/4 | 9 sur 42 | +1,11 ms |
| Scouté | Sylas | 0,03102 | 5/5/5/5 | 2 sur 7 | −1,56 ms |
| Partiel | Jhin | 0,03007 | 5/5/5/5 | 15 sur 52 | +1,20 ms |
| Dix anonymes | Aucun | — | — | — | −0,22 ms |

Top utilise Renekton, Darius, Garen, Malphite et Camille. Le duo ajoute Lee Sin,
Nocturne, Darius, Vi et Graves en Jungle. Le partiel ajoute Ahri imposée,
Leona adverse, Jhin ou Caitlyn en face et les bans Garen, Miss Fortune et Nami.
Le scouté prend par rôle les rangs 1 à 5 en volume de parties contre 4 à 8.
Les autres postes sont anonymes. Le premier est constant sauf en duo où Jayce
passe devant Sylas une fois. Les petits écarts de rang en solo sont fragiles.

- Scouté, Malphite Top est la première menace (Impact −0,085). Il apparaît
  chez 18,8 % des alliés et 17,1 % des adversaires. Le bénéfice adverse de
  +0,01747 devient −0,01055 en global. Viktor passe de +0,01243 à −0,00647.
  Nautilus est quatrième avec +0,01098 malgré un gain global de +0,02880.
- Duo, Camille Top est la sixième menace. Son gain adverse de +0,00160
  devient −0,00768. En fixe, Illaoi est deuxième menace mais seulement
  26e ban avec 1,34 % de présence adverse.

À 2,5 SE, passer de 100 à 200 puis 500 observations ne change les effectifs
que pour la draft partielle (52,6 puis 52,2 puis 51 suggestions en moyenne).
Le plancher de 100 protège les petits groupes sans couper davantage de signal.
À 2 SE le scouté garde huit champions distincts sur cinq graines contre sept
à 2,5 SE, tous récurrents. Sur dix anonymes, sans règle de symétrie, la seule
positivité donne en moyenne 52 suggestions parasites, contre 1,6 à 2 SE et
0,6 à 2,5 SE. La règle analytique les élimine toutes.

Comparaison locale Node après échauffement, sur les mêmes buffers avec et sans
3C. Les diagnostics préexistants sérialisés sont identiques sur les 30 essais.
La médiane des différences est +0,96 ms, avec du bruit de chronométrage
expliquant les valeurs négatives. La préparation et la simulation prennent
86 à 261 ms selon la configuration (médianes). La réponse additionnelle
sérialisée par V8 atteint 10 171 octets au maximum. Le Worker ajoute un nombre
par case champion-rôle et des agrégats temporaires linéaires en nombre de
champions, sans nouvelle matrice de scénarios. Ces tailles ne mesurent pas
le pic mémoire du navigateur.
