# Passation Supabase — occupant unique par poste

> **Instruction d’intervention historique du lot 030, pas une demande à rejouer.**
> Le code décrit désormais cette convention ; le présent fichier conserve le
> protocole de migration. Vérifier le schéma distant avant toute intervention.
> Point d’entrée : [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

- Dépôt : `NicoHelemon/lol_drafter`
- Branche : `feat/seat-occupants-navigation`
- Projet : `zsmpdkjfjqgtjinzoexv`

Récupérer cette branche et appliquer **uniquement**
`supabase/migrations/202612160030_single_seat_occupants.sql`.
Les migrations 028 et 029 sont déjà appliquées. Vérifier avant intervention les
fonctions en place et l'absence de la nouvelle convention. Si la migration est
déjà appliquée, comparer les définitions et ne pas la rejouer inutilement.
Ne jamais afficher les jetons ni les clés.

La migration remplace trois fonctions : `apply_personal_pools`,
`guard_room_lineups`, `import_scouting`. Les signatures des RPC ne changent pas.
Un import allié déplace les occupants réels concernés dans les observateurs,
sans modifier l'hôte. Rejoindre un poste importé retire son profil et charge le
pool personnel du rôle, vide sans pool enregistré. Les imports restent réservés
à l'hôte dans le lobby ; les consentements entre occupants réels restent actifs.

La migration adapte également les rooms existantes ayant les deux types
d'occupants sur un même poste : le profil importé est conservé, la personne
passe observateur. Picks, bans, pools importés, comptes et statistiques sont
conservés. L'historique Undo/Redo lié aux rôles concernés est réinitialisé par le
déclencheur existant. Cette adaptation est transactionnelle ; deux gardes sont
suspendus sous verrou de table pendant l'opération, puis réactivés avant COMMIT.

Vérifier les trois fonctions, les permissions et les deux déclencheurs
`aaa_load_personal_pools` et `aab_guard_room_lineups`, ainsi que la réactivation
de `guard_live_roles`. Aucun accès direct aux fonctions internes pour les
utilisateurs ; `import_scouting` reste exécutable par `authenticated` seulement.
Si possible, tester dans une transaction annulée : import sur poste occupé,
reprise par un participant non-hôte, pool vide d'un invité, import d'équipe,
refus d'import hors lobby et refus de vol d'un poste occupé par une personne.

Retourner un bref bilan. **Aucun merge, push main ou déploiement Netlify** :
le chat d'origine fera la mise en ligne après confirmation de cette étape.
