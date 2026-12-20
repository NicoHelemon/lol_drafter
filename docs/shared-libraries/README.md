# UX-3D — Bibliothèques collaboratives

Branche `feature/shared-libraries`, base `357eb936` (PR #15). La [migration 033](../../supabase/migrations/202612190033_shared_libraries.sql) a été testée en local. La base hébergée reste sur 032. Le site de preview utilise la base du site, donc le client conserve l’expérience privée tant que la nouvelle RPC de liste est absente. Les captures et le test Chromium permettent la revue avant activation. Éviter les écritures sur des comptes réels pendant cette revue.

## Parcours et captures

![Bibliothèque partagée](shared1366.webp)

| Essai | Comportement attendu |
| --- | --- |
| [My library](private.webp), [sélecteur](switch.webp), [création](create.webp) | Cliquer sur le nom, choisir Create library et saisir un nom. Le propriétaire arrive dans une bibliothèque vide. La préférence est locale au compte. Les homonymes sont distingués dans le menu par le début de leur identifiant. |
| [Invitation](invite.webp) et [acceptation](join.webp) | Seul le propriétaire voit le lien actif. Il peut le copier, le révoquer ou le remplacer. Le fragment du lien reste dans l’onglet pendant la connexion, la vérification du code et Set up later. L'adhésion requiert Join library. L’ouverture du lien seule ne donne accès à aucune fiche. |
| [Membres](members.webp) et [suppression](delete.webp) | Owner et Member peuvent créer, éditer, supprimer, copier et importer. Seul Owner administre. Retrait ou transfert invalide aussi le lien. Les autres adhésions demeurent. Le propriétaire doit transférer avant de quitter. La suppression demande le nom et contrôle les nombres de joueurs et d’équipes. |
| [Liste](list.webp), [consultation](locked.webp) et [dernière modification](updated.webp) | Le crayon signale une édition. La consultation reste libre. Edit réserve une fiche partagée existante, sans modifier le parcours privé. Ce choix évite une course réseau à la première frappe et permet de parcourir les pools sans réserver de fiche. Le nom d’auteur et l’heure locale concernent la dernière sauvegarde. Un départ peut rendre l’auteur indisponible. |
| [Copie](copy.webp) | Copy to library copie le dernier état enregistré du joueur avec ses cinq pools, rang et rôle, sous un nouvel identifiant. Le serveur contrôle les deux accès et demande une confirmation distincte en cas d’homonyme. Aucune équipe ni modification ultérieure ne suit. |
| [Import](import.webp) | Le sélecteur commun propose les sources accessibles. Open library permet de compléter une équipe et de reprendre la recherche. Les règles de la Room continuent de s’appliquer, en particulier hôte, lobby, Ranked, version et postes vacants. Les copies dans la Room et Analysis ne suivent pas les modifications de Library. |

Autres formats contrôlés sous Chromium avec données fictives, [1280 × 650](shared1280.webp), [1440 × 900](shared1440.webp), [1920 × 1080](shared1920.webp), [960 × 768](shared960.webp), [800 × 720](shared800.webp) et [390 × 844](shared390.webp).

## Modèle et confidentialité

Le périmètre personnel existe implicitement pour chaque compte vérifié, même vide ou créé ultérieurement. La migration conserve les tables et les valeurs de `owner_id`. Aucun déplacement, initialisation par lot ou changement des identifiants, dates, versions, pools et affectations existantes. Une contrainte impose exactement un rattachement par fiche, personnel par `owner_id` ou partagé par `library_id`. Les politiques RLS et anciennes RPC filtrent déjà sur le propriétaire personnel. La valeur nulle des lignes partagées les exclut même pour le propriétaire du groupe.

Les tables `scout_libraries`, `scout_members` et `scout_leases` ont la RLS active et aucun accès direct pour anon ou authenticated. Les RPC publiques sont réservées à authenticated et vérifient le compte ou l’adhésion. L’aperçu d’une invitation valide ne requiert qu’une session Supabase, avec nom et statut de l’invité. Les membres sont représentés par un identifiant propre à l’adhésion et le pseudonyme public. Aucun email, login, pool personnel ou jeton de bail n’est publié dans la liste. Aucun abonnement Realtime supplémentaire.

- `scout_spaces` liste les espaces partagés accessibles. `scout_manage` crée, renomme, gère les invitations et les membres, transfère ou supprime. Le champ propriétaire unique est distinct de l’adhésion unique du même compte. La suppression administrative du compte propriétaire est bloquée par clé étrangère jusqu’au transfert ou à la suppression volontaire de ses espaces. Le départ d’un membre révoque ses baux et garde les fiches.
- `scout_invitation` contrôle un UUID aléatoire émis côté serveur pour sept jours. Le propriétaire peut relire le lien, donc le jeton reste en base, protégé par les droits de table. Traiter toute URL comme une autorisation à rejoindre. Un lien remplacé, révoqué ou associé à une bibliothèque supprimée donne la même erreur. Les demandes répétées sont idempotentes.
- `scout_snapshot` renvoie une vue cohérente avec membres, droits et éditeurs. L’onglet visible vérifie toutes les cinq secondes et au retour du réseau ou de visibilité. Les fiches ne sont retransmises que si la révision change. À chaque changement de source, la vue est recréée et les réponses tardives sont ignorées. Un retrait détecté ramène à My library. Hors ligne, les données déjà chargées peuvent rester visibles jusqu’au prochain contrôle. Les écritures exigent toujours une autorisation serveur.
- `scout_edit` délivre un ticket aléatoire propre à la fiche, au compte et à la session d’édition. Bail serveur de 90 secondes, renouvellement toutes les 30 secondes sur onglet visible, arrêt après trois minutes sans activité. Fermeture et annulation tentent une libération. L’expiration suffit après incident. Un brouillon reste local lors d’une perte de bail. Resume editing vérifie la disponibilité et la version. En cas de conflit, relever les changements avant de recharger. Une révocation ferme la vue, brouillon compris.
- `scout_write` vérifie appartenance, version, bail et références de la même bibliothèque. Les créations utilisent la version zéro. En édition d’équipe, le sous-éditeur de création garde le bail de l’équipe. Une suppression de joueur contrôle toutes les équipes confirmées, refuse tout bail d’équipe actif concerné, vide les postes et actualise versions et auteurs dans une transaction. Une sauvegarde d’équipe ne modifie aucun joueur.
- `scout_copy` prend les verrous de transaction dans un ordre fixe. `scout_import` reprend la logique 030/032 avec contrôle de la bibliothèque partagée et de la version de l’entrée, puis applique les contrôles de Room. Les anciennes signatures privées restent inchangées. Maintenir les deux chemins d’import ensemble en cas d’évolution des règles. Analysis relit la source avant de copier. Les imports utilisent les données sauvegardées sans exiger de bail.
- `scout_access` reste interne. Les mutations sont brièvement sérialisées par ligne de bibliothèque. Les baux indépendants concernent les minutes d’édition humaine. Seules les sauvegardes sont diffusées.

## Validation et activation proposée

[Tests PostgreSQL](../../tests/scouting.test.ts) sur PGlite avec Auth simulée. Comparaison avant/après 033 de plusieurs comptes et équipes de tailles 0, 1 et 5. Exercices de permissions, restrictions des anciens clients, références étrangères, versions, baux périmés, sessions concurrentes, doublons, transferts, retrait, suppression et imports Tournament et Ranked.

[Test Chromium](../../tests/browser/shared.spec.ts) avec trois contextes isolés reliés au même PostgreSQL local. Auth et transport HTTP simulés, RPC de 033 exécutées avec rôle authenticated. Alice invite Bob, modifie un joueur, Bob observe le verrou et reprend la fiche. Création contextuelle, copie et import dans Analysis. Retrait de Charlie pendant son édition et de Bob après son import. [Accès](../../tests/browser/accounts-auth.spec.ts) vérifie séparément la reprise après connexion ou création de compte et report de l’onboarding. Les tests de conflits reproduisent des ordres concurrents, sans reproduire le débit de connexions PostgreSQL physiques.

Pour reproduire la galerie, utiliser `SHARED_GALLERY=/tmp npx playwright test shared.spec.ts` après installation des dépendances de test et de Chromium.

**Supabase réel.** Seule une lecture de métadonnées a confirmé la présence de la contrainte valid_roster et de delete_scout_player de 032. Aucune écriture distante, création de compte réel ou migration distante pendant UX-3D.

1. Après accord, sauvegarder la cible et tester de préférence sur une base isolée. Contrôler 028 à 032, les clés étrangères, les droits et la conservation des lignes privées. Comparer les enregistrements avant et après sans exporter de données personnelles.
2. Appliquer uniquement 033 en période calme. Les ALTER TABLE prennent des verrous pendant la transaction. Contrôler les privilèges et le cache PostgREST après le rechargement demandé par la migration.
3. Avec des comptes de test autorisés, vérifier les invitations, la visibilité croisée, deux onglets, la veille, la perte réseau, les courses simultanées, les transferts, les imports et la diffusion dans une vraie Room. Tester sur téléphone physique. Vérifier la confirmation par email sur l’infrastructure réelle. La reprise prévue se fait dans l’onglet d’origine.
4. Publier le frontend après ces contrôles et actualiser les anciennes sessions. En cas de retour au frontend précédent, conserver le schéma 033. Les données privées restent accessibles et les espaces partagés restent stockés mais invisibles aux anciens clients. Ne jamais rétablir owner_id NOT NULL ou supprimer les tables après création de données partagées sans plan de préservation.

## UX-3E, diagnostic uniquement

Conserver les cinq rôles et introduire une référence typée par poste, distinguant vacance, fiche de scouting et autorisation personnelle propre à la bibliothèque. Prévoir une autorisation explicite du titulaire, liée à son adhésion, avec projection des seuls champs de jeu choisis. Le compte reste seul à pouvoir modifier son profil. L’adhésion seule ne crée aucun joueur. Éviter toute correspondance automatique par nom.

La révocation et la fin d’adhésion devront retirer immédiatement la projection, libérer les postes concernés, incrémenter les versions et invalider les anciens brouillons, même face à un bail. Les copies déjà importées restent indépendantes. Il faudra décider séparément si une autorisation permet la duplication durable vers une autre bibliothèque. Aucun partage de profil personnel n’est activé ici.
