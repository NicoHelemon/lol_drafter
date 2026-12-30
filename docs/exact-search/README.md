# Find best compositions — validation 5E.2B

Ces captures proviennent de Chromium avec les instantanés du laboratoire servis localement et le véritable worker de recherche. Le format mobile utilise une émulation tactile à 390 × 844. Les données du laboratoire restent hors dépôt.

| Situation | 1 366 × 768 | 390 × 844 |
| --- | --- | --- |
| Ouverture en Best overall, cas 1371 | [Bureau](overall-1366.webp) | [Mobile](overall-390.webp) |
| Tri local par Worst 10% average, cas 1371 | [Bureau](sort-1366.webp) | [Mobile](sort-390.webp) |
| Passage en Balanced, cas 1259 | [Bureau](balanced-1366.webp) | [Mobile](balanced-390.webp) |
| Calculation details avec moyenne exacte et distribution simulée, cas 1259 | [Bureau](details-1366.webp) | [Mobile](details-390.webp) |

Le 18 décembre, avec Talon, Ekko, Yunara et Braum, K’Sante arrive premier par espérance (+0,474941), devant Renekton (+0,472488). Dans les 10 % de scénarios les moins favorables, Renekton obtient +0,221 contre +0,175 pour K’Sante. Le tri le place en haut du tableau avec son rang 2. Balanced écarte cette variante à un seul changement.

## Comparaison au laboratoire

Les 21 recherches donnent les mêmes identifiants dans le même ordre et les mêmes longueurs aux trois paliers des trois modes, soit 189 comparaisons. Sur 2 000 lignes dédupliquées par recherche, aucun écart de moyenne avant arrondi, de quantiles, de moyenne de queue, d’écart-type, de proportion favorable, d’effectif ou de couverture globale. Le nombre maximal de finalistes distincts observé est 129.

En imposant successivement chacun de ces 2 000 finalistes dans le calcul indépendant de la 5E.2A, l’écart absolu maximal atteint 6,67 × 10⁻¹⁶ pour l’espérance et 2,78 × 10⁻¹⁶ pour les contributions. Ces écarts proviennent de l’ordre des opérations en virgule flottante.

| Cas du 17 décembre | Admissibles | Best overall | Balanced | High | Finalistes distincts |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1125 | 9 | 9 | 3 | 1 | 9 |
| pop10 | 98 000 | 50 | 50 | 50 | 128 |
| pop15 | 749 250 | 50 | 50 | 50 | 126 |

## Délais et mémoire

Chromium 156 sans interface, Linux, 1 366 × 768, build local de production, processeur partagé. Le service de données simulé fournit l’instantané réel du 17 décembre. Le premier essai inclut son chargement. Cinq répétitions à chaud réutilisent le worker en changeant la graine. Les mesures partent de l’activation du bouton et s’arrêtent à la première image avec les cinq lignes, puis à la disponibilité de tous les paliers. Les temps sont en secondes.

| Cas | À froid, 5 / fin | Médiane à chaud, 5 / fin | p95 à chaud, 5 / fin | Pic mémoire à chaud, médiane / p95 (Mio) |
| --- | ---: | ---: | ---: | ---: |
| 1259 | 3,20 / 6,51 | 1,49 / 4,48 | 2,01 / 4,83 | 77 / 87 |
| pop10 | 4,05 / 8,67 | 3,08 / 7,15 | 4,06 / 8,68 | 107 / 112 |
| pop15 | 8,10 / 12,47 | 9,45 / 14,03 | 14,57 / 21,42 | 148 / 155 |

Le p95 au rang supérieur correspond ici au maximum des cinq mesures. La charge concurrente, notamment pendant pop15, limite la portée de ces chiffres. Les pics sont échantillonnés toutes les 100 ms environ via DevTools sur le worker seul (tas utilisé et mémoire des tampons). La mémoire totale du navigateur peut être supérieure.
