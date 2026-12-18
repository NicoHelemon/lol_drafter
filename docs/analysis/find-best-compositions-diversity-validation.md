# Validation des cinq recommandations après diversification

Snapshot : `b293f5acadc2129e9b5696ec5690aa9f41ad8e9c01b431d853c36b8c9902b773`. Même cas que la validation 2B : **31 744 compositions alliées**, **3 000 compositions adverses légales**, graines **20261217, 42 et 71232**.

La fonction de production `diverseRecommendations` est appliquée sans modification au classement exhaustif de référence et aux finalistes conservés par chaque recherche progressive. Le départage des ex æquo utilise la même fonction JavaScript que dans l’interface.

## Résultat

| Mode | Graine 20261217 | Graine 42 | Graine 71232 | Ordre identique | Rang le plus éloigné dans le classement exhaustif |
| --- | ---: | ---: | ---: | --- | ---: |
| Best overall | 5/5 | 5/5 | 5/5 | Oui, pour les trois graines | 5 |
| Balanced | 5/5 | 5/5 | 5/5 | Oui, pour les trois graines | 9 |
| High | 5/5 | 5/5 | 5/5 | Oui, pour les trois graines | 13 |

Les neuf comparaisons donnent exactement les mêmes cinq compositions, dans le même ordre. Les cinq recommandations de référence de chaque mode sont présentes après le premier tri de présélection et dans les finalistes évalués. Aucune perte de somme des espérances n’est observée : les identités sont identiques. Cette somme est un diagnostic de comparaison, pas un nouvel objectif d’optimisation.

## Aucun calcul statistique relancé

Les fichiers existants contenaient les 50 premières lignes du classement exhaustif. Cela suffit pour les cinq résultats gloutons : Best overall s’arrête au rang 5, Balanced au rang 9 et High au rang 13. Une fois cinq compositions acceptées, aucune ligne ultérieure ne peut modifier cette sélection. Il n’est donc pas nécessaire de reconstruire les 31 744 scores.

- Nouvelles simulations : **0**.
- Nouveaux calculs de score ou téléchargements de données : **0**.
- Réutilisation des finalistes des trois graines et du préfixe exact conservé.
- Distance minimale observée : 2 champions pour Balanced, 3 pour High, indépendamment de leurs rôles.

## Compositions de référence

Ordre des champions : Top / Jungle / Mid / Bottom / Support. Les trois graines donnent ces mêmes listes.

### Best overall

| Position affichée | Rang par espérance dans la référence exhaustive | Composition | Espérance |
| ---: | ---: | --- | ---: |
| 1 | 1 | Malphite / Graves / Sylas / Yunara / Blitzcrank | +0.523233 |
| 2 | 2 | Malphite / Graves / Sylas / Yunara / Nautilus | +0.501765 |
| 3 | 3 | Malphite / Kha'Zix / Viktor / Xayah / Blitzcrank | +0.497650 |
| 4 | 4 | Aatrox / Graves / Sylas / Yunara / Nautilus | +0.496718 |
| 5 | 5 | Malphite / Graves / Sylas / Xayah / Blitzcrank | +0.490249 |

### Balanced

| Position affichée | Rang par espérance dans la référence exhaustive | Composition | Espérance |
| ---: | ---: | --- | ---: |
| 1 | 1 | Malphite / Graves / Sylas / Yunara / Blitzcrank | +0.523233 |
| 2 | 3 | Malphite / Kha'Zix / Viktor / Xayah / Blitzcrank | +0.497650 |
| 3 | 4 | Aatrox / Graves / Sylas / Yunara / Nautilus | +0.496718 |
| 4 | 8 | Malphite / Jarvan IV / Ahri / Yunara / Blitzcrank | +0.481167 |
| 5 | 9 | Aatrox / Lee Sin / Sylas / Yunara / Alistar | +0.479305 |

### High

| Position affichée | Rang par espérance dans la référence exhaustive | Composition | Espérance |
| ---: | ---: | --- | ---: |
| 1 | 1 | Malphite / Graves / Sylas / Yunara / Blitzcrank | +0.523233 |
| 2 | 3 | Malphite / Kha'Zix / Viktor / Xayah / Blitzcrank | +0.497650 |
| 3 | 6 | Aatrox / Lee Sin / Sylas / Yunara / Nautilus | +0.488050 |
| 4 | 12 | Jax / Jarvan IV / Ahri / Yunara / Blitzcrank | +0.476553 |
| 5 | 13 | Malphite / Lee Sin / Viktor / Lucian / Nautilus | +0.475701 |

## Portée et reproduction

Le résultat porte sur cette configuration et ces trois graines. Il ne constitue pas une garantie pour d’autres pools, snapshots ou graines. Le filtre reste glouton, sans optimisation globale d’un ensemble de cinq compositions.

```bash
node scripts/statistics/validate_composition_diversity.mjs RESULTS_DIR OUTPUT_DIR
```

Le script charge exclusivement `chromium-search.json` et `scout-wide-8-exact-reference.json`, puis importe la fonction de diversité du code de production. Il refuse de conclure si le préfixe de référence ne suffit pas à sélectionner cinq résultats.

Sorties : `diversity-validation.csv` (neuf comparaisons) et `diversity-validation.json` (listes complètes, rangs, couvertures de présélection et empreintes SHA-256 des sources).

Aucune modification de l’application, du moteur statistique ou de la calibration
pendant cette comparaison. À cette date la PR était encore en brouillon. Elle a
depuis été fusionnée dans la base applicative décrite par
[PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md) ; ce statut historique n’est pas une
consigne de livraison actuelle.
