# UX-6B — Choisir un champion et préparer un pool

Dans une Room, le grand portrait ouvre le choix ou le remplacement du pick. Un petit portrait disponible sélectionne immédiatement ce candidat ou cette recommandation. Le bouton `+` ne modifie que la liste des candidats. La commande × retire le pick en Open. Le compteur `+N`, les déplacements et Suggested swaps gardent leurs fonctions.

## Galerie comparative

Captures Chromium du même catalogue statistique du 18 décembre, avec utilisateurs, équipes et sessions simulés. Les cinq premières vues ciblent Top à 1366 × 768. Les listes de départ ont des longueurs différentes pour comparer les coches, la densité et les états liés à la draft.

| Lobby | Draft board |
| --- | --- |
| [![Préparation du pool](lobby1366.webp)](lobby1366.webp) | [![Pool avec pick courant et champions indisponibles](candidates1366.webp)](candidates1366.webp) |
| **Library** | **My profile** |
| [![Édition d’un joueur](library1366.webp)](library1366.webp) | [![Édition du profil personnel](profile1366.webp)](profile1366.webp) |
| **Draft analysis** | **Bans de la Room** |
| [![Brouillon des candidats](analysis1366.webp)](analysis1366.webp) | [![Bans et popularité estimée](bans1366.webp)](bans1366.webp) |

| [Plateau de départ](board1366.webp) | [Choix direct du Support adverse](direct1366.webp) |
| --- | --- |
| ![Plateau](board1366.webp) | ![Sélection directe](direct1366.webp) |
| **[Recherche hors rôle](other1366.webp)** | **[Remplacement et indisponibilités](replace1366.webp)** |
| ![K’Sante Support](other1366.webp) | ![Remplacer Jayce](replace1366.webp) |

Camille est éligible au filtre Support dans ce snapshot, avec 20,9 % de ses parties sur ce rôle. La galerie utilise donc K’Sante (1,6 %) pour illustrer *Other roles*. Le test navigateur exerce aussi Camille avec des données où elle est hors rôle.

| Résolution | Exemples en taille réelle |
| --- | --- |
| 1920 × 1080 | [Pick direct](direct1920.webp) |
| 1440 × 900 | [Analysis](analysis1440.webp) |
| 1280 × 650 | [Lobby](lobby1280.webp) |
| 960 × 768 | [Library](library960.webp) |
| 800 × 720 | [Pick direct](direct800.webp), [My profile](profile800.webp) |
| 390 × 844 | [Pick direct](direct390.webp), [Analysis](analysis390.webp), [My profile](profile390.webp) |

## Composants et intentions

- `ChampionCatalogue.tsx` et `championCatalogue.css` fournissent recherche, filtres de rôle, tris directs, grille, portraits, coches, états et bandeau de sélection. `CatalogueDialog` utilise le dialogue modal natif. La recherche reçoit le focus sur ordinateur. Entrée agit uniquement sur un résultat actionnable unique, hors composition de texte.
- `domain/catalogue.ts` normalise noms et saisie. Le filtre exige au moins 5 % des parties du champion dans le rôle. Un second clic le désactive. Le filtre ne change jamais la destination. Une recherche explicite groupe les résultats hors rôle après les autres. Les sélections et le pick courant restent visibles sans recherche. Les générateurs statistiques gardent leurs populations initiales.
- `RoomCatalogue` traite séparément candidats, picks et bans. Une coche dans le pool indique son appartenance explicite. *Current pick* est indépendant. *Banned* et *Picked* bloquent un pick, tout en laissant le pool éditable. Les bans conservent le traitement par série en Open, les deux séries en Ranked et les tours individuels en Tournament.
- `analysis/Catalogue` garde son brouillon, ses exclusions et ses dix bans maximum. Apply valide l’ensemble. Cancel abandonne les changements. `GameProfileEditor` conserve ses deux colonnes, les retraits dans les lignes de rôles, la sauvegarde explicite, les protections des brouillons et les verrous de Library. My profile et l’onboarding utilisent cet éditeur.

## Écritures et permissions

`directPick` vérifie la phase, la cible, le référentiel local de champions, le titulaire, les opérations en attente, le tour et la disponibilité avant `place`. Une sélection ailleurs ne peut donc jamais devenir un déplacement implicite. Rechoisir le champion courant ferme sans écriture. Le remplacement et l’éventuelle fin du tour groupé passent dans une seule version via `save_room`. Les petites options gardent le contrôle `automaticPool` avec le réglage Show best fits de l’écran. Aucun de ces chemins n’enrichit un pool.

L’hôte peut agir même en observation. Les participants en poste peuvent choisir pour eux-mêmes, les rôles libres, les profils importés et les adversaires, sous réserve du tour. Un autre titulaire humain reste protégé. Les observateurs ordinaires ne peuvent pas éditer. Les échanges gardent leurs demandes de consentement.

Le dialogue recalcule les indisponibilités à chaque mise à jour. Si le pick ciblé change, il faut rouvrir le sélecteur. Si une écriture est refusée, le client relit la Room sans rejouer la requête et conserve la recherche autant que possible. Un verrou local empêche les envois simultanés. Aucun filtre, survol ou texte de recherche n’est synchronisé.

Les éditions de listes passent par `set_role_candidates` (021) avec la version attendue. Les listes adverses temporaires de Ranked restent dans `rankedEnemyPools` via `save_room`. Elles ne remplacent pas la préparation de lobby. Les checkpoints Undo/Redo ne contiennent pas les pools. Reset draft garde la préparation explicite. Back to lobby conserve ses règles existantes.

**Aucune migration.** Les RPC et triggers en place vérifient droits, versions, format, unicité, progression et transferts. La liste canonique des identifiants est contrôlée par le client. Le serveur valide leur forme numérique, sans référentiel exhaustif indépendant. Le catalogue de popularité peut être incomplet et ne sert jamais de liste d’autorisation. La preview fonctionne sur le schéma actuel. Une ancienne session peut encore invoquer `add_role_candidate` (027) et provoquer une sélection automatique. Actualiser les onglets après déploiement pour homogénéiser les interactions. L’ancien chemin `add_draft_candidate` ne pilote pas cette interface.

## Popularité

Avec un filtre, le tri utilise `pickPercent` avant arrondi et l’affichage garde une décimale. Une fréquence positive inférieure à 0,05 % apparaît comme `<0.1%`. `lanePercent` sert au filtrage.

Sans filtre, la fréquence globale estimée vaut **1 000 × parties du champion sur les cinq rôles / total des observations des cinq rôles**. Dix apparitions par partie donnent un total théorique de 1 000 % sur l’ensemble des champions. Le calcul ne somme pas les pourcentages arrondis des rôles.

Sur le snapshot examiné, 173 champions × 5 rôles donnent 865 lignes et 25 309 211 observations. Les volumes par rôle vont de 5 003 213 à 5 113 294. Les taux de chaque rôle totalisent entre 199,89 % et 200,01 %, ce qui concorde avec deux apparitions par rôle. Exemple pour Ahri, environ 11,246 %, affiché 11,2 %.

Cette estimation suppose des populations comparables. Les observations agrégées ne prouvent pas l’identité des parties. Le calcul exige des données non fictives, des seuils de collecte nuls, l’unité attendue, une ligne par champion et rôle, des volumes positifs dont le maximum dépasse le minimum de 5 % au plus et des taux proches de 200 % (tolérance de 0,005 point par ligne pour les arrondis). Sinon la carte indique — et le tri exploite les volumes observés. Sans catalogue, la liste reste disponible par ordre alphabétique.

## Comparaison visuelle et limites

À 1366 × 768, le prototype C et la modale mesurent 1150 × 699 px, les cartes 78 × 110, les portraits 64 × 64 et le champ 36 px de haut. Les éditeurs intégrés gardent des portraits de 64 px dans des cartes de 83 × 110. À 800 × 720, la modale mesure 752 × 655 px, les portraits 49 px et les cartes 82 × 95 contre 83 × 95 dans la référence. Après une première revue, la largeur maximale a été augmentée pour les grands écrans et les noms longs resserrés. À 1920 px, la grille propose 16 colonnes dans une fenêtre de 1440 px.

Une recherche très précise peut laisser beaucoup d’espace libre. La hauteur reste stable pour garder le champ et la validation en place. Sur téléphone, un pool de 40 champions nécessite un défilement interne de la sélection. Pour UX-6C, observer sur appareil réel le confort de ce défilement, du clavier virtuel et des gestes de déplacement. L’émulation tactile Chromium ne couvre pas toutes les particularités des navigateurs mobiles.

## Vérifications reproductibles

- `npm test` couvre notamment le calcul de popularité, la recherche, les transitions, les RPC PostgreSQL locales via PGlite et le comportement historique de 027.
- `npm run test:e2e` exerce les parcours Chromium. Voir en particulier `champion-catalogue.spec.ts`, `room-data.spec.ts`, `compact-board.spec.ts`, `guided-draft.spec.ts`, `analysis.spec.ts`, `accounts-auth.spec.ts` et `shared.spec.ts`.
- `npm run build` et `python3 -m unittest discover -s tests/statistics` contrôlent le build et les traitements statistiques.
