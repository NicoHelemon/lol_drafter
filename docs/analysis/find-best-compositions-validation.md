# Validation 2B — 17 décembre 2026

Snapshot : `b293f5acadc2129e9b5696ec5690aa9f41ad8e9c01b431d853c36b8c9902b773`. Chromium `156.0.8078.79`, headless, Intel Xeon Platinum 8370C à 2,80 GHz, deux processeurs disponibles dans cet environnement Cloud. Calcul mesuré après chargement/décodage du snapshot local ; aucun téléchargement répété. Ce ne sont pas des mesures sur téléphone physique.

## Temps de calcul réels

| Population adverse | Candidats par rôle | Compositions alliées explorées | Recherche | Temps |
| --- | ---: | ---: | --- | ---: |
| Générale | 3 | 243 | Approximatif | 3.304 s |
| Générale | 5 | 3,000 | Approximatif | 3.850 s |
| Générale | 8 | 31,744 | Approximatif | 4.341 s |
| Générale | 10 | 98,000 | Approximatif | 7.298 s |
| Générale | 12 | 245,376 | Approximatif | 12.532 s |
| Scouting · 189 adversaires légaux | 5 | 3,000 | Exact | 0.172 s |
| Scouting · 189 adversaires légaux | 10 | 98,000 | Exact | 1.665 s |
| Scouting · 189 adversaires légaux | 12 | 245,376 | Exact | 3.898 s |
| Scouting large · 3 000 adversaires légaux | 8 | 31,744 | Approximatif | 1.518 s |

La population générale conserve exactement le seuil de 5 000 parties sur le rôle et la pondération par parties. Les pools alliés sont les picks les plus joués, uniquement pour définir des cas reproductibles ; leur popularité n’intervient pas dans le classement. Le scouting à 189 adversaires utilise trois champions explicites par rôle. Le scouting large utilise cinq picks populaires par rôle, uniformes ; le support légal contient 3 000 compositions.

Les recherches générales conservent ici 67–80 finalistes. Leur réévaluation repose sur 100 000 scénarios communs indépendants, puis conditionnés à chaque composition ; le nombre effectivement compatible est fourni par résultat. Le calcul exact est utilisé lorsqu’il est moins coûteux que cette exploration, même si le budget cible de 20 millions est dépassé.

## Qualité de la présélection

Référence indépendante exhaustive : 31 744 compositions alliées, population adverse de scouting large à 3 000 compositions légales. Comparaison du classement pur par espérance, avant diversification.

| Graine | Vrai top 5 retrouvé | Vrai top 10 retrouvé | Top 10 conservé au raffinement | Top 10 conservé en finale | Regret de la meilleure |
| --- | ---: | ---: | ---: | ---: | ---: |
| 20261217 | 5/5 | 10/10 | 10/10 | 10/10 | 0 |
| 42 | 5/5 | 10/10 | 10/10 | 10/10 | 0 |
| 71232 | 5/5 | 10/10 | 10/10 | 10/10 | 0 |

Les écarts numériques entre les moyennes finales et la référence sont inférieurs à 6 × 10⁻¹⁵ ; les identités des meilleures compositions sont identiques.

Les trois essais utilisent 1 000 scénarios pour l’exploration, puis le support exact de 3 000 adversaires pour le raffinement et les statistiques finales. La référence exhaustive indépendante a demandé environ 3,75 s dans ce même Chromium. Les graines sont 20 261 217, 42 et 71 232.

Population générale, cinq candidats par rôle : le top 5, le top 10 et la meilleure composition sont identiques entre les trois graines. Sur le petit cas général à 243 compositions, les top 5 et 10 coïncident aussi avec la référence Monte Carlo indépendante de 200 000 scénarios archivée lors du diagnostic. Cette dernière référence est une approximation, pas une vérité exacte.

Ces résultats valident ces cas, sans garantir la conservation du top 5 pour d’autres données/pools. Les quasi-égalités restent sensibles à l’erreur Monte Carlo. Les contraintes de diversité peuvent volontairement remplacer une composition du top pur par une moins bien notée.

## Contrôles fonctionnels et statistiques

- Suite unitaire complète : 250 tests, 33 fichiers, tous passés. Après le réglage de sélection exact/Monte Carlo, les 34 tests ciblés du moteur, du scouting et du format compact sont rejoués.
- Concordance avec 2A à 12 décimales sur les distributions exactes pondérées : espérance, dispersion, quantiles, queue à 10 %, probabilité favorable, contributions et couverture directionnelle.
- Cas de compatibilité rare : les scénarios communs n’observent aucun adversaire compatible, mais le contrôle combinatoire confirme sa faisabilité et le chemin conditionnel produit un résultat complet. Aucun résultat partiel ni classement « impossible » issu du seul échantillonnage.
- Verrous exotiques hors pool, bans, adversaires fixes, pools mixtes, unicité globale, données inconnues et zéros observés.
- Diversité par identité des champions, sélection gloutonne, et moins de cinq résultats quand le niveau demandé ne trouve pas assez de finalistes.
- 18 parcours navigateur d’analyse vérifiés (15 existants et 3 nouveaux), plus 4 contrôles de non-régression des Rooms : picks interactifs pendant les recommandations, absence de polling superflu, mise à jour des données, retour au lobby.
- Annulation pendant chargement, génération, exploration et finale ; invalidation des contraintes ; tri ; Apply sans changement des pools ; conservation des identités/pools secondaires ; consultation détaillée et retour sans relancer la recherche.
- Captures à 1 500 px et 390 px contrôlées, sans débordement horizontal du document ; le tableau de résultats peut défiler dans son propre conteneur.
- Compilation TypeScript/Vite et `git diff --check`.

## Fichiers et reproduction

`benchmarks/composition-search.ts` et `scripts/statistics/benchmark_composition_search.mjs` exécutent le moteur réel dans Chromium, sans réseau, à partir d’un snapshot compact existant. Les résultats comprennent les listes de finalistes après chaque sélection.

```bash
node scripts/statistics/benchmark_composition_search.mjs SNAPSHOT_DIR OUTPUT_DIR
python scripts/statistics/summarize_composition_search.py OUTPUT_DIR
```

Sorties : `chromium-search.json` (résultats et paramètres complets), `scout-wide-8-exact-reference.json`, `quality.json` et `benchmarks.csv`. Le premier JSON contient les cinq picks, les statistiques, la couverture et les contributions de chaque finaliste. Le script utilise le corpus et la calibration de son snapshot, sans retoucher la collecte ni Supabase.

Les limites, la gestion des scénarios rares et les compromis sont décrits dans [la note d’implémentation](find-best-compositions.md).

## Validation complémentaire de la diversité

[Comparaison des recommandations Best overall, Balanced et High avec la même sélection gloutonne sur la référence exhaustive](find-best-compositions-diversity-validation.md) : neuf comparaisons, mêmes cinq compositions dans le même ordre pour les trois graines, sans relancer les simulations ni les calculs de score.
