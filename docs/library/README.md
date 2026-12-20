# Library — UX-3A

Depuis l'accueil, **Library** ouvre `/library` avec la session existante. My library reste privée. Voir [UX-3D](../shared-libraries/README.md) pour les espaces partagés. Depuis un import, **Open library** ouvre le même espace dans la page active. **Back to import** recharge les choix et garde la recherche. La Room reste connectée et la simulation d’Analysis reste montée. Seul le choix explicite d’une entrée déclenche l’import.

## Repères pour la revue

- **Players** permet de comparer le rôle principal, le rang et le pool principal. La recherche porte aussi sur les équipes. Les filtres se combinent. Les compteurs de débordement donnent accès aux autres portraits ou appartenances. Les filtres et la position dans la liste sont locaux à la visite.
- **Teams** montre le pool du poste attribué, y compris quand le joueur a un autre rôle principal. Modifier un joueur actualise toutes les équipes qui le référencent. Un import déjà réalisé reste une copie indépendante.
- **Édition**. Les cinq postes restent visibles ensemble. Le catalogue de Compact démarre sur le rôle choisi. Un second clic sur ce filtre donne accès aux champions atypiques. La sauvegarde est explicite. Sur une fenêtre étroite, la sélection du poste amène au catalogue ou au sélecteur sous les cinq lignes.
- **Création depuis une équipe**. Rechercher un joueur, puis choisir une suggestion ou créer une fiche préremplie. L’enregistrement du joueur l’affecte au poste courant. Il reste dans la bibliothèque même en cas d’abandon de l’équipe. Avec [UX-3C](../partial-teams/README.md), un nom suffit et les postes peuvent rester vacants. Supprimer l’équipe conserve ses joueurs.
- **Sécurité des modifications**. Annulation, sortie et retour navigateur protègent les modifications locales. Une erreur de version conserve le formulaire. Relever les changements à reporter avant de recharger la version du serveur. Aucun brouillon durable après rechargement.

### Architecture

[ScoutingLibrary](../../src/components/ScoutingLibrary.tsx) pilote la navigation, le brouillon parent et l’éventuel joueur en cours de création. [Directory](../../src/components/library/Directory.tsx) garde son état pendant l’édition. [Editors](../../src/components/library/Editors.tsx) réutilise le catalogue et [PlayerSearch](../../src/components/PlayerSearch.tsx). Les [aperçus](../../src/components/library/Preview.tsx), [index, filtres et tris](../../src/components/library/model.ts) et le [sélecteur d’import](../../src/components/library/ImportPicker.tsx) sont partagés. Le chargement reste celui de [scouting.ts](../../src/lib/scouting.ts). Pas de migration, de modification des RPC ou de synchronisation automatique des copies.

La liste est rendue en entier pour les volumes visés. Sur petit écran, les lignes se réorganisent et affichent moins de portraits. Une bibliothèque beaucoup plus grande nécessiterait de mesurer le coût du rendu et les limites de lecture Supabase avant de choisir une pagination.

## Galerie

Captures Chromium locales sur données fictives, y compris les statistiques du catalogue de démonstration. Les images s’ouvrent en taille réelle.

### Premier accès
![Bibliothèque vide](empty.webp)

### Cent joueurs et vingt équipes
![Liste à 1366 pixels](players1366.webp)
![Recherche et rôle combinés](filter.webp)
![Équipes à 1440 pixels](teams1440.webp)

### Édition d’un joueur
![Catalogue complet, filtre désactivé](editor.webp)
![Pool de 42 champions](large.webp)

### Préparation d’une équipe et import
![Sélection par poste](roster.webp)
![Création depuis le poste Jungle](context.webp)
![Import adverse en Tournament](import.webp)

### Formats complémentaires
![Liste à 1920 pixels](players1920.webp)
![Grand pool à 800 pixels](large800.webp)
![Liste mobile](players390.webp)
![Équipe mobile](roster390.webp)

## Validation et limites

- Revue Chromium de la liste en 1280 × 650, 1366 × 768, 1440 × 900, 1920 × 1080, 960 × 768, 800 × 720 et 390 × 844. Contrôle de la largeur des conteneurs, des noms longs, des débordements et de la densité des cartes. Ajustements du catalogue peu rempli et de l’accès aux sélecteurs sur mobile.
- [Scouting](../../tests/browser/scouting.spec.ts) et [Library](../../tests/browser/library.spec.ts) couvrent la consultation de 0, 5, 30 et 100 joueurs, les tris, les filtres, l’édition des cinq pools, l’abandon, les références multiples, la suppression, le conflit simulé et le retour au bon endroit dans la liste.
- Le parcours Tournament crée les cinq joueurs depuis l’équipe, modifie le Top, retrouve l’équipe dans le sélecteur, puis retire un champion de la copie en Room. [Analysis](../../tests/browser/analysis.spec.ts) vérifie séparément le retour au sélecteur, l’import d’une équipe fictive et les modifications locales. Les deux tests utilisent des jeux de données distincts.
- Tests locaux en mode démo ou avec réponses Supabase simulées. À vérifier avec un compte de test dédié sur la preview, le cycle connecté complet avec le même effectif en Room et Analysis, la concurrence entre deux sessions réelles et le confort tactile sur appareil physique. Ne pas utiliser les données personnelles de joueurs pour ces essais.

## Dépendances identifiées lors de UX-3A (historique)

| Sujet | Évolution à prévoir |
| --- | --- |
| Rôle principal personnel | Les cinq pools de `user_profiles` ne désignent pas de rôle principal. Ajouter un champ facultatif validé, le retourner à la lecture et adapter la sauvegarde et l’onboarding. Laisser les comptes existants sans préférence. Un profil personnel et un joueur de scouting ont des identités indépendantes. |
| My profile et Account settings | Séparer les vues de pools et les commandes d’authentification en gardant la même session, le flux d’accès par invitation et la protection des changements. Une séparation visuelle seule ne demande pas de migration. |
| Équipes incomplètes | La migration 028, le type du roster, la validation et les deux imports supposent cinq références distinctes. Choisir une représentation des postes vacants et décider si l’import les préserve, les vide ou les rend anonymes. Maintenir unicité et protection contre la suppression pour les postes occupés. |
| Bibliothèques collaboratives | Créer des bibliothèques et des adhésions, rattacher les entrées existantes à une bibliothèque privée par propriétaire. Décider qui invite, révoque ou transfère la propriété et interdire les références entre bibliothèques. |
| Permissions Supabase | Revoir ensemble les politiques RLS, les vérifications de propriétaire des RPC de lecture, d’écriture et d’import et le verrou par propriétaire. Distinguer lecture, édition et administration. Être hôte d’une Room ne donne aucun droit sur la bibliothèque source. |
| Concurrence | Conserver la vérification de version à l’écriture. Étendre le verrou au périmètre partagé, vérifier les références dans la transaction et proposer une comparaison du brouillon avec la dernière version en cas de conflit. Tester deux éditeurs et une suppression simultanée. |
| Sélecteur de bibliothèque | Introduire la bibliothèque active dans le sélecteur commun, puis transmettre son identifiant à la couche de données. Réinitialiser les résultats au changement de source et revérifier les droits au moment de l’import. Garder les copies locales indépendantes. |
