# Révision ergonomique 2B

Cette itération adapte l’interface de la PR #1. Le scoring, la calibration, la simulation, la recherche progressive et la diversification ne sont pas modifiés.

## Choix de comportement

- Une seule convention de sélection : un champion doré est imposé. Ajouter un candidat ne le sélectionne pas. Clear selections libère uniquement les choix explicites.
- Un singleton détermine le rôle sans nécessiter de clic supplémentaire ; il ne reçoit une bordure dorée que s’il est explicitement sélectionné.
- Une carte ennemie manuelle dont on retire le dernier candidat revient à la population générale. À l’inverse, un profil importé vide reste explicitement incomplet, tant que l’on n’ajoute pas de candidats ou ne retire pas le profil. Les candidats exclus restent dans leur pool et ne déclenchent aucun fallback général.
- L’action principale reconnaît les compositions uniques, même lorsque l’unicité n’apparaît qu’après les exclusions et les contraintes de champions communs aux deux équipes. Les tailles exactes ne sont affichées que lorsqu’elles sont prouvées ; sinon, le libellé indique une borne supérieure.
- View details conserve l’éditeur et le classement. Select composition crée cinq sélections explicites, préserve les données de configuration et invalide les anciens résultats de recherche. Libérer certains rôles permet ensuite de rechercher des variantes.
- Les en-têtes trient la liste affichée sans relancer l’optimisation ni changer la diversité. Le rang initial par espérance est conservé, y compris comme départage des égalités d’une autre colonne.

## Présentation

- Un seul bouton principal contextuel, plus l’annulation pendant les calculs.
- Cinq métriques principales à trois décimales pour les indices et une pour les pourcentages. Q10 et Q90 forment l’intervalle central de 80 % ; médiane et autres informations restent dans Calculation details.
- Histogramme à bornes symétriques, zéro au centre, pas de 0,025 conservé, trois repères : moyenne, Q10 et Q90. L’intégralité de la masse affichée est conservée, y compris dans les distributions concentrées et asymétriques.
- Tableau principal à sept colonnes : rang, champions, moyenne, écart-type, Worst 10% average, Favorable drafts, actions.
- Avertissement visible pour les interactions inconnues ; informations spécifiques à chaque composition dans Calculation details. Les explications sont accessibles au clavier et au toucher ; leurs bulles ne sont pas coupées par les tableaux défilants.
- Les composants Search, PlayerIdentity, portraits et cartes de rôles existants sont réutilisés. Aucun comportement des Rooms n’est modifié.

## Validation

- 258 tests unitaires passent. Huit nouveaux tests portent sur les adaptateurs de configuration et la présentation, dont la comparaison de 200 configurations de pools qui se recoupent à une énumération indépendante des affectations alliées.
- Les distributions, quantiles, moyennes de queue et couvertures sont identiques pour les modèles ennemis implicites et leurs équivalents explicites. Singleton uniforme et champion fixe produisent les mêmes statistiques, seuls leurs libellés de provenance diffèrent.
- Les tests navigateur couvrent les transitions unique/multiple/incompatible, imports vides, pools épuisés, ajout sans sélection, sélections communes aux deux équipes, filtre par rôle et picks exotiques, Clear selections, consultation, sélection d’une composition, variantes, tri et annulation.
- Captures examinées à 390 px et 1 500 px ; pas de débordement horizontal de la page. Les tableaux peuvent défiler dans leur propre conteneur. L’histogramme, les cinq métriques et leurs explications restent lisibles sur mobile.
- Quatre parcours Rooms vérifient les picks pendant les recommandations, le polling, la cohérence des données entre clients et le retour au lobby.
- Contrôle de taille de l’espace : environ 0,12–0,25 ms en moyenne, 120 répétitions par configuration, sur les pools généraux de 3, 5, 8, 10 et 12 champions par rôle du snapshot du 17 décembre. Mesure Node v24 dans l’environnement Cloud, non présentée comme une mesure sur téléphone. Aucune distribution ni aucun score n’est calculé pour choisir le libellé du bouton.
- Compilation TypeScript/Vite et `git diff --check`.

Les références du moteur restent celles de la validation 2B et de sa validation complémentaire de diversité. Aucune nouvelle analyse statistique de grande ampleur n’est nécessaire pour cette révision d’interface.
