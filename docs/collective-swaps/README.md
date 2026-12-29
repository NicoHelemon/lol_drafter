# Suggested swaps en Room, actions et consentement

La [recette historique de la PR #32](../projected-swaps/README.md) fournit les compositions A à H. La [méthode statistique](../statistics/SUGGESTED_SWAPS.md) reste inchangée. Cette étape rend chaque permutation exécutable en une fois.

## Revue visuelle

| Écran | Captures |
|---|---|
| 1 366 × 768 | [Infobulle du cycle](E-tip.webp), [liste courte](E-short.webp), [liste complète](E-all.webp), [camps inversés](G-1366-red-short.webp) |
| 1 366 × 768, trois sessions | [Duo à 0/2](E-02.webp), [après le premier accord](E-12.webp), [cycle à 1/3](E-13.webp) |
| 1 920 × 1 080 | [Ouverture sur les ennemis](G-1920-short.webp), [duo allié](G-1920-ally.webp) |
| 390 × 844 | [Panneau](H-390-short.webp), [confirmation avant l’écriture](H-390-confirm.webp) |

![Les deux propositions alliées du cas E par gain décroissant](E-short.webp)

![Le Top propose un cycle et le Mid voit sa propre ligne surlignée](E-13.webp)

## Recette

Chromium, Open, instantané du 18 décembre 2026, catalogue et calibration associés. Le vrai worker lit l’artefact compact. Les trois sessions isolées utilisent trois connexions PostgreSQL locales avec des identités de test. Le transport HTTP et l’authentification sont simulés. Une relecture de la Room après signal de reconnexion permet de vérifier la convergence sans utiliser le Realtime hébergé. Le délai constaté en local ne mesure donc pas la latence Supabase.

| Cas | Résultat |
|---|---|
| A | +0.014 seul. Aucune flèche ni commande. |
| B et C | [Titre unique](B-short.webp) pour le duo B. Deux onglets disponibles en C. Aucun déplacement des portraits à l’ouverture. |
| D | Un seul titulaire, auteur concerné. Le cycle à trois passe directement de −0.28 à −0.20 sur la barre. |
| E | +0.156, +0.117, puis +0.115 dans la liste complète. Nico au Top propose le duo Jungle et Mid. Alex accepte, Léa refuse, les picks restent identiques. Le cycle proposé au clavier démarre à 1/3. Deux réponses simultanées donnent une application, une entrée Undo et une barre à 0.00 dans les trois sessions (+0.001 à trois décimales). |
| F | +0.201 seul en vue courte. [Les trois choix](F-all.webp) incluent +0.062 et +0.017. |
| G | Les ennemis s’ouvrent en premier, −0.206 puis −0.169. Duo allié à +0.185. Même ordre avec les côtés de carte inversés. |
| H | Ouverture alliée. Les ennemis proposent −0.469, −0.398 et −0.208, puis 19 options au total. [La ligne à −0.261](H-cycles.webp) échange Sylas et Brand ainsi que Vladimir et Swain. Barre de +0.10 à −0.16, Undo et Redo en bloc. À 390 px la version de la Room reste inchangée avant confirmation. |
| [Partielle](P1-short.webp) | Ambessa Top et Sylas Mid. La barre passe de −0.02 à +0.03 après permutation. |

Les [tests du domaine](../../tests/suggested-swaps.test.ts), [tests navigateur](../../tests/browser/suggested-swaps.spec.ts), [sessions multiples](../../tests/browser/responsive-room.spec.ts) et [tests SQL](../../tests/accounts-members.test.ts) couvrent aussi le seuil brut, le focus, la lecture seule, une modification sous le pointeur, les conflits, les refus et l’expiration. Le guide explique les nouvelles actions. Le clip historique du duo montre encore l’ancienne présentation de l’infobulle.

## Migration 035

[SQL transactionnel](../../supabase/migrations/202612290035_collective_swaps.sql), validé avec les migrations précédentes dans PGlite et PostgreSQL local. Aucune application distante pendant cette revue.

- Les demandes sont stockées dans `rooms.suggested_swaps`, hors de l’état éditable. Les Rooms existantes démarrent avec une liste vide. La synchronisation utilise le canal de la Room. Un changement d’état ou d’hôte invalide toutes les propositions, y compris les demandes disjointes quand l’une modifie la draft.
- `propose_suggested_swap` verrouille la Room et contrôle la version, les droits, la phase, les picks, les rôles, les destinations et les réservations manuelles ou collectives. La base déduit les titulaires des seuls postes alliés déplacés. L’auteur donne son propre accord s’il en fait partie. Les postes libres et les ennemis ne votent pas.
- `respond_suggested_swap` utilise un identifiant immuable et le verrou de la Room. Deux personnes peuvent ainsi répondre à partir du même compteur. Chacune ne peut voter que pour elle-même. L’auteur peut annuler. Les cinq secondes sont communes, sans prolongation. À expiration les sièges sont libres immédiatement. Les entrées expirées disparaissent au prochain traitement des demandes ou changement d’état, sans tâche planifiée.
- À l’unanimité, la base revalide les destinations, les titulaires et les choix guidés. Une autorisation transitoire dans la table privée `draft_timelines` porte sur la liste exacte des picks approuvés. Les contrôles de propriété et de transfert conservent leurs règles pour les commandes ordinaires. L’application complète, l’historique et la remise à zéro de Redo partagent une transaction. L’annulation par l’hôte restaure la position précédente en bloc.
- PostgreSQL contrôle la légalité de la permutation et les accords. L’estimation reste calculée dans le navigateur. Chaque destinataire retrouve la même proposition, la même méthode et les deux valeurs dans ses propres résultats avant de pouvoir accepter. La base ne reproduit pas le moteur statistique.

### Déploiement après validation

Appliquer 035 avant de publier le nouveau client. Vérifier les droits d’exécution des deux RPC, le rechargement de PostgREST et la réception des demandes sur deux navigateurs connectés à Supabase. Avant 035, la preview permet l’inspection des suggestions. Une tentative d’action en Room distante signale la mise à jour nécessaire et laisse les picks intacts.

Les anciennes sessions peuvent continuer à lire les Rooms mais ne présentent pas le dialogue collectif. Leur demander de recharger la page. Une demande sans réponse expire. En cas de retour à l’ancienne interface, conserver les ajouts SQL et laisser expirer les demandes en cours.
