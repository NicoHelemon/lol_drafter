# UX-2 — Lobby Compact

Captures Chromium à taille réelle, avec une Room locale et des profils fictifs. Les portraits et commandes proviennent de l’application. Le mode démo n’affiche pas le lien d’invitation ni la date des statistiques. Les pastilles grises des participants ajoutés à la fixture indiquent une présence hors ligne.

## De la préparation à la draft

Même Room et même fenêtre de 1 440 × 900. L’hôte observe, cinq participants occupent les rôles alliés et les cinq profils adverses viennent de la bibliothèque. Les alliés sont côté rouge, à gauche.

![Tournament côté rouge](red.webp)
![Même composition après Start draft](after.webp)

## Open à 1 366 × 768

[Ancien lobby à la même taille](old.webp)

![Room vide](empty.webp)
![Pools préparés sans attribuer de rôle](partial.webp)
![Deux côtés préparés](teams1366.webp)

## Ranked

![Adversaires en attente](ranked.webp)

Les cinq rôles adverses restent en attente. Un cadenas dans l’en-tête signale que la saisie se fait pendant la draft. Son infobulle précise si une préparation est conservée. Chaque draft Ranked commence avec des adversaires inconnus. Les Best Fits et les choix populaires restent disponibles.

Les profils importés et les listes préparées restent dans `lineups.enemy`, `lineupTeams.enemy` et `rolePools.enemy`. En Ranked, `rolePool` ignore ces listes et lit exclusivement les candidats temporaires de la draft en cours. Open et Tournament réutilisent les listes préparées.

Le champ facultatif `rankedEnemyPools` de `rooms.state` (JSONB) contient uniquement les identifiants par rôle. Aucune migration SQL. Les clients à jour utilisent `save_room` avec la version attendue pour enregistrer la liste et un éventuel pick en une opération. Les RPC habituelles d’édition de candidats écrivent dans la préparation et restent utilisées pour les autres cas.

Reset draft, Undo et Redo conservent les candidats de la session. Back to lobby rend le champ inactif. Le lancement suivant le retire, même si le mode reste Ranked. Cette séparation fonctionnelle ne rend pas les données privées entre participants. Tous les participants doivent utiliser la version à jour. Les saisies faites avant ce correctif dans une ancienne draft Ranked ne peuvent pas être distinguées rétroactivement de la préparation.

## Actions contextuelles

![Expansion du Top au survol](pool.webp)
![Participants, rôles et transfert](roster.webp)
![Remplacement d’un profil adverse](import.webp)

## Dimensions

Même Top allié de 21 champions. Le compteur ouvre toute la liste. Le nombre de portraits s’adapte à la largeur de la cellule et à la taille des icônes. Mesures en pixels CSS, hors barre du navigateur.

| Fenêtre | Hauteur de ligne | Portraits avant le compteur | Défilement vertical |
|---|---:|---:|---|
| [1 280 × 650](teams1280.webp) | 73 | 5 | Aucun |
| [1 366 × 768](teams1366.webp) | 93 | 5 | Aucun |
| [1 440 × 900](teams1440.webp) | 113 | 5 | Aucun |
| [1 920 × 1 080](teams1920.webp) | 139 | 6 | Aucun |
| [960 × 768](teams960.webp) | 92 | 4 | Aucun |
| [800 × 720](teams800.webp) | 84 | 2 | Aucun |
| [390 × 844](teams390.webp) | 121 | 2 | 158 px |

## Points à manipuler

- Survoler le compteur, puis cliquer pour épingler la liste. Utiliser la croix pour retirer un champion. Le bouton + ouvre le catalogue.
- Comparer les indications de côté et l’ordre de pick dans les trois modes. Vérifier les profils après un aller-retour en Ranked.
- Glisser la poignée de son identité vers un rôle libre, un autre joueur ou les observateurs. L’échange entre joueurs demande toujours le consentement du destinataire.
- Enchaîner Reset draft, Undo, Back to lobby et une nouvelle draft. Leave room concerne le départ personnel.
- Sur petit écran, vérifier en priorité le confort des noms tronqués, des boutons d’import et des cibles tactiles.

## Hôte invité

Session distincte en 800 × 720 avec les réponses Supabase simulées, un compte anonyme et un snapshot statistique réel. L’invitation et l’horodatage restent visibles. Les imports sont regroupés dans les en-têtes et désactivés sans compte. Les dix boutons + restent disponibles pour la préparation manuelle de l’hôte.

![Hôte anonyme en fenêtre étroite](guest.webp)
