# Draft board Compact

Captures Chromium du code de la branche expérimentale, avec cinq joueurs fictifs et le snapshot du 18 décembre. Les réponses de Room et la connexion temps réel sont simulées. Les portraits, les scores et les recommandations proviennent de l’application. Les photos sont hors du bundle Netlify.

![Open draft avec dix picks et dix bans](1366.webp)

## Dimensions observées

Les cinq lignes sont visibles sans défilement de page en Open et pendant le double pick de Tournament sur les six tailles de bureau. La colonne « Visibles » compte les alternatives du Top allié avec un grand pool et un compteur. Sans compteur, une place supplémentaire peut se libérer. Les mesures sont en pixels CSS.

| Vue | Ligne | Pick | Candidat | Visibles |
|---|---:|---:|---:|---:|
| [1280 × 650](1280.webp) | 80 | 48 | 40 | 7 |
| [1366 × 768](1366.webp) | 96 | 56 | 48 | 6 |
| [1440 × 900](1440.webp) | 117 | 66 | 56 | 6 |
| [1920 × 1080](1920.webp) | 147 | 78 | 66 | 7 |
| [960 × 768](960.webp) | 96 | 48 | 41 | 5 |
| [800 × 720](800.webp) | 90 | 40 | 34 | 4 |
| [390 × 844](390.webp) | 130 | 46 | 38 | 2 |

Sur téléphone, les alternatives passent sous le champion et son identité. Les équipes restent côte à côte et la page défile verticalement. Les noms longs sont tronqués, avec un titre au survol. Les petites fenêtres masquent les rappels des raccourcis et resserrent les actions.

## Tour actif

Les quatrième et cinquième picks bleus peuvent occuper Top et Support. Le rôle et le pick conservent deux cibles de déplacement distinctes.

![Tournament, tour bleu](guided1366.webp)

## Pool et catalogue

Le survol de +N dévoile les alternatives du rôle, y compris les champions indisponibles. Un clic fixe la liste. Au clavier ou sur écran tactile, activer directement +N. Le + indépendant ouvre le catalogue et permet de modifier la liste. Cliquer sur le portrait choisi en Open le désélectionne.

![Grand pool](pool.webp)
![Catalogue du Top](catalogue.webp)

En Open, le premier ban s’applique à la case choisie, puis chaque clic remplit une case libre de la même équipe. La fenêtre se ferme au cinquième ban. Undo annule un seul choix.

![Saisie des bans](bans.webp)

## Inspection et collaboration

Les cinq rôles restent au centre de la matrice, même en draft partielle. Les alliés restent à gauche et les adversaires à droite. With et Against indiquent la relation avec le champion survolé.

![Malphite proposé en Top adverse, Best Fits désactivé](malphite.webp)

![Contributions individuelles et impact collectif](tooltip.webp)
![Échange suggéré entre Jayce et Akali](swaps.webp)
![Participants et observateurs](roster.webp)

Pour reproduire l’exemple de swap, essayer Jayce, Lee Sin, Akali, Jhin, Senna face à Malphite, Sylas, Lissandra, Corki, Leona. Le gain dépend du snapshot de la Room.
