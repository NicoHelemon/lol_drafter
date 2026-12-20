# UX-5 — Accueil B2 et vocabulaire de Draftroom

Base `main` après UX-4 [76283af](https://github.com/NicoHelemon/lol_drafter/commit/76283af996438b4968e25ee978021d9fcbe487dc). Implémentation [89246c4](https://github.com/NicoHelemon/lol_drafter/commit/89246c49af184735534e525ecf1f52e4260f6935). Branche `experiment/home-b2`. Revue avant fusion. Aucun changement Supabase, aucune migration, aucune nouvelle permission ni modification statistique.

## Galerie

Captures Chromium de l’application locale, avec données de démonstration et identités fictives. Cliquer sur une image pour la voir à sa résolution d’origine. Le jour UTC est fixé par le navigateur de test pour comparer les mêmes champions à la maquette.

[![Accueil visiteur, 1366 × 768](1366.webp)](1366.webp)

| Petit écran | Fenêtre partagée | Fenêtre réduite |
| --- | --- | --- |
| [![1280 × 650](1280.webp)](1280.webp) | [![800 × 720](800.webp)](800.webp) | [![960 × 768](960.webp)](960.webp) |
| [1280 × 650](1280.webp) | [800 × 720](800.webp) | [960 × 768](960.webp) |

[1440 × 900](1440.webp) / [1920 × 1080](1920.webp) / [Mobile 390 × 844](390.webp)

| Compte connecté | Menu du compte |
| --- | --- |
| [![Nico](signed.webp)](signed.webp) | [![Menu du compte](account.webp)](account.webp) |
| Création sans compte | Invitation |
| [![Créer une Room](modal.webp)](modal.webp) | [![Rejoindre une Room](invite.webp)](invite.webp) |
| Connexion depuis Library | Joueur importé dans Draft analysis |
| [![Accéder à Library](libraryauth.webp)](libraryauth.webp) | [![Menu de Nico](player.webp)](player.webp) |

### Les six jours de rotation

| Live draft | Draft analysis | Library | Total WebP |
| --- | --- | --- | ---: |
| [![Renekton](hover0.webp)](hover0.webp) Renekton | [![Ahri](hover1.webp)](hover1.webp) Ahri | [![Jhin](hover2.webp)](hover2.webp) Jhin | 255244 octets |
| [![Darius](group10.webp)](group10.webp) Darius | [![Jinx](group11.webp)](group11.webp) Jinx | [![Thresh](group12.webp)](group12.webp) Thresh | 265624 octets |
| [![Riven](group20.webp)](group20.webp) Riven | [![Ezreal](group21.webp)](group21.webp) Ezreal | [![Orianna](group22.webp)](group22.webp) Orianna | 278952 octets |
| [![Garen](group30.webp)](group30.webp) Garen | [![Ashe](group31.webp)](group31.webp) Ashe | [![Caitlyn](group32.webp)](group32.webp) Caitlyn | 270940 octets |
| [![Zed](group40.webp)](group40.webp) Zed | [![Lux](group41.webp)](group41.webp) Lux | [![Leona](group42.webp)](group42.webp) Leona | 272020 octets |
| [![Vi](group50.webp)](group50.webp) Vi | [![Yasuo](group51.webp)](group51.webp) Yasuo | [![Aatrox](group52.webp)](group52.webp) Aatrox | 320836 octets |

## Transposition de B2

Le fichier joint a été ouvert dans Chromium et la variante Bandeau sélectionnée avec la touche 2. Les mesures suivantes comparent les hauteurs en pixels CSS, arrondies à l’unité. Le menu complet tient sans défilement de la page dans les sept fenêtres. Les textes des cartes peuvent revenir à la ligne, en particulier à 800 px.

| Fenêtre | Largeur du menu | Live draft / Draft analysis / Library dans B2 | Dans l’application |
| --- | ---: | --- | --- |
| 1280 × 650 | 486 | 141 / 141 / 74 | 141 / 141 / 74 |
| 1366 × 768 | 519 | 155 / 155 / 80 | 155 / 155 / 80 |
| 1440 × 900 | 547 | 182 / 182 / 88 | 182 / 182 / 88 |
| 1920 × 1080 | 670 | 211 / 211 / 102 | 211 / 211 / 102 |
| 960 × 768 | 480 | 148 / 148 / 77 | 148 / 148 / 77 |
| 800 × 720 | 408 | 168 / 147 / 75 | 168 / 147 / 75 |
| 390 × 844 | 360 | 158 / 158 / 80 | 158 / 158 / 80 |

Les deux cartes, le filet et le bandeau reprennent les proportions, typographies Inter, icônes, aplats translucides et accents dorés de B2. Un contrôle natif unique couvre chaque entrée. La comparaison côte à côte a conduit à corriger la hauteur de ligne à 800 et 960 px, la position verticale à 650 px de haut et plusieurs cadrages étroits. Le bas de page reste libre. Les commandes du prototype et les données simulées sont absentes du produit.

Le menu connecté emploie une icône de personne et le nom public. La maquette prêtait au compte un portrait de champion. Sans avatar défini par le joueur, un portrait arbitraire aurait pu faire croire à une préférence enregistrée. Le focus clavier a un contour doré. Sur mobile le livre garde un nom accessible, les titres restent visibles et l’image occupe le haut de la page.

## Parcours et état

- **Live draft** ouvre une fenêtre pour les invités. Entrée valide un pseudonyme non vide après retrait des espaces, Échap annule. Le nom reste en mémoire dans le parcours courant. Un compte prêt crée directement la Room. Le lobby reste le lieu du choix du mode.
- **Invitation** propose le nom, la connexion ou le retour à l’accueil. Aucun nom de Room inventé avant validation du lien. L’adresse et le fragment restent disponibles pendant la connexion. App conserve sa priorité de reconnexion, la tentative automatique unique pour un compte prêt, la reprise après onboarding, le nouvel essai manuel et la gestion de l’expiration.
- **Draft analysis** est un lien direct vers `/analysis`. Aucun nom, compte ou chargement d’illustration requis.
- **Library** conserve la route `/library`. Un invité reçoit une explication dans la fenêtre d’authentification existante. La connexion reprend la destination. Une invitation collaborative exige toujours une confirmation. La démo locale sans Supabase conserve sa bibliothèque fictive.
- **Compte** donne accès à My profile, Account settings et Sign out. Vérification, inscription et récupération gardent les écrans UX-3B. Le guide s’ouvre séparément. Sa première capture et les phrases d’entrée ont été actualisées.
- **État technique**. L’ancien « Not connected » décrivait l’absence de Room. La synchronisation et les détails du snapshot restent dans les espaces auxquels ils s’appliquent. Les erreurs, les comptes à compléter et la mention de démo locale restent visibles dans leur contexte.

## Chargement des images

Les 18 illustrations classiques représentent 1 663 616 octets dans le dépôt. Les neuf premières proviennent de la maquette, les neuf suivantes du miroir Data Dragon déjà référencé par le projet. Voir [sources et attribution Riot Games](../ASSETS.md). Les portraits carrés du catalogue n’offraient pas la définition nécessaire.

[`homeArt.ts`](../../src/pages/homeArt.ts) choisit le groupe par jour UTC modulo six au montage. Un retour ou un rafraîchissement au cours de la même journée donne le même groupe. Le passage de minuit ne déclenche rien sur une page ouverte. Le résultat dépend de l’heure de l’appareil. Aucun stockage, minuteur quotidien, paramètre d’URL ou sélecteur de démonstration.

Vite inscrit les URL versionnées dans le JavaScript. Les WebP sont des fichiers distincts. Live draft est prioritaire. Deux images à faible priorité anticipent les autres entrées, sauf sur le parcours d’invitation qui n’affiche que Live draft. Le menu fonctionne pendant le chargement. Un dégradé reste visible si le premier fichier échoue. Un autre fichier indisponible laisse en place l’image courante. Le navigateur applique un recadrage par champion sur écran étroit.

Le pointeur attend 120 ms, le focus clavier agit immédiatement et le fondu dure 520 ms. Sortir du menu annule le délai éventuel et garde l’image affichée. La réduction des animations supprime les transitions. Un seul toucher active la destination.

**Mesure locale** sur le build Vite de production, Chromium, premier groupe et cache vide. Trois réponses image de 97 428, 83 570 et 74 246 octets, soit 255 244 octets. Sur le build local sans Supabase, ces images font partie des 451 779 octets de ressources annexes observées à froid avec Resource Timing (somme des `encodedBodySize`, hors document HTML). Après rechargement, les trois réponses image ont été revalidées sans retransfert des fichiers. Selon le trio, le poids des images varie de 255 à 321 ko hors en-têtes. La galerie de documentation ne fait pas partie du build. Le débit réel et la politique de revalidation dépendent du réseau et du CDN.

## Vocabulaire et actions

| Espace | Décision et portée |
| --- | --- |
| Accueil | Live draft et Draft analysis décrivent les deux outils. Create room et Open analysis annoncent les actions. Library décrit l’espace de préparation. |
| Lobby et Draft board | Join room rejoint une session. Start draft commence la sélection. Reset draft efface picks et bans dans le mode courant. Back to lobby remet tout le groupe en préparation et efface aussi l’historique partagé. Leave room ne concerne que la personne qui quitte. Les confirmations existantes restent en place. |
| Analyse | Draft analysis remplace Analyze composition dans le titre et l’onglet. Les mentions de lineup désignant des champions deviennent composition, y compris les détails, le décompte et l’explication de la présélection. Analyze et Find best compositions restent les opérations de calcul. |
| Import et profils | Import team concerne un groupe de joueurs. Import player concerne un poste. My profile concerne le compte. Les profils de scouting et profils liés gardent leurs différences de propriétaire et de permissions. |
| Pools | Un pool appartient au joueur pour un rôle. Les candidats sont explicites, les suggestions sont automatiques et le pick est la sélection. Save pool reste une écriture personnelle explicite. |
| Personnes et messages | Les Rooms ont des participants, dont les observateurs. Les bibliothèques partagées ont des membres. Les messages de compte, refus, lien expiré et reprise conservent les distinctions du service. Les clés internes, routes et contrats n’ont pas été renommés. |

Dans l’analyse, le nom d’un joueur importé ouvre un petit menu ancré, avec le rôle courant et le rang connu, puis les deux actions illustrées **Import player** et **Clear role**. Le bouton `+` reste l’entrée du catalogue. Clear role vide le poste dans la copie locale, y compris ses candidats et son pick, et reste annulable. Aucun point médian et aucune écriture dans la fiche source.

Deux nuances restent à arbitrer si elles posent problème en pratique. « Team » désigne aussi le camp dans les scores de Room, même si l’indice dépend des champions. « Drafts » désigne des scénarios dans Favorable drafts, même quand le calcul ne simule pas une chronologie de sélection. Ces libellés familiers restent en place. Ajouter « New draft » aux commandes existantes laisserait ambigu le sort de l’historique.

## Vérifications et limites

- TypeScript, build Vite, 350 tests Vitest et 86 tests Python. Les avertissements habituels du bundle OpenCV concernent les dépendances Node du module de reconnaissance.
- Playwright couvre notamment les sept tailles, le clavier, le toucher émulé, la rotation UTC, les requêtes image, les échecs de chargement, les parcours invité et compte, les invitations, les retours navigateur et les interactions du menu joueur. Les résultats de la suite complète sont consignés dans les contrôles de la PR.
- Vérifications visuelles Chromium sur la maquette, l’application et les cadrages des six trios. Comptes, Rooms et espaces de test isolés. Pas d’envoi réel de courriel, de modification de compte personnel ou d’écriture sur Supabase de production. Safari et Firefox, appareils physiques et lecteurs d’écran restent à vérifier. Les écarts de rendu des polices et du flou sont possibles.
- Pour la revue, comparer en priorité la lisibilité sur le client côte à côte, le premier geste invité et les deux actions du menu joueur. Aucun arbitrage bloquant identifié.

## Pistes UX-6, sans implémentation

| Observation | Proposition | Priorité |
| --- | --- | --- |
| [Search](../../src/components/Champions.tsx) est déjà partagé par les Rooms et l’éditeur de Library. [Catalogue](../../src/components/analysis/Catalogue.tsx) possède une barre de filtres, un tri, une sélection temporaire et un bouton Apply propres à l’analyse. Les bordures, tailles des portraits et états choisis divergent. | Partager en premier le portrait, les états sélectionné et indisponible, le champ de recherche, les filtres par rôle et les icônes de tri. Tester un pool long à 800 px. | Fort bénéfice, effort modéré |
| Les infobulles de score de la Room affichent des confrontations. Les en-têtes d’analyse donnent une définition. Certains contrôles secondaires n’ont qu’un titre natif. | Harmoniser le délai, le placement, le focus, le toucher et Échap. Garder des contenus et largeurs adaptés aux deux usages. | Fort bénéfice, effort modéré |
| Menus ancrés, fenêtres natives et panneaux avec fond assombri ne restituent pas toujours le focus de la même façon. | Vérifier le retour au déclencheur, le clic extérieur et la navigation clavier. Réutiliser le petit menu uniquement pour les listes courtes d’actions. | Fort bénéfice, effort faible |
| L’or, les textes secondaires et l’épaisseur des traits varient légèrement. Inter embarquée et polices système coexistent. | Définir une palette commune pour les contrôles, quelques tailles de texte et un jeu réduit de pictogrammes. Maintenir les couleurs sémantiques des équipes et des scores. | Effort faible |
| Les choix d’une Room modifient un état partagé soumis à permissions. L’analyse groupe des changements locaux. Library et My profile enregistrent des données durables. | Conserver ces cycles d’application et d’annulation distincts, ainsi que les différences entre un rôle personnel facultatif et une fiche de scouting. | Limite fonctionnelle à préserver |
