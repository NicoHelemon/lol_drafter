# Draft analysis 5E.2A

Captures du build local sous Chromium. Le service de données est simulé avec les instantanés compacts du laboratoire. Les calculs et les actions passent par le worker et les commandes de l’application. La colonne mobile correspond à une émulation tactile.

| Vérification | 1 366 × 768 | 390 × 844 |
| --- | --- | --- |
| Détail de la moyenne exacte et des 100 000 tirages | [Détail](details-1366.webp) | [Détail](details-390.webp) |
| Syndra Bot, explication du seuil au clavier et au toucher | [Menaces](rare-1366.webp) | [Menaces](rare-390.webp) |
| Les cinq premiers bans sur 57 | [Bans](bans-1366.webp) | [Bans](bans-390.webp) |
| Comparaison après avoir banni Nautilus | [Compare](compare-1366.webp) | [Compare](compare-390.webp) |

## Reproduire les exemples

Utiliser la graine 20261216, aucun ban initial et tous les rôles ennemis libres. Les instantanés indiqués sont nécessaires pour obtenir les mêmes chiffres.

- **18 décembre, cas 769.** Remplir les pools alliés avec Yone, Gangplank et Yasuo en Top, Lee Sin, Shaco et Wukong en Jungle, Syndra, Yasuo et Xerath en Mid, Syndra, Miss Fortune et Caitlyn en Bot, Galio, Rakan et Soraka en Support. Ouvrir Enemy threats. Les 178 apparitions de Syndra en Bot suffisent pour constater sa rareté. Son Impact de −0,118 provient de la population légale. La présence dans les 10 % et le Lift restent indisponibles.
- **17 décembre, cas 526.** Renseigner seulement Riven, Gnar et Garen en Top allié. Janna Support arrive en tête des menaces. Mémoriser la référence puis ouvrir Suggested bans. Nautilus arrive premier et Show more donne accès à Janna en 27e position. Bannir Nautilus et ouvrir Compare. La variation de la moyenne utilise le gain global. Le Ban score retient le plus petit des deux gains.

## Limites

Les seuils d’énumération, les distributions simulées et le comportement des Rooms restent inchangés. Si le contrôle numérique échoue, les moyennes et les diagnostics conditionnels reviennent ensemble aux estimations avec les protections statistiques historiques. Un espace impossible reste une erreur.

La recherche de compositions conserve son propre budget. La moyenne recalculée dans Analyze peut donc différer de celle de la liste de recherche jusqu’à la 5E.2B.
