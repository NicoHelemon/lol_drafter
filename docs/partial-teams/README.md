# UX-3C — Scouting progressif

Base `05486b3` (PR #14). La 031 est en production. La [032](../../supabase/migrations/202612190032_partial_team_rosters.sql) a été exécutée uniquement sur PostgreSQL local avec PGlite. La preview Netlify utilise la base du site. Avant 032, utiliser le mode démo local pour tester les écritures partielles. Ne pas utiliser un compte réel pour tester une suppression.

## Parcours de revue

1. Dans Library, créer une équipe nommée sans joueur. La retrouver dans Teams, puis lui affecter une fiche existante ou en créer une depuis un rôle secondaire. Retirer un joueur et annuler pour retrouver l’affectation sauvegardée.
2. Consulter les cinq rôles dans le sélecteur. Une équipe vide reste visible et désactivée. Dès la première fiche, même sans champions, l’import devient possible.
3. En lobby Open ou Tournament, préparer deux postes puis importer une équipe partielle. Chaque vacance efface le profil et le pool manuel précédents. Un humain allié assis sur une vacance conserve toute sa présence, dont rôle, pool temporaire et rang. Un profil affecté remplace l’humain, qui devient observateur avec son identité et son rang. Le profil affiche son propre rang et le pool du poste. Le nom précédé de « From » indique la provenance. Ranked interdit toujours la préparation adverse.
4. Dans Analysis, importer successivement deux équipes du même côté. Les cinq postes sont reconstruits sans toucher aux bans ni à l’autre équipe. Une vacance retrouve son état vierge, sans pool activé. Les distributions et validations habituelles s’appliquent. Une fiche sans champion conserve son identité et l’indication de pool incomplet.
5. Supprimer un joueur de plusieurs équipes. Vérifier les noms, annuler, puis confirmer. Les équipes restent dans la bibliothèque, les postes sont libres et les copies déjà importées restent autonomes.

### Captures locales avec données fictives

[Grille mobile](teams390.webp) et [sélecteur](import.webp). La démo locale d’Analysis ne charge pas les statistiques hébergées.

![Bibliothèque de zéro à cinq joueurs](teams1366.webp)
![Équipe partielle](editor.webp)
![Confirmation de suppression](delete.webp)
![Lobby Tournament après import adverse](lobby.webp)
![Analysis après import allié](analysis.webp)

## Migration et sécurité

- Aucun changement des tables personnelles, des règles de scoring, des règles RLS ou des migrations antérieures. Le JSONB conserve exactement Top, Jungle, Mid, ADC et Support. Le CHECK valide les UUID canoniques distincts ou les valeurs JSON null. Le contrôle initial refuse une référence orpheline ou étrangère et annule la transaction. Les lignes conformes restent intactes. Les écritures clientes directes restent interdites.
- `save_scout_team` conserve sa signature, vérifie l’appartenance des fiches et la version sous le verrou transactionnel existant de la bibliothèque. Le rôle principal obligatoire de la fiche reste indépendant du poste et du rôle facultatif du compte.
- `delete_scout_player` compare la version du joueur et la carte exacte des identifiants et versions des équipes annoncées. Sous le même verrou, une seule transaction libère les postes, incrémente chaque version concernée une fois, actualise la date et supprime le joueur. L’ancienne RPC `delete_scout_entry` reste restrictive pour les suppressions sans cette confirmation. Un conflit conserve le brouillon jusqu’au rechargement volontaire. En démo, une écriture localStorage unique suit les mêmes contrôles, sérialisés entre onglets quand Web Locks est disponible.
- `import_scouting` accepte un dernier argument facultatif `expected_team_version`, contrôle la version et refuse les équipes vides. La fonction de 030 renommée `apply_scouting_snapshot` devient interne. Elle relit les fiches courantes sous verrou, vérifie hôte, phase, mode et version de Room, puis publie une mise à jour unique. Les protections de 030 et `snapshot_room_rank` de 031 restent actives. Aucun appel de sauvegarde personnelle. Dans Analysis une relecture vérifie la version et récupère les pools actuels avant la copie locale. Une modification de fiche seule ne change pas la version de l’équipe.
- Les droits d’exécution des nouvelles RPC d’écriture sont limités à authenticated avec contrôle applicatif du compte. Le contrôle d’intégrité des références passe par les RPC. Une écriture SQL administrative directe doit respecter les mêmes invariants.

## Compatibilité et ordre proposé après accord

| Situation | Effet |
| --- | --- |
| Nouveau client et équipes complètes | Même structure, même poste et même pool. Aucun remplissage à effectuer. |
| Nouveau client avant 032 | Les équipes complètes restent utilisables. Si PostgREST ne trouve pas la nouvelle signature (PGRST202), seul un import complet réessaie avec l’ancienne, sans contrôle atomique de version d’équipe. Les sauvegardes partielles et suppressions de joueurs affectés échouent avec une explication. |
| Ancien client après 032 | Imports complets et individuels compatibles. Les anciens brouillons ne peuvent rétablir un joueur supprimé grâce aux versions et au contrôle des références. |
| Ancien client lisant une équipe partielle | Test Chromium sur 05486b3 en démo avec trois joueurs. Pas de plantage observé, mais « Missing player » et libellé de cinq joueurs trompeurs. Sauvegarde bloquée tant que les cinq postes ne sont pas remplis. Une équipe complétée peut être sauvée si la version est actuelle. |
| Ancien client important une équipe partielle | Analysis rejette la configuration. La nouvelle RPC Room exige explicitement la version pour toute équipe partielle. L’ancienne démo hors Supabase ne bénéficie pas de cette protection et peut vider les postes. |
| Onglets anciens ou retour arrière | Demander le rechargement des sessions. Après création de rosters partiels, garder 032, éviter un retour durable à l’ancien client et privilégier un correctif frontend. Un retour temporaire dégrade les parcours ci-dessus. Ne jamais supprimer les équipes pour rétablir la compatibilité. |

Après validation, vérifier la sauvegarde, les permissions, la présence des protections 030/031 et les références existantes. Appliquer uniquement 032 en période calme. Vérifier le rechargement du schéma PostgREST, les privilèges et les imports avec un compte de test sur la preview. Publier ensuite le frontend et faire actualiser les onglets avant de commencer le scouting. Vérifier à deux sessions la diffusion de la Room, les conflits, Save pool et le passage en Ranked. Aucune de ces opérations distantes n’a été effectuée ici.

## Couverture et limites

[PostgreSQL](../../tests/scouting.test.ts) et [comptes](../../tests/accounts-members.test.ts) exécutent les migrations avec Auth simulée. Passage 031 vers 032 avec équipe complète, refus de clés absentes, doublons, références inconnues et privées, versions périmées, suppression multi-équipe, import avec comptes classé et non classé et invité, remplacement et sauvegarde personnelle explicite. Les conflits sont reproduits par des versions successives. La concurrence réseau réelle et le cache PostgREST hébergé restent à vérifier.

[Library](../../tests/browser/library.spec.ts) utilise la démo. [Analysis](../../tests/browser/analysis.spec.ts) simule les réponses Supabase. Inspection locale Chromium à 1366 × 768, 1440 × 900, 1920 × 1080, 960 × 680 et 390 × 844. Les captures ne prouvent pas une exécution sur mobile physique.

## Préparation UX-3D

Introduire une bibliothèque identifiée, convertir chaque espace privé en bibliothèque avec son propriétaire, puis ajouter adhésions et invitations révocables à durée limitée. Owner gère membres et invitations, Member consulte et modifie selon les droits accordés. Contrôler les droits côté serveur et l’appartenance des références à la même bibliothèque. Sérialiser les mutations liées par bibliothèque. Le partage volontaire des comptes nécessitera un type de référence explicite et des autorisations séparées.

Pour l’édition, prévoir un bail par bibliothèque, type de fiche et identifiant, avec détenteur, jeton de session et échéance serveur. Acquisition atomique, renouvellement pendant l’édition, libération à la fermeture et expiration automatique en cas de déconnexion. Afficher le détenteur aux autres membres et conserver la consultation et l’import de la dernière version enregistrée sans bail. Les baux joueur et équipe restent indépendants. Contrôler les versions même avec un bail, notamment après expiration ou suppression d’un joueur référencé. Rien de collaboratif n’est activé dans cette branche.
