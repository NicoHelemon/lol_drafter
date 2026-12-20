# UX-4 bis — Analyze composition, Compact A

Branche `experiment/compact-analysis`, base `6d4f3d1` après la PR #17. La page `/analysis` garde son accès sans compte. Cette expérience concerne uniquement Analysis et ne demande aucune migration.

![Deux équipes et analyse globale à 1366 × 768](team1366.webp)

## Points à revoir dans UX-4 bis

- [La première vue à 1440 × 900](team1440.webp) montre les cinq premiers résultats et les accès aux détails. L’histogramme s’aligne sur les cinq lignes initiales et garde une hauteur limitée quand la liste est développée. La colonne des actions est centrée, avec un en-tête réservé aux lecteurs d’écran.
- Survoler [Impact](impact.webp) ou lui donner le focus au clavier pour lire sa définition. Le clic, Entrée ou Espace trie la colonne. Sur écran tactile, un premier appui explique la métrique et un second trie. **Appearance** précise les exclusions du filtre. Les fréquences donnent accès aux effectifs simulés et au lift dans les colonnes concernées.
- Ouvrir [Worst matchups](worst1440.webp) pour les deux équipes variables ou [Worst enemy compositions](worst-enemy.webp) pour les alliés fixés. La fenêtre commence avec cinq exemples au maximum. **Show more** en propose davantage lorsque le calcul le permet.
- Dans [Calculation details](calculation1440.webp), lire les contributions et les indicateurs de distribution. Déplier au besoin la méthode, la couverture des interactions, les populations et les informations techniques. Le [détail du classement](ranking-calculation.webp) présente aussi la précision des évaluations. Échap ferme la fenêtre et rend le focus au bouton.
- Sur mobile, comparer [les confrontations](worst390.webp), [les compositions ennemies](worst-enemy390.webp), [le calcul](calculation390.webp) et [sa couverture](coverage390.webp).

## Parcours de revue

1. Ouvrir [le plateau vierge](empty.webp). Analyser immédiatement dix postes anonymes ou préparer les pools. L’icône de personne ouvre [l’import](imports.webp). Le menu d’un joueur importé donne son rôle principal, son rang et les actions locales.
2. Comparer [une équipe importée](partial.webp) à [deux équipes complètes](team1440.webp). Survoler ou activer [le compteur de débordement](pool.webp). Le bouton **+** ouvre [le catalogue](catalogue.webp). Modifier plusieurs candidats, annuler, puis recommencer avec **Apply** et vérifier qu’une seule annulation suffit.
3. Lancer **Analyze**. Comparer [Allied picks](allies.webp), [Enemy threats](enemies.webp) et [Suggested bans](suggestions.webp). **Select** impose le champion. Recliquez sur le portrait pour retrouver le pool, y compris la population Solo Queue d’un rôle anonyme.
4. Choisir **Set as reference**, appliquer un ban puis ouvrir [Compare](compare.webp). Dans cet exemple, bannir Kha’Zix fait passer l’avantage moyen affiché de −0,147 à −0,122. La part de drafts favorables passe de 25,0 % à 29,0 %. Ces écarts décrivent les scénarios du modèle et ne prédisent pas un taux de victoire. Tester un autre ban, restaurer la référence, puis annuler la restauration.
5. Lancer [Find best compositions](ranking.webp). Modifier la diversité, trier et développer les résultats. [View details](details.webp) permet de revenir à la même liste, avec son tri. **Select composition** impose les cinq picks en une opération réversible. Les portraits et les noms des champions gardent le même style à tous les rangs.
6. Déterminer les deux équipes. Survoler ou activer un des dix portraits pour examiner [les contributions du matchup fixe](fixed.webp). Voir aussi [le plateau entièrement sélectionné](determined.webp), [les dix bans](bans.webp), [un profil vide](invalid.webp) et [une erreur réseau simulée](error.webp).

## Inventaire et choix de conception

| Fonction conservée | Adaptation UX-4 |
| --- | --- |
| Plateau, profils et exclusions | Deux camps en miroir et cinq lignes fixes avec les icônes de rôles dorées de la maquette A. Le singleton implicite affiche une option disponible. Le choix explicite reçoit une coche et un contour doré. Les champions indisponibles restent visibles barrés. Un profil vide et un pool épuisé bloquent l’analyse. |
| Library | Le sélecteur commun conserve les sources privées et partagées, les profils liés, les équipes mixtes ou incomplètes, l’ouverture de Library et le retour à l’import. Les cinq pools importés et leurs copies éditables restent distincts. Une place vacante reste anonyme. L’import d’une équipe remplace seulement son camp. |
| Catalogue | Filtre initial du rôle désactivable, recherche, popularité, ordre alphabétique et sélection multiple. Seul Apply change la configuration. Un clic hors fenêtre ou Échap annule. Le composant est propre à Analysis. |
| Analyse et recherche | Deux commandes supérieures servent aussi à retrouver les résultats en cache. Pas de seconde rangée de navigation. Analyze utilise le calcul individuel pour une composition alliée déterminée parmi cinq postes personnalisés, sinon la distribution conjointe. Find best compositions reste explicite et expose la raison d’une indisponibilité au survol ou au focus. |
| Résultats | Trois indicateurs, histogramme des masses réelles centré sur zéro, moyenne dorée, Q10, Q90 et écart type. Les valeurs exactement nulles gardent leur masse. L’intervalle central décrit les scénarios. Les fenêtres Worst et Calculation details conservent les valeurs secondaires, la couverture, les méthodes, la provenance, l’incertitude et les temps. |
| Insights | Les filtres Solo et Duo ciblent les rôles personnalisés variables. Les valeurs conditionnelles restent distinctes des contributions. La perspective alliée est disponible quand des choix alliés restent à classer. Les détails du Ban score distinguent gain global et gain adverse. Un ban depuis View details conserve les cinq alliés inspectés hors de l’éditeur. |
| Classement | L’appariement sur dix postes identifie chaque rôle variable en interdisant à tour de rôle une arête de la solution. Best overall devient le défaut si un seul poste varie. Balanced reste le défaut général. Les seuils de calcul, la présélection, le tri et les distances sont inchangés. |
| Matchup déterminé | Le Worker fournit une petite matrice uniquement après énumération exacte avec une seule confrontation légale. Le score individuel utilise les neuf interactions du point de vue de son camp. Chaque paire contribue une fois avec le facteur 2/45 au Draft index, les synergies adverses ayant le signe opposé. Les directions manquantes sont indiquées. |

### État local et confidentialité

- Avant la première analyse, les modifications préparent la draft. Ensuite, le délai de regroupement est de 180 ms. Un ban suggéré lance immédiatement l’actualisation. Un résultat précédent affiché pendant un recalcul est signalé et inerte. Les demandes périmées sont annulées et leurs messages ignorés.
- L’import d’une équipe, Reset all et l’actualisation des données rétablissent le lancement manuel. Reset all conserve la graine. L’édition d’un classement périmé laisse l’utilisateur dans la même vue. Seule une action explicite lance la recherche.
- [L’historique](../../src/analysis/workspace.ts) garde jusqu’à 50 modifications, sans recopier les tableaux de simulation. Ctrl/Cmd + Z, Ctrl/Cmd + Maj + Z et Ctrl + Y respectent les champs et dialogues. Cinq analyses et un classement au maximum sont réutilisés selon le snapshot, la graine, les contraintes effectives et la composition inspectée. Une recherche évincée doit être relancée.
- [Une référence](../../src/components/analysis/Summary.tsx) conserve la configuration et les valeurs non arrondies. Les écarts de fréquences affichent le signe % et mesurent la différence en points de pourcentage. Par exemple, passer de 25,0 % à 29,0 % donne +4,0 %. Une comparaison avec un matchup fixe se limite à l’avantage. Une nouvelle référence remplace l’ancienne. Reset all conserve la référence pour essayer une autre stratégie. Actualiser le jeu de données l’efface, même si le serveur renvoie le même identifiant. Un snapshot demandé par URL reste épinglé.
- Aucune écriture dans Library ou les profils. L’historique et la référence disparaissent en quittant la page. Le cache technique des statistiques reste indépendant.

## Revue visuelle

La comparaison a utilisé le fichier A fourni et la page réelle dans Chromium, à zoom normal. Les noms et équipes des captures sont fictifs. La page s’ouvre vide. Les colonnes chiffrées mesurent le plateau seul, en pixels CSS, avec les deux équipes complètes.

| Fenêtre | Maquette A | UX-4 bis | Capture |
| --- | ---: | ---: | --- |
| 1280 × 650 | 317 | 261 | [Fenêtre basse](team1280.webp) |
| 1366 × 768 | 322 | 261 | [Ordinateur portable](team1366.webp) |
| 1440 × 900 | 342 | 312 | [Bureau](team1440.webp) |
| 1920 × 1080 | 418 | 418 | [Grand écran](team1920.webp) |
| 960 × 768 | 317 | 317 | [Fenêtre réduite](team960.webp) |
| 800 × 720 | 317 | 317 | [Plateau](team800.webp) et [dix bans](tablet.webp) |
| 390 × 844 | 357 | 358 | [Mobile](team390.webp) et [dix bans](mobile.webp) |

Autres vues mobiles — [catalogue](mobile-catalogue.webp), [picks](mobile-picks.webp), [classement](mobile-ranking.webp), [matchup](mobile-fixed.webp), [identité longue et profil vide](mobile-invalid.webp).

Les cinq icônes de rôle reprennent les SVG de la maquette A. Les portraits sont recadrés pour masquer leur bordure noire. Le bandeau statistique est plus fin et les couleurs de l’histogramme plus contrastées. Les commandes, les données et les états de chargement sont ceux de Draftroom.

Pour l’analyse initiale sans référence, les cinq résultats et les boutons de détail tiennent à 1366 × 768, 1440 × 900 et 1920 × 1080. À 1280 × 650, la page occupe 760 px. Les fenêtres étroites empilent les résultats. Une référence, un avertissement, une inspection, le détail d’une confrontation fixe ou une liste développée peuvent allonger la page. Le zoom et les barres ajoutées par l’hébergeur peuvent réduire la zone visible.

Sur petit écran, les tableaux principaux regroupent les métriques sous chaque champion ou chaque composition. La barre de commandes défile avec la page sur mobile. Le bouton de retour rejoint la configuration. Les dix bans et certains tableaux techniques peuvent défiler horizontalement dans leur propre zone.

## Vérifications

Même fichier compact public du 18 décembre 2026, snapshot `454a42778a5282dfb96ed6697c6db6f96d479a46b7cbac3c559128fbac9f1ce6`, graine `20261216`. Les Workers de `6d4f3d1` et d’UX-4 ont produit des données sérialisées identiques pour les résultats et diagnostics existants, hors durées. Les empreintes indiquent les 16 premiers caractères du SHA-256.

| Entrée | Volume | Moyenne ou meilleure moyenne | Empreinte identique |
| --- | ---: | ---: | --- |
| Deux équipes à pools variables | 100 000 tirages | −0,1469983098 | `f8bfe009f8f7037a` |
| Dix rôles anonymes | 100 000 tirages | 0 | `def7425597ae223c` |
| Cinq alliés imposés | 1 024 confrontations exactes | −0,2461444155 | `457dc957238945b4` |
| Classement | 3 840 compositions explorées | +0,2491595653 | `16f95556c315af0d` |

Pour reproduire la configuration, parcourir les rôles dans l’ordre habituel, alliés puis ennemis. Retenir les champions les plus joués sur le poste ayant au moins 5 000 parties, sans reprendre de champion déjà retenu. Garder quinze candidats en Top allié et quatre sur chacun des neuf autres postes. Pour la ligne individuelle, prendre le premier de chaque pool allié. Les tirages anonymes utilisent les populations complètes. La comparaison porte sur ces quatre cas et ne constitue pas une garantie pour toutes les entrées.

- `npm run build` inclut TypeScript. `npm test` couvre 349 tests. Les [tests du matchup](../../tests/analysis-fixed.test.ts) confrontent les dix scores aux calculs de Room, vérifient la somme des 45 paires et excluent les simulations à variance nulle du mode fixe.
- `python3 -m unittest discover -s tests/statistics` couvre 86 tests.
- `npm run test:e2e -- analysis.spec.ts shared.spec.ts` couvre en 36 scénarios le plateau, les recherches et interruptions, la comparaison, les caches, la sélection directe et tactile, les pools de 15, 25 et 40 champions, les imports et les parcours partagés. La suite vérifie aussi les trois hauteurs de bureau, le focus, les infobulles, le tri au second appui et les fenêtres de diagnostic. Les tests utilisent des données synthétiques et PostgreSQL local pour le parcours multi-comptes.
- Les captures utilisent le véritable fichier statistique public avec un transport local et des comptes fictifs. La panne HTTP 503 est volontaire. Restent à apprécier sur les appareils des utilisateurs la densité des grilles, le confort des menus tactiles et les latences réelles du premier chargement et des grandes recherches. Aucune donnée personnelle existante n’a été utilisée pour ces contrôles.

Références — [analyse individuelle](../statistics/SCOUTING_ANALYSIS.md), [analyse globale](../analysis/pool-analysis.md), [classement](../analysis/find-best-compositions.md), [menaces](../analysis/enemy-threats.md), [bans](../analysis/suggested-bans.md).
