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

Le lobby garde les cinq cellules ennemies en place et masque leurs commandes. Le changement de mode conserve les listes et les profils. Les règles actuelles du Draft board les rendent de nouveau disponibles dès le lancement, même en Ranked. Les modifier ou les ignorer dans le moteur serait une décision fonctionnelle distincte.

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
