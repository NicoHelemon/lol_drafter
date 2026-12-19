# My profile, Account settings et première configuration — UX-3B

## Parcours de revue

Sur l’accueil connecté, **My profile** ouvre un éditeur plein écran. Il conserve l’URL et le contexte d’invitation. **Account settings** ouvre une fenêtre distincte pour l’adresse, l’identifiant privé et le mot de passe. Les commandes sont visibles en un clic. Library reste indépendante. La connexion reste facultative pour les invités.

[PersonalProfile](../../src/components/PersonalProfile.tsx) conserve son propre brouillon. [GameProfileEditor](../../src/components/library/Editors.tsx) partage les champs de jeu, les cinq listes et le catalogue avec Library. L’éditeur de scouting exige toujours un rôle principal. Sur le profil personnel, **No preference** ouvre Top sans l’enregistrer. Changer le rôle principal ouvre le pool correspondant. Cliquer sur un autre pool modifie uniquement la sélection d’édition. Le rang est déclaratif et facultatif. Ni le rang ni le rôle principal ne participent à l’attribution des places ou au scoring.

- **Save profile** enregistre le pseudonyme, les préférences et les cinq pools ensemble. En cas de conflit, le brouillon reste visible. **Reload profile** permet de reprendre la version enregistrée après confirmation. Il n’y a pas de fusion automatique.
- **Cancel**, la croix, Échap et le retour navigateur protègent le brouillon. La fenêtre modale rend les commandes extérieures, dont la déconnexion, inaccessibles pendant l’édition. Le navigateur peut afficher sa protection native avant rechargement. Aucun brouillon ne survit à un rechargement confirmé.
- **Set up later** valide le pseudonyme, conserve les préférences et pools déjà enregistrés et termine la configuration. Une confirmation précède l’abandon des autres saisies. Fermer sans valider laisse la configuration inachevée. Le flux de connexion garde la destination Library ou l’invitation en cours.
- Un joueur arrive en observateur. Son rang éventuel est copié à l’entrée, y compris pour l’hôte. Il apparaît près de son nom une fois assis au lobby et dans le titre du nom en draft. Modifier le profil après l’entrée ne change pas cette copie. Reprendre une session existante ne recopie pas le rang. Un départ suivi d’une nouvelle entrée utilise la valeur courante.
- **Save pool** garde sa confirmation. La Room charge les champions du rôle effectivement pris. Les autres modifications restent locales à la Room.

## Migration 031

[202612190031_personal_profile.sql](../../supabase/migrations/202612190031_personal_profile.sql) est préparée dans Git et exécutée uniquement sur PostgreSQL local éphémère via PGlite. Aucune migration hébergée, modification de compte réel ou publication de production pendant UX-3B. La preview utilise la configuration Supabase du site. Elle ne constitue pas une base isolée.

### Contrats

| Élément | Garantie |
| --- | --- |
| `user_profiles.main_role` | Texte nullable, Top, Jungle, Mid, ADC ou Support. Bottom est le libellé d’ADC. Le défaut SQL est null. |
| `user_profiles.rank` | Texte nullable, contrôle par `valid_scout_rank` de 028. Même liste que Library. |
| `save_my_profile(text,jsonb,integer)` | Signature et comportement historiques conservés. Une ancienne application qui écrit le pseudonyme et les pools laisse les nouvelles colonnes intactes. |
| `save_my_player_profile(text,jsonb,integer,text,text)` | Valide les deux préférences, appelle le contrat historique pour les droits, les pools, le verrou et la version, puis écrit les préférences dans la même transaction. Une seule incrémentation. Un null explicite efface la préférence. |
| `save_my_role_pool(text,jsonb,integer)` | Vérifie le compte confirmé, le rôle et le pool. Met à jour un chemin JSON du profil de l’appelant si la version correspond. Préserve le pseudonyme, les quatre autres listes, les préférences et l’onboarding. |
| `snapshot_room_rank` | Déclencheur avant insertion ou mise à jour de l’état. Lit uniquement le rang du nouvel arrivant identifié par `auth.uid()`. Conserve ensuite le rang de l’état précédent. Les anciens participants sans rang sont valides. Aucune lecture générale de profils. |

Les fonctions d’écriture sont réservées à authenticated et contrôlent le compte vérifié. La fonction de déclencheur n’est pas appelable par les clients. La RLS de 018 et les contrats de connexion, de consentement et de chargement des pools restent en place. Le champ optionnel de Room ne transporte ni rôle principal, ni identifiants de connexion, ni pools secondaires. Aucun changement de l’Edge Function de connexion.

### Avant et après activation

1. Avant migration, ouvrir la preview avec un compte de test dédié. Une réponse sans les deux colonnes déclenche une indication de compatibilité. Le pseudonyme et les pools restent enregistrables avec les préférences non renseignées. Si une préférence est demandée et la nouvelle RPC manque, la sauvegarde échoue explicitement, sans écriture partielle ni perte du brouillon. Les badges humains nécessitent le déclencheur. Les imports de scouting restent fonctionnels. Les écritures historiques peuvent atteindre la base partagée.
2. Après accord explicite, vérifier sur une base isolée puis sur la cible les définitions de 018, 020, 028 et 030, les privilèges, les déclencheurs de Room et l’absence de 031. Préparer une sauvegarde selon la procédure du projet. Appliquer uniquement 031 dans sa transaction, idéalement avant le nouveau frontend. Prévoir un bref verrou DDL sur les tables concernées. Aucun remplissage des lignes existantes. Attendre la visibilité des RPC dans le cache PostgREST et recharger la page.
3. Avec deux comptes de test, vérifier les valeurs nulles initiales, la conservation des pools, de l’onboarding et des identifiants, puis l’enregistrement et l’effacement des préférences. Vérifier le refus de lecture par un tiers et d’écriture par un invité, les versions concurrentes et une sauvegarde via l’ancien client. Vérifier les vrais codes email, l’invitation, la présence Realtime, l’hôte observateur, le rang partagé, le changement de rôle et Save pool. Vérifier aussi une Room créée avant 031.
4. Si nécessaire, revenir au frontend précédent en laissant les colonnes et RPC additives. Une suppression des colonnes perdrait les préférences enregistrées. Un retour du frontend seul laisse le déclencheur actif et les copies déjà partagées en Room.

## Validation et limites

[Tests PostgreSQL](../../tests/accounts-members.test.ts) avec schéma Auth simulé, profil fictif préexistant, passage de 030 à 031, validation, RLS, conflits, compatibilité, copie du rang et conservation des champs. [Tests Chromium](../../tests/browser/accounts-auth.spec.ts) sur réponses Supabase simulées, inscription, codes, récupération, anciens comptes, paramètres, reconnexion, invitations, report, Library, édition de 20 et 43 champions, conflit et sauvegarde en Room. Le navigateur et les fonctions SQL sont testés séparément. Pas de validation de bout en bout contre le vrai service Auth, PostgREST, SMTP ou Realtime. Le tactile physique et les gestionnaires de mots de passe restent à vérifier.

Revue locale en 1280 × 650, 1366 × 768, 1440 × 900, 1920 × 1080, 960 × 768, 800 × 720 et 390 × 844. Aucun débordement horizontal mesuré dans les conteneurs de l’éditeur de la galerie. En hauteur réduite, l’espacement des pools est resserré. Pour l’utilisateur classé, les indications HOST et you rejoignent le nom pour laisser le rang lisible avec Save pool.

## Galerie

Captures Chromium avec comptes, champions sélectionnés et statistiques de démonstration. Le statut CHANNEL_ERROR du lobby correspond au transport Realtime absent de cette simulation.

### Ancienne interface et nouvel éditeur
![Avant UX-3B](before.webp)
![Profil personnel](profile1366.webp)
![Sans rôle principal](emptyrole.webp)
![Rang Master choisi dans le brouillon](rank.webp)
![Grand pool de 44 champions](large.webp)

### UX-3B bis — Compte et première configuration

La connexion et l’inscription partagent un sélecteur utilisable avec les flèches du clavier. **Continue as a guest** ferme la fenêtre en conservant une invitation en cours. Depuis la page privée Library, ce choix ramène à l’accueil. Dans **Account settings**, Identity regroupe les informations privées et Security donne accès au changement de mot de passe. Les flux de vérification, de récupération et de configuration initiale conservent leurs contrats.

Captures sur ordinateur et mobile, avec données fictives. Les champs de mot de passe se disposent en colonne sur téléphone. Sur un écran de 320 × 568, l’inscription défile verticalement dans la fenêtre.

![Connexion](signin1366.webp)
![Connexion mobile](signin390.webp)
![Inscription en hauteur réduite](signup1280.webp)
![Inscription mobile](signup390.webp)
![Récupération mobile](recovery390.webp)
![Vérification par code](verify1366.webp)
![Paramètres privés](settings.webp)
![Paramètres sur mobile](settings390.webp)
![Mot de passe](password.webp)
![Première configuration](initial.webp)

### Participants et tailles d’écran
![Lobby mixte](lobby.webp)
![Grande largeur](profile1920.webp)
![Hauteur réduite](profile1280.webp)
![Fenêtre étroite](profile800.webp)
![Mobile](profile390.webp)

## Préparation des phases suivantes

Ces dépendances ne sont pas implémentées dans UX-3B.

| Sujet | Recommandation |
| --- | --- |
| Association consentie | Créer une autorisation par bibliothèque et titulaire, explicite, datée et révocable. Distinguer l’adhésion du consentement de partage. |
| Référence dans une équipe | Conserver une référence typée à une association stable ou à une fiche de scouting. Ne jamais résoudre par pseudonyme. Revoir les contraintes d’unicité et la validation du roster JSON de 028. |
| Lecture limitée | Fournir une projection serveur des seuls champs de jeu autorisés après contrôle de l’adhésion et du consentement. Garder la table personnelle privée et les écritures réservées au propriétaire. |
| Départ | Fermer l’accès immédiatement, invalider les caches et marquer les places concernées comme indisponibles. Ne pas recopier automatiquement le profil privé en scouting. |
| Suppression ou révocation | Révoquer la référence dans la transaction, bloquer les lectures et imports ultérieurs et proposer un remplacement sans révéler les anciennes données. |
| Copies en cours | Résoudre et vérifier les droits au moment de l’import. Conserver des copies autonomes dans la Room et Analysis, sans abonnement aux changements du profil. Expliquer cette durée de vie au moment du consentement. |
| Équipes incomplètes | Distinguer une place vide d’une référence devenue indisponible. Décider si l’import les ignore, les libère ou les anonymise avant de modifier le validateur et les deux parcours d’import. |
