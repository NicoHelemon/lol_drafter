# UX-6C — Interactions et cohérence générale

Branche `experiment/ux6-interaction-polish`, issue de `main` à `5de2a8e` (PR #21). Cette passe conserve le plateau C, le catalogue UX-6B, les permissions, la persistance et les calculs. Aucune migration ni dépendance supplémentaire.

## À essayer en priorité

1. Avec un grand pool, rejoindre la grille depuis `+N` en diagonale, passer de champion en champion, puis cliquer sur le compteur pour épingler la grille. Comparer le ressenti à la souris et au pavé tactile, notamment près du bord inférieur.
2. En draft entre amis, tester la réception d’un échange en pleine consultation du plateau et l’annulation d’un transfert d’hôte. Vérifier que le décompte laisse le temps de comprendre qui déplace quoi.
3. Dans Tournament, ouvrir un import, puis Library, modifier une équipe et appuyer deux fois sur Échap. La seconde pression doit rendre le brouillon intact. Confirmer ensuite son abandon et retrouver la recherche initiale.
4. Sur téléphone, essayer les grands pools, la saisie au clavier virtuel et le premier toucher sur un en-tête triable d’Analysis. Le second toucher trie.

## Inspection en draft

[Séquence de comparaison de quatre champions puis ouverture de la confirmation](inspection.webp). Cette séquence réunit neuf captures successives du navigateur, ralenties à une image par seconde pour la lecture. Les temps de réaction sont à apprécier dans la preview.

![Inspection à côté du pool à 1366 × 768](grid1366.webp)

Les aides natives dépendaient du navigateur et se superposaient parfois à l’inspection. Les commandes optent désormais pour `data-hint` et un seul gestionnaire délégué. Un libellé déjà lisible est généralement omis. Les commandes conservent leur nom accessible. Les définitions de métriques sont aussi disponibles au clavier et au toucher. Les aides courtes attendent 360 ms à la souris, les métriques 320 ms, les inspections 140 ms puis 45 ms pour un passage rapide. Le glisser-déposer interrompt les aides.

Les portraits et les cinq rôles restent alignés. Une case vide indique une absence de pick, N/A une interaction inconnue et le point de couverture une seule direction disponible. Un zéro observé reste numérique. Le format des scores de Room neutralise le zéro négatif. Les mentions de Best fit et de contexte viennent après les valeurs pour stabiliser les lignes pendant la comparaison. Les observateurs peuvent inspecter les portraits sans autorisation de pick.

![Grille resserrée à 800 × 720](grid800.webp)

À 800 px, la première grille de 540 px faisait recouvrir plusieurs candidats par l’inspection. Elle réserve désormais une colonne à la matrice. Les panneaux se repositionnent au défilement, au redimensionnement et lorsque leur contenu change. Sur les écrans trop étroits, l’aide peut recouvrir des voisins. [Inspection en faible hauteur, 1280 × 650](pick1280.webp).

## Pools et panneaux

Le lobby, la draft, Analysis et les aperçus de Library avaient des délais et des fermetures différents. `usePoolExpansion` partage les règles avec `useBoardPopover`. Le survol ouvre en 150 ms avec 230 ms de tolérance à la sortie. Le clic ou le toucher épingle, un second clic sur le compteur ferme. Échap revient au compteur, un clic ailleurs laisse le focus à sa nouvelle cible. Entrée donne accès au contenu. Dans Analysis, un choix permet de continuer dans la grille. En Room, un pick la ferme. Le grand portrait reste réservé au pick, le bouton + aux candidats.

[Lobby et pool](lobby1366.webp) / [Participants](participants.webp) / [Pool au toucher, 390 × 844](mobile390.webp)

![Édition du pool en Analysis](analysis.webp)

## Décisions, navigation et collaboration

Les appels à `confirm` ont été remplacés par des décisions asynchrones nommées. Le navigateur reste responsable de la protection de fermeture ou de rechargement d’onglet. Le dialogue natif stylé bloque l’arrière-plan, commence sur Cancel et restitue le focus. Les fenêtres spécialisées, notamment la suppression d’une bibliothèque par saisie du nom, conservent leurs protections propres. Échap décline ou annule un échange en attente.

![Retour de toute la Room au lobby](confirm.webp)

Quitter concerne son propre départ. Revenir au lobby efface les choix et l’historique partagés et conserve la préparation. Une draft sans choix, étape ni historique revient directement au lobby. Save pool remplace le rôle annoncé. La suppression d’un joueur liste les équipes touchées. Les opérations immédiatement visibles et réversibles restent directes.

![Consentement avec compte à rebours](consent.webp)

Une demande en cours appartient à un seul contexte. Une modification observée de sa version ou de ses droits rend la validation indisponible. Une réponse répétée ou un démontage ne peut valider deux fois. Les écritures gardent leurs vérifications serveur de versions, droits et verrous. Save pool relit la Room et contrôle la version du profil avant l’écriture. La gestion collaborative relit la révision de la bibliothèque. Ces lectures et les RPC distinctes ne forment pas une transaction unique. Un changement dans le très court intervalle reste soumis aux protections existantes du serveur. Une mise à jour sans rapport peut exiger de rouvrir une confirmation par prudence.

Les raccourcis Ctrl ou Cmd + Z, Y et Maj + Z respectent l’historique de l’hôte ou celui de la configuration locale. Les champs de saisie, les fenêtres et les confirmations restent prioritaires, y compris pour le collage d’une capture.

## Attente et reprise

Les succès de copie et de sauvegarde sont temporaires. Les erreurs de saisie restent locales et les erreurs de Room restent consultables en haut, avec fermeture explicite. Les échecs réseau courants suggèrent une reprise. Les changements de pick ne génèrent aucun toast. Les résultats de calcul restent liés à leur configuration. Le délai de préparation est signalé avant la progression. Les transitions de couleur et d’opacité sont courtes, sans déplacement des cibles, et désactivées avec la préférence de réduction des mouvements.

[Conflit de version simulé](error.webp) / [Chargement d’Analysis](loading.webp)

![Définition au-dessus de la métrique, valeur visible](metric.webp)

## Validation et recul

- Manipulation du parcours invité dans Chrome local. Scénarios reproductibles sous Chromium avec données fictives, réponses réseau simulées, plusieurs sessions et PostgreSQL local via PGlite pour la collaboration. La galerie de Room et d’Analysis utilise des profils de démonstration et un instantané statistique du 18 décembre. Le consentement utilise la fixture synthétique. Aucune écriture en production.
- Vérifications de géométrie et d’interactions à 1920 × 1080, 1440 × 900, 1366 × 768, 1280 × 650, 960 × 768 et 800 × 720. Cinq lignes simultanées sur le lobby et le plateau desktop. Pools de 1 à 40 champions, recherche, saisie successive, défilement et passage en paysage. Émulation tactile à 390 × 844 et contrôle du plateau en 844 × 390. Pas d’appareil physique, de clavier logiciel réel, de lecteur d’écran ni de validation Safari ou Firefox.
- Couverture complémentaire dans `champion-catalogue.spec.ts`, `guided-draft.spec.ts`, `library.spec.ts` et `room-data.spec.ts`. Sont notamment vérifiés la place de la grille et de la matrice, les raccourcis derrière une fenêtre, les retours de focus imbriqués et la perte du rôle d’hôte pendant une validation. Contrôles reproductibles avec `npm run build`, `npm test`, `python3 -m unittest discover -s tests/statistics` et `npm run test:e2e`.
- En Open, la séparation du pick et du pool est rapide une fois comprise. Pour un invité, la différence entre les deux gestes reste le premier apprentissage. En Flex, la priorité des consentements et la continuité du panneau Participants aident l’hôte observateur. Pour un capitaine, la recherche conservée entre import et édition évite de refaire le parcours. Le collaborateur peut retrouver un brouillon après annulation.
- La densité desktop paraît aboutie. Les limites les plus sensibles concernent les gestes sans survol, la découverte du double toucher pour trier et la concurrence entre lecture et décision chronométrée. Une prochaine observation avec un groupe réel et des téléphones physiques sera plus instructive qu’une nouvelle passe de couleurs. Un éventuel changement du délai de consentement ou du geste tactile relève d’une décision produit distincte.
