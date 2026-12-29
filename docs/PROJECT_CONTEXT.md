# Draftroom — contexte du projet

Point d’entrée pour reprendre le développement sans l’historique des conversations.
Le [rapport UX-7B](ux7b/README.md) couvre la finalisation du guide à partir de `3a08ea9` (PR #23). Voir aussi les [consignes de maintenance](ui/VISUAL_USER_GUIDE.md).
UX-7A starts from **`fa29a8e`**, after UX-6C (PR #22). See the [guide review and gallery](ux7a/README.md).
Le [rapport UX-6C](ux6c/README.md) décrit les inspections, les confirmations, le clavier et les limites des essais.
Le [rapport UX-6A](ux6a/README.md) présente les bandeaux, la galerie et le diagnostic UX-6B.
Le [rapport UX-6B](ux6b/README.md) décrit le catalogue commun, les choix directs, les permissions et la compatibilité sans migration.
Le [rapport UX-5](home/README.md) documente l’accueil B2, la terminologie et les pistes pour UX-6.
Le [rapport UX-4](compact-analysis/README.md) décrit l’interface d’Analyze composition introduite par la PR #18.
Cette passation ne constitue pas une nouvelle vérification distante du schéma,
de la fraîcheur des statistiques ou du déploiement.

## 1. Vision du produit

Draftroom aide une équipe League of Legends à préparer et suivre ses drafts avec
les interactions statistiques Lolalytics. Interface en anglais ; les scores sont
des **indices comparatifs**, pas des probabilités de victoire.

| Entrée de l’accueil | Usage | Persistance |
| --- | --- | --- |
| Live draft | Create room ouvre la préparation dans le lobby. Un invité saisit son nom à la création, un compte prêt entre directement. | Une Room temporaire sur Supabase peut accueillir plusieurs drafts. |
| Draft analysis (`/analysis`) | Open analysis permet d’évaluer ou de rechercher des compositions sans compte. | Configuration et calcul locaux, indépendants des Rooms et des profils sauvegardés. |
| Library (`/library`) | Préparer joueurs, équipes et pools. La connexion depuis le bandeau reprend la destination demandée. | My library privée et bibliothèques partagées sur invitation. |

[`HomePage`](../src/pages/HomePage.tsx) réutilise l’authentification et la reconnexion d’App.
Les invitations de Room ouvrent un parcours dédié. Les liens de Library gardent
leur confirmation explicite. Les [trois illustrations du jour](../src/pages/homeArt.ts)
sont choisies au montage selon le jour UTC. Aucun réglage ou état partagé.

Un compte réel et son pool personnel ne sont pas un profil de scouting. L’hôte
peut préparer une équipe importée sans que cinq personnes occupent les postes.
Le scouting vise notamment la préparation de rencontres entre équipes connues ;
aucune maîtrise individuelle d’un champion n’est actuellement modélisée.

## 2. Architecture technique

React 19, TypeScript 5.9, Vite 7 ; Node 24/npm 11 et Python 3.12 en CI.
[`package-lock.json`](../package-lock.json) fait foi pour les versions reproductibles.
Netlify sert le build statique ; Supabase fournit Auth, PostgreSQL/RPC, Realtime,
Storage et une Edge Function de connexion par pseudo. Pas de serveur Node permanent.

| Emplacement | Responsabilité |
| --- | --- |
| [`src/App.tsx`](../src/App.tsx), [`src/main.tsx`](../src/main.tsx), [`src/pages/`](../src/pages/) | Entrée, session, navigation, lobby/draft et page d’analyse. |
| [`src/components/`](../src/components/) | Sélecteur de champions, identités/rangs, bibliothèque, cartes et histogramme. |
| [`src/domain/`](../src/domain/) | Types, invariants, candidats, progression, permissions, swaps, scoring et historique. |
| [`src/lib/`](../src/lib/) | Client Supabase, comptes, invitations, RPC des salles et bibliothèque. |
| [`src/data/`](../src/data/) | Catalogue embarqué, démo fictive, validation d’imports et hydratation statistique des Rooms. |
| [`src/analysis/`](../src/analysis/) | Corpus numérique, cache, Worker, simulation, exact, recherche et configuration locale. |
| [`src/vision/`](../src/vision/) | Reconnaissance locale des captures, avec OpenCV/Tesseract. |
| [`scripts/statistics/`](../scripts/statistics/) | Acquisition, calibration, publication, maintenance, compact et benchmarks. |
| [`supabase/`](../supabase/) | Migrations SQL, RLS, fonctions transactionnelles, maintenance et Edge Function. |
| [`tests/`](../tests/), [`benchmarks/`](../benchmarks/) | Tests domaine/PostgreSQL, Python, navigateur et mesures reproductibles. |

### État partagé et sécurité

Une Room contient un état de draft versionné ; les grandes statistiques immuables
restent séparées. Realtime et les lectures de reconnexion ramènent l’état canonique.
Les mutations SQL vérifient droits et versions attendues dans la transaction.
Une réponse statistique tardive ne doit pas écraser une édition/snapshot plus récent.
Les validations TypeScript seules ne font pas autorité pour les permissions.

Les visiteurs peuvent avoir une session Auth anonyme, distincte du rôle SQL `anon`
sans session. L’invitation porte un token dans le fragment URL, avec seulement son
hash dans une table privée. L’invitation survit à l’initialisation/connexion ; un
compte dont le nom est connu rejoint automatiquement. Voir [invitations](ui/INVITATIONS.md)
et App pour le parcours actuel. Les profils personnels restent privés. Seule une projection de jeu est disponible sur consentement avec la 034. Les fiches et équipes sont privées ou limitées aux membres d’une bibliothèque, via RLS et RPC. Importer partage une copie dans la
Room, pas un droit d’édition de la bibliothèque.

### Environnements et livraison

- [`netlify.toml`](../netlify.toml) : build `npm run build`, sortie `dist`, fallback
  SPA et en-têtes. `main` est la branche de production ; les PR permettent une
  preview. Vérifier `/deployment.json` pour identifier la révision réellement servie.
- [CI](../.github/workflows/ci.yml) : Python, tests unitaires/SQL, build et Playwright.
  [Refresh](../.github/workflows/statistics.yml) et
  [backfill compact](../.github/workflows/analysis-artifact.yml) sont indépendants
  du build web. Une actualisation statistique ne nécessite pas de rebuild Netlify.
- Frontend : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, selon
  [`.env.example`](../.env.example), avec une clé publique seulement.
  `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` et éventuellement
  `SUPABASE_SERVICE_ROLE_KEY` restent côté backend, jamais dans le bundle ou les logs.
- Sans configuration Supabase : démo locale fictive des Rooms, sans synchronisation
  entre appareils. L’analyse réelle demande le cache statistique hébergé.
- Une modification d’interface ou de calcul local ne nécessite pas par principe
  un accès administratif Supabase. Il devient nécessaire pour changer SQL/RLS/RPC,
  déployer une fonction ou intervenir sur publication/Storage/maintenance.
- Les variables sauvegardées d’un environnement Codex et celles de l’instance
  active peuvent différer. Vérifier l’accès effectif ; une ancienne erreur de jeton
  n’est pas une propriété permanente du projet. Ne pas transmettre de secret au chat.

**35 migrations** sont présentes, jusqu’à
[`202612290035_collective_swaps.sql`](../supabase/migrations/202612290035_collective_swaps.sql).
028 crée la bibliothèque ; 029 les modes de lobby ; 030 l’occupant unique d’un poste.
031 apporte [le profil personnel, les paramètres du compte et le rang en Room](profile/README.md). Elle a été appliquée et validée sur Supabase en production avant la fusion de la PR #14.
032 apporte [les équipes partielles](partial-teams/README.md). Elle a été appliquée en production avec la PR #15. Sa contrainte et sa RPC de suppression ont été reconfirmées en lecture seule.
033 introduit [les bibliothèques collaboratives](shared-libraries/README.md). Déployée en production avec la PR #16 et reconfirmée en lecture seule.
034 introduit [les profils liés et équipes mixtes](linked-profiles/README.md). Déployée avec UX-3E. UX-4 et UX-5 ne requièrent aucune migration.
035 ajoute les [échanges collectifs](collective-swaps/README.md). Testée localement, en attente de validation avant toute application distante.
Git ne certifie pas leur application distante. Lors des dernières interventions,
le registre standard de migrations était absent : application directe par SQL après
inspection. Sur une base existante, vérifier fonctions/permissions/déclencheurs et
appliquer seulement les évolutions manquantes. **Ne pas rejouer les migrations** :
004 contient une suppression des Rooms. Leur caractère éphémère ne fait pas du
nettoyage une étape automatique de chaque tâche ; comptes, profils et statistiques
sont hors de ce nettoyage.

## 3. Données statistiques

### Acquisition et cohérence

Contexte : **Emerald+, Solo/Duo, Global, 14 jours**. Tous les champions du catalogue
sont demandés dans les cinq rôles, y compris exotiques. Against vient des données
Qwik Build, Synergy de `build-team`. Les vrais **Delta 2 et effectifs** sont conservés,
sans reconstruction depuis les winrates ni filtre général Lane/Games/Pick.
L’accès est non officiel ; provenance et restrictions sont documentées dans
[LIVE_PIPELINE](statistics/LIVE_PIPELINE.md).

Une paire conserve relation, champion/rôle candidat, champion/rôle cible, Delta 2
nullable et effectif. IDs Riot en chaînes ; rôles `Top`, `Jungle`, `Mid`, `ADC`,
`Support` (`ADC` affiché Bottom). Le catalogue livré compte 173 champions : ce nombre
ne doit pas être imposé aux versions futures.

Le pipeline vérifie contenu, contexte, fraîcheur, empreintes et couverture avant
promotion atomique de `statistics_current`, après fragments, calibration, catalogue
de rôles et index de référence. Une acquisition incomplète conserve le dernier
snapshot valide. Les réponses vérifiées sont réutilisables après interruption ;
un HTTP 200 ou un cache de transport seul ne valide pas leur contenu statistique.

Les pages manquantes de rôles marginaux demandent des preuves concordantes propres
aux sources et au contexte. Les seuils 1 000 parties/5 % d’une **page de contrôle**
ne sont pas des filtres de collecte. Une absence vérifiée reste inconnue : aucun
zéro, ancien jour ou autre rôle n’est substitué. Les incidents ordinaires échouent.
Voir [DAILY_REFRESH_RECOVERY](statistics/DAILY_REFRESH_RECOVERY.md), notamment
l’absence double découverte avec Renata jungle et traitée génériquement.

Le refresh cible **06:07 Europe/Zurich**, avec contrôles à 09:17 et 15:17, sur une
cible de fraîcheur quotidienne à 06:00. Il accepte les départs tardifs et évite une
recollecte si la cible est atteinte. `STATISTICS_REFRESH_ENABLED` active le planifié.
GitHub peut retarder/omettre un événement : un workflow vert avec publication
ignorée ne prouve pas la fraîcheur ; contrôler le pointeur et la vérification finale.

### Seuils distincts selon l’usage

| Usage | Critère actuel |
| --- | --- |
| Collecte/compact | Tous les champion–rôles ; observations rares conservées. |
| Sélecteur filtré par rôle | Au moins 5 % des parties **du champion** sur ce rôle ; filtre désactivable. |
| Best Fit des Rooms | Rôle ≥ 5 %, ≥ 5 000 parties sur le rôle, champion disponible et chaque interaction révélée utilisable ; au plus trois suggestions. |
| Population générale adverse d’Analyze | ≥ 5 000 parties **sur le rôle**, pondération par ces effectifs ; pas de seuil de rôle/pickrate supplémentaire. |
| Pools explicites d’Analyze | Aucun seuil de volume/popularité ; poids uniformes avant conditionnement de légalité. |

Les filtres d’anciens rapports PDF ou expériences ne définissent pas ces règles.

### Chargement et rétention

Les Rooms chargent leurs fragments utiles et `statistics_reference_shards` (026)
pour les recommandations. Aucun pick ne contacte Lolalytics. Statistiques/index
immuables partagés en mémoire ; copies d’édition limitées à l’état modifiable.

Analyze utilise un artefact **optionnel par snapshot**, binaire triangulaire Float64,
masques directionnels séparés, gzip, manifeste et hashes. Il conserve tous les
champion–rôles et lie calibration/contexte. Les valeurs sont déjà ajustées et
consolidées : **pas de second shrinkage**. La publication brute réussit avant la
génération optionnelle ; un échec de compact ne bloque pas la collecte quotidienne.
Le Worker valide l’ensemble, réutilise mémoire/IndexedDB et se replie sur les
fragments bruts manquants si l’artefact est absent, incompatible ou corrompu.
Le cache local garde deux snapshots, sans tokens ni profils. Contrat complet :
[COMPACT_ANALYSIS](statistics/COMPACT_ANALYSIS.md).

Côté serveur : courant protégé ; snapshot retiré purgeable après une heure
seulement sans Room le référençant ; Rooms expirant après deux heures sans présence
ou 24 heures d’âge. Nettoyage distinct best effort des artefacts orphelins.
Un cache local ne garantit pas la conservation distante d’un snapshot épinglé.
Voir [LIFECYCLE](statistics/LIFECYCLE.md) et les dernières règles SQL de 025.

## 4. Modèle mathématique actuel

### Interactions et avantage

Pour chaque direction observée de Delta 2 `δ` sur `n > 0` parties :

```text
δ* = δ × n / (n + k)
W(x,y) = (δ*with(x→y) + δ*with(y→x)) / 2
M(x,y) = (δ*vs(x→y) − δ*vs(y→x)) / 2
```

Les Delta 2 restent dans leurs unités de points de pourcentage (`1,25`, pas
`0,0125`) ; l’agrégation produit un indice, pas une correction de winrate calibrée.

`W` est symétrique, `M` antisymétrique ; tous les poids valent un. Une direction
absente contribue zéro à l’arithmétique **en gardant le diviseur deux**. Sans
direction utilisable, la paire reste inconnue ; une observation ajustée à zéro
reste connue. Une calibration absente rend le score indisponible.

Fit individuel : somme des quatre synergies/cinq matchups possibles divisée par
**9**, même en draft partielle. Équipe : somme des fits divisée par **5**, même
avec des places vides. Pour deux équipes complètes :

```text
D(A,B) = T(A) − T(B)
       = (2/45) × [ Σ(i<j) W(ai,aj) + Σ(i,j) M(ai,bj) − Σ(i<j) W(bi,bj) ]
```

Soit 10 synergies alliées, 25 matchups, 10 synergies ennemies. Les synergies
ennemies entrent bien dans l’espérance et la dispersion. La couverture garde zéro,
une ou deux directions par paire ; une contribution nulle n’efface pas l’absence.
Une addition alliée change l’avantage de `(2/5) × fit(c)` ; un remplacement utilise
la différence de fits dans le même contexte. Perspective adverse : signe inversé.
Référence : [BIDIRECTIONAL_SCORING](statistics/BIDIRECTIONAL_SCORING.md),
[`interactions.ts`](../src/domain/interactions.ts), [`scoring.ts`](../src/domain/scoring.ts),
[`teamScore.ts`](../src/domain/teamScore.ts).

Calibration Normal–Normal centrée en zéro, variance de bruit de travail `2500/n`,
variance d’effets `τ²` ajustée sur le corpus complet, `k = 2500/τ²`. La frontière
`τ² = 0` est `k:null` : observations valides ajustées à zéro, sans devenir inconnues.
Modèle commun aux relations/rôles, figé par snapshot, réutilisé 30 jours dans le
même contexte avant réapprentissage au prochain refresh réussi. La
[note de calibration](statistics/SHRINKAGE_TEAM_SCORES.md) conserve l’historique ;
ses anciennes moyennes à dénominateur variable sont remplacées par les diviseurs fixes.

### Distribution et métriques

Pour A fixée, exclure ses cinq champions et les bans de chaque rôle adverse.
Tirer les cinq rôles selon leurs poids, puis **rejeter le tirage entier** si un
champion se répète. La loi est le produit des poids **conditionné à la légalité**.
Retirer séquentiellement les champions déjà tirés changerait cette loi. Les équipes
répétées entre tirages Monte Carlo sont conservées ; rôles fixes et unicité globale.

Le moteur 2A énumère exactement si le produit cartésien adverse est ≤ 50 000,
avant rejet des doublons. Sinon : 100 000 équipes acceptées, graine uint32,
ordre déterministe des rôles/IDs. Un matching biparti vérifie la faisabilité ;
une limite de rejet atteinte n’est pas une preuve d’impossibilité.

Métriques sur les **scores bruts avant arrondi ou histogramme** : moyenne,
écart-type de population, quantiles par inverse de CDF, `P(D > 0)`, moyenne de la
queue basse à 10 % (Worst 10% average, frontière fractionnée si nécessaire).
Q10 est un seuil, distinct de cette moyenne de queue. L’exact pondère toutes les
métriques par la masse conditionnelle. Histogramme : tranches `[k/40,(k+1)/40)`
de **0,025 point d’indice**, masse en ordonnée et zéro comme frontière.
Aucune approximation normale ne remplace la distribution empirique.

L’additivité permet une espérance à partir des marginales simples/jointes
appropriées, synergies ennemies comprises. Le conditionnement d’unicité crée des
dépendances : ne pas multiplier naïvement les marginales non conditionnées.
Les scénarios complets restent nécessaires au chemin actuel de dispersion/queues.

**Limites :** population hypothétique, pas adversaire adaptatif ; Delta 2
observationnel ; paires corrélées partageant des parties ; `2500/n` et vraisemblance
de travail approximatifs. Ni rang/maîtrise des personnes, ni effets non additifs,
ni validation prédictive temporelle n’entrent dans ce modèle. Proportion favorable
et indice ne sont pas des winrates prédits.

## 5. Fonctionnalités à préserver

### Rooms et bibliothèque

- Créer la Room puis choisir **Open (premier/défaut), Ranked, Tournament** dans la
  barre du lobby, avec une description du mode actif. Seul l’hôte change le mode,
  uniquement au lobby. Back to lobby réinitialise la draft, avec
  confirmation si des choix, des étapes ou un historique partagé sont en jeu. En Ranked les cinq cases adverses restent visibles en attente. Le changement de mode
  conserve les profils et pools adverses. Ranked les ignore pendant toute la draft.
  Les candidats adverses saisis en Ranked restent disponibles après Reset draft,
  Undo et Redo. Back to lobby les désactive. Open et Tournament retrouvent la
  préparation initiale. Voir [le cycle des pools Ranked](lobby/README.md#ranked).
- [Lobby Compact (UX-2)](lobby/README.md) : la carte unique sélectionne le côté
  allié. Les deux colonnes gardent leur position. PoolStrip gère la capacité
  et l’expansion sur les deux écrans. En préparation, seules les listes explicites
  sont affichées, dans leur ordre initial. Le glisser-déposer de son rôle utilise
  les mêmes opérations que Join, la demande d’échange et Become observer.
- Dix participants maximum, rôles alliés/observateurs, hôte pouvant observer.
  Modes guidés sans timer ; Undo/Redo partagé de 60 actions contrôlé par l’hôte.
- Importer un profil allié remplace l’humain du poste, **déplacé en observateur**.
  Reprendre le poste humainement retire le profil et charge ses valeurs de pool.
  Pas de double occupation, Controlled by ou Use my pool. Imports/remplacements/
  retraits en Room sans confirmation ni toast ; profils sauvegardés inchangés.
- Candidats collaboratifs pendant la draft ; picks incarnés protégés, avec droits
  de l’hôte. Depuis UX-6B, `+` modifie exclusivement les candidats. Le grand
  portrait ouvre le choix ou le remplacement direct, même hors pool. Les petites
  options restent immédiates et × retire le pick en Open. La RPC 027 avec
  sélection automatique reste disponible uniquement pour les anciens clients.
  Le client actuel utilise `set_role_candidates` ou, pour les candidats adverses
  temporaires de Ranked, `save_room`. Un pick passe par un seul `save_room`.
  Candidats explicites, Best Fits et compléments populaires partagent un minimum
  de cinq options ; les compléments ne deviennent pas des candidats personnels/picks.
- Plateau Compact pendant la draft. Les cinq lignes comparent
  les deux équipes. Le côté de carte définit leur couleur. Le compteur +N
  affiche les alternatives au survol et les épingle au clic. Le bouton + ouvre
  le catalogue. En Open, les bans se saisissent en série pour une même équipe,
  avec un historique par choix. Un clic sur un portrait de Suggested bans
  dans le bandeau ou le panneau bannit directement au prochain emplacement
  allié autorisé. Sur écran tactile, toucher deux fois le même champion.
  Browse champions et les emplacements ouvrent le catalogue. La matrice de contributions garde les cinq
  rôles au centre. La validation des suggestions utilise le même réglage
  Show best fits que la liste affichée.
  CompactPool mesure la place disponible et privilégie les candidats explicites
  disponibles, puis les suggestions externes, puis les choix indisponibles.
  Les picks encadrent le rôle central. Dans le lobby et la draft, les lignes
  partagent une grille de capacité adaptative. À partir de 760 px, les portraits
  s’alignent sur la colonne intérieure de chaque équipe et se remplissent en
  miroir vers le bouton + extérieur. La colonne du compteur reste réservée,
  même vide. Avec six places, sept candidats donnent six portraits et +1.
  Les aperçus indépendants de Library conservent leur capacité propre.
  Les panneaux et le réglage Show best fits (curseurs du bandeau de draft) sont locaux.
  RoomData est commun aux deux phases. DatasetInfo est partagé avec Draft analysis.
  Le compteur de picks donne accès au détail de couverture de chaque équipe.
  Import screenshot reste monté en Open pour l’hôte, même replié.
- Panneau de rôle : déplacer son rôle avec son pick ; portraits : déplacer les
  champions seuls. Échange avec un autre joueur consenti sous cinq secondes.
  Un rôle incarné ne change pas simplement en recliquant Join.
- [Suggested swaps (4A et 5D)](statistics/SUGGESTED_SWAPS.md) compare les permutations
  des champions révélés entre postes occupés, une équipe à la fois. Consultation
  possible en observation. Candidat explicite
  ou flex à 5 % et 5 000 parties, couverture des paires modifiées avant et après.
  Le gain classe les permutations par camp. La variation affichée garde le signe allié.
  À partir de +0,020 brut, les flèches marquent la meilleure permutation du camp.
  Suggested swaps en bas du plateau présente la frontière de Pareto puis Show all.
  Chaque proposition peut être appliquée en bloc avec les seuls accords nécessaires
  dans les cinq secondes. Confirmation préalable sur écran tactile.
  Le worker réutilise la projection de la barre et ses marginales courantes.
  Aucun swap pendant le recalcul. En repli explicite uniquement, la 4A
  utilise les interactions révélées et des fragments du même snapshot.
- Capture de sélection traitée localement, en Open seulement. Données actualisées
  au lobby ; draft stable jusqu’à Update data de l’hôte, sans perdre picks/bans/historique.
- Le logo du lobby et du plateau ramène à l’accueil sans libérer la place. Seule
  une URL de Room ouvre automatiquement le lobby ou la draft selon la phase réelle.
  **Return to room** (accueil, Library et Draft analysis) reprend la dernière Room
  ouverte dans ce navigateur (`draftroom-current`). Lecture légère sous RLS, sans
  jeton d’invitation ni heartbeat, actualisée au retour au premier plan, entre
  onglets et toutes les 30 s sur page visible. Sans onglet Room actif, le joueur
  peut apparaître absent et l’expiration normale s’applique. Une panne de lecture
  conserve le raccourci en mémoire locale. Aucun changement Supabase.
  La création d’une autre Room demande confirmation avant de quitter l’ancienne,
  une fois la création réussie. Une invitation distincte remplace le raccourci
  après accès réussi sans faire quitter l’ancienne Room.
- Leave room quitte personnellement, transfère l’hôte si nécessaire ; dernière
  sortie supprimant la Room. Fermer l’onglet conserve la place jusqu’au retour/expiration.
- [Library, galerie et notes UX-3A](library/README.md) sur `/library`. Liste des joueurs avec
  recherche, filtres, tris et aperçu du rôle principal. Cartes des équipes avec le
  pool du **poste attribué**. Les cinq clés sont obligatoires et acceptent chacune une fiche de scouting distincte, un profil lié distinct dans une bibliothèque collaborative avec 034, ou null. Une équipe vide se sauvegarde mais ne s’importe pas. La suppression confirmée d’un joueur libère ses postes et incrémente les versions concernées. Un import remplace les cinq postes, sauf les participants alliés qui conservent leur place et leur pool face à une vacance.
  Le joueur créé depuis une équipe est enregistré séparément et survit à son abandon.
  [UX-3D](shared-libraries/README.md) ajoute des espaces isolés par adhésion, un propriétaire unique, des liens collectifs de sept jours et des baux de modification par fiche. Aucun compte ne devient joueur par adhésion. Les données privées restent rattachées à owner_id, les partagées à library_id exclusivement.
  [UX-3E](linked-profiles/README.md) ajoute le consentement par bibliothèque, la lecture des cinq pools et la révocation prioritaire sur les baux. Une nouvelle autorisation ne réoccupe aucun poste. Le rôle personnel peut être nul. Le rôle de scouting reste obligatoire.
  Le sélecteur commun aux Rooms et à Analysis peut ouvrir Library sur place,
  puis actualiser les choix avant l’import d’une copie indépendante.

### Draft analysis / recherche 2B

- Imports privés ou partagés et pools manuels édités localement, sans réécriture des profils.
  [`teams.ts`](../src/analysis/teams.ts) sépare identité, affectation, cinq pools
  d’origine et cinq pools éditables : pas d’aplatissement irréversible.
- Le nom du joueur importé ouvre un menu local. Import player remplace le joueur,
  Clear role libère le poste de l’analyse, sans écrire dans Library.
- **Le catalogue conserve un brouillon jusqu’à Apply.** Un candidat doré est imposé ; recliquer le
  libère. Pas de bouton Lock distinct. Unselect all garde profils, pools et bans.
  Reset team rend les cinq rôles anonymes et détache les imports locaux de ce
  camp. Reset all efface aussi l’autre camp, les bans et les résultats, même
  après un calcul anonyme. Simulation settings conserve la graine.
- [Interface Compact](compact-analysis/README.md) sur un plateau unique. Le catalogue
  regroupe les changements jusqu’à Apply. Undo et Redo gardent 50 configurations.
  Worst matchups, Worst enemy compositions et Calculation details s’ouvrent dans
  des fenêtres à la demande. Les définitions sont accessibles sur les libellés par
  survol, focus ou toucher. Sur écran tactile, le second appui trie la colonne.
- La référence temporaire conserve la configuration, la graine, le contexte d’une
  éventuelle inspection et les indicateurs. Un rechargement des données la supprime.
- Carte vierge ou vidée manuellement sans profil, dans chaque camp : général ; pool multiple : uniforme ;
  singleton : fixe ; sélection dorée prioritaire. Profil importé vide : incomplet.
  Pool épuisé par exclusions : invalide, jamais remplacé silencieusement par général.
- Analyze s’applique à toute configuration légale, y compris dix rôles anonymes.
  Le premier lancement active les recalculs, jusqu’à Reset all, un import d’équipe
  ou un rechargement des données. Un résultat exact à une confrontation affiche
  les deux équipes, les contributions et les scores individuels.
- Find best compositions s’active avec cinq postes alliés personnalisés,
  plusieurs solutions et un budget cartésien admissible. La recherche est
  toujours explicite. L’appariement porte sur les dix postes et distingue
  bornes combinatoires et effectifs exacts.
- Recherche par **espérance**, rôles fixes : facteurs/adversaires communs,
  conditionnement propre à chaque A, présélection, raffinement, finale exacte ou
  100 000 scénarios communs indépendants. Ce nombre n’est pas l’effectif compatible
  par A. Compatibilité rare : repli conditionnel 2A ou erreur explicite.
- Diversité gloutonne après classement moyen, distance `5 − |champions communs|`,
  indépendante des rôles. Best overall : pur ; **Balanced par défaut avec deux**
  champions différents minimum. High en exige trois. Best overall devient le défaut si un seul rôle allié peut varier. La présélection garde aussi des
  finalistes diversifiés ; pas d’optimisation globale d’un ensemble de résultats.
- Cinq recommandations initiales, jusqu’à 50 finalistes consultables. Tri d’une
  colonne = tri de la liste retenue, sans réoptimisation. View details ne change
  pas les picks ; Select composition impose les cinq alliés, conservant les pools.
- Annulation et invalidation des travaux obsolètes ; méthode, graines, effectifs,
  contributions et couverture conservés. Histogramme produit à la consultation,
  pas pour chaque candidate exploratoire.

Budgets : 2 millions de combinaisons cartésiennes alliées, 1 million de compositions
légales, 160 Mio de facteurs hors corpus/buffers ; dépassement explicite, sans
troncature. Le chemin approximatif ne garantit pas l’optimum global.
Algorithme détaillé : [implémentation 2B](analysis/find-best-compositions.md).

**3A** — Dans l’analyse individuelle, y compris depuis View details, [Enemy threats et Worst enemy compositions](analysis/enemy-threats.md) exploitent les scénarios déjà évalués. Le seuil de 200 apparitions concerne uniquement le classement des menaces en simulation.

**3B / 3B bis** — [Pool analysis](analysis/pool-analysis.md) est accessible
directement via Analyze avec des pools complets ou des alliés anonymes.
Le Worker évalue les dix rôles indépendamment du classement. Normaliser globalement le produit des poids sur les confrontations
légales. Exact jusqu’à 100 000 combinaisons, sinon 100 000 scénarios acceptés.
Champion insights présente Allied picks (Impact décroissant, meilleurs 10 %)
et Enemy threats (Impact croissant, pires 10 %) sur ces mêmes confrontations.
En analyse partielle, Allied picks privilégie le seul rôle personnalisé variable
ou Custom pools s’il y en a plusieurs. All roles reste accessible.
Worst matchups conserve les deux camps. Les limites de recherche 2B ne
bloquent pas cette distribution.

**3C** — [Suggested bans](analysis/suggested-bans.md) complète Champion insights
dans les analyses individuelles et globales. Agréger les apparitions tous rôles
confondus avant filtrage. Classer par le minimum des gains global et adverse.
La moyenne après ban utilise toujours le gain global. En simulation, exiger
100 apparitions adverses, 100 confrontations restantes et deux gains dépassant
chacun 2,5 erreurs types appariées. Une symétrie structurelle exclut toute
suggestion. À pools identiques et poids proportionnels par rôle, les
[agrégats miroirs](analysis/pool-analysis.md#symétrie-des-camps) garantissent
des impacts opposés et des classements identiques. Les 100 000 tirages
indépendants conservent leur poids total. Ban modifie la liste commune, invalide le classement 2B et relance
seulement la distribution active. Les Rooms restent inchangées.

## 6. Décisions structurantes

| Décision validée | Motivation / alternative écartée |
| --- | --- |
| Snapshots immuables, publication atomique et calibration liée | Cohérence entre clients ; pas de collecte par pick ni de mélange de jours/modèles. |
| Ajustement par direction puis consolidation et diviseurs fixes | Provenance et échelle stable ; anciennes moyennes sur seules paires connues abandonnées. |
| Couverture indépendante du score | Absence ≠ zéro ; échec de chargement ≠ absence source vérifiée. |
| Compact optionnel avec repli brut | Accélérer le froid sans fragiliser la collecte ; pas de nouvelle RPC compacte nécessaire. |
| Worker et Float64 | Réactivité/précision ; aucune quantification ou double application du shrinkage. |
| Distribution complète et synergies des deux équipes | Ne pas réduire le modèle à la constante alliée ou à une gaussienne. |
| Optimiser la moyenne, comparer aussi les queues et la diversité | Pas d’objectif arbitraire moyenne/variance ni de minimax implicite. |
| Analyse locale, identité/pools secondaires préservés | Import sans modifier la bibliothèque ; préparer la flexibilité future sans la développer maintenant. |

## 7. Validation et performances

Depuis la racine du checkout :

```sh
npm ci
npm run dev
python3 -m unittest discover -s tests/statistics -v
npm test
npm run build
npx playwright install chromium
npm run test:e2e
# Alternative si Chromium est déjà installé :
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e
git diff --check
```

Vitest : domaine, analyse, données et SQL/PGlite avec identités multiples ;
unittest : collecteur/calibration/publication ; Playwright : interactions et Worker
réel avec backend contrôlé. PGlite/fixtures ne certifient pas le Realtime ou les
données hébergées. La révision ergonomique recense 258 tests unitaires ; les nombres
des rapports restent des preuves datées, pas une constante à maintenir ici.
Le workflow CI définit les contrôles complets.

| Référence mesurée | Résultat et portée |
| --- | --- |
| Parité 1A/compact | 747 360 interactions ; huit analyses de 100 000 scénarios, dont exotiques : mêmes valeurs, métriques et couvertures. |
| Chargement compact, Chromium Cloud | 71,36 Mo JSON décodé → 6,80 Mo binaires ; 18 GET groupant 350 fragments → 2 ; chargement 8,06 → 1,30 s. Octets GET observés 4,34 → 3,42 Mo, le JSON étant déjà compressé HTTP. |
| Exact 2A | 50 000 compositions : environ 84–228 ms Chromium normal hors chargement/préparation ; essais ralentis documentés. |
| Recherche générale 2B | 31 744 A : 4,34 s ; 245 376 A : 12,53 s, après chargement sur machine Cloud. |
| Référence exhaustive | 31 744 A × 3 000 B légaux, trois graines : top 5/top 10 retrouvés, regret nul observé. |
| Diversification | Trois modes × trois graines : mêmes cinq recommandations, même ordre que le glouton sur référence exhaustive. |

Détails : [compact/réseau](statistics/COMPACT_ANALYSIS.md),
[exact 2A](statistics/SCOUTING_ANALYSIS.md), [validation 2B](analysis/find-best-compositions-validation.md),
[diversité](analysis/find-best-compositions-diversity-validation.md),
[ergonomie](analysis/find-best-compositions-ergonomics.md). Synthèses JSON versionnées
dans `docs/analysis/`. Ce sont des cas validés, pas des garanties universelles ;
quasi-égalités et compatibilités rares restent sensibles à Monte Carlo.

L’étude séparée de 1 000 A × 10 000 B a motivé le maintien du modèle complet,
des matchups moyens, synergies ennemies et métriques de queue, malgré une proximité
souvent observée avec une gaussienne. Son CSV et les gros corpus/captures/archives
de diagnostic ne sont **pas versionnés**. Ne pas inventer leurs détails ni supposer
que les sorties d’un ancien environnement sont accessibles au suivant.

Reproduction 2B hors réseau avec un snapshot compact fourni séparément
(`context.json`, `generation.json`, `snapshot/analysis-v1/`) :

```sh
node scripts/statistics/benchmark_composition_search.mjs SNAPSHOT_DIR OUTPUT_DIR
python3 scripts/statistics/summarize_composition_search.py OUTPUT_DIR
node scripts/statistics/validate_composition_diversity.mjs RESULTS_DIR OUTPUT_DIR
```

Les deux derniers scripts réutilisent les résultats ; la comparaison de diversité
refuse une référence tronquée insuffisante. Ne pas relancer de collecte ou grande
étude pour un simple ajustement visuel.

## 8. Développement futur et dette connue

**Livré/validé :** 1A simulation, 1B compact, 2A imports/populations mixtes,
2B recherche/diversité, 3A menaces individuelles et 3B analyse conjointe avec rôles anonymes (3B bis). La 3C couvre les bans individuels et la symétrisation des diagnostics.
Cette passation n’autorise pas implicitement une nouvelle étape fonctionnelle.

**Direction anticipée, non implémentée :** permutations joueur–rôle des deux équipes.
Conserver les associations identité/pools, générer les affectations compatibles,
dédupliquer les compositions et retrouver un témoin d’affectation réalisable.
L’architecture préserve l’information ; le moteur actuel reste à rôles fixes.
Aucun modèle de maîtrise subjective n’est demandé.

**Exploratoire, à rediscuter :** optimisation simultanée de plusieurs bans, adversaire adaptatif/minimax,
bibliothèque publique, recherche au-delà
des pools alliés. Leur mention ne valide ni modèle final ni politique d’accès.
Les bibliothèques sur invitation restent limitées aux membres.

**Limites et dette opérationnelle :** source non officielle et schémas changeants ;
calibration non validée comme prévision temporelle ; historique limité par rétention ;
CPU/mémoire locaux et peu de mesures sur téléphone physique ; présélection
approximative validée sur certains cas seulement. Ne pas desserrer les contrôles
de source pour rendre le refresh vert.

État distant, variables Actions/Netlify, cron Supabase et migrations sont à vérifier
lors d’une intervention. Leur présence dans Git ou un ancien rapport n’en certifie
pas l’installation actuelle. Certains guides/captures/scripts de recette sont
datés : `scripts/statistics/verify_production.mjs` crée une Room et utilise des
parcours historiques ; l’examiner avant emploi, ce n’est pas une sonde en lecture seule.

## 9. Prise en main et entretien

Commencer par `git status --short --branch` et `git log -5 --oneline` pour situer
le checkout et préserver les modifications locales. Lire ce contexte, puis la
ligne du tableau correspondant à la tâche ; confirmer les règles dans le code
et les tests avant de les modifier. Les chemins de cette documentation sont
relatifs au dépôt, sans dépendance à un ancien répertoire Cloud.

| Nature de la tâche | Lecture prioritaire puis code |
| --- | --- |
| Prise en main | Ce document, [README](../README.md), scripts npm et workflows. |
| Scoring/calibration | [BIDIRECTIONAL_SCORING](statistics/BIDIRECTIONAL_SCORING.md), [calibration](statistics/SHRINKAGE_TEAM_SCORES.md) ; `domain/interactions`, `shrinkage`, `scoring`, `teamScore`, `weights`. |
| Simulations | [Contrat 1A](statistics/COMPOSITION_ANALYSIS.md), [2A](statistics/SCOUTING_ANALYSIS.md) ; `analysis/model`, `simulation`, `exact`, `teams` et tests associés. |
| Recherche/diversité | [2B](analysis/find-best-compositions.md), ses validations/ergonomie ; `analysis/search`, `configuration`, `presentation`. |
| Données/chargement | [Compact](statistics/COMPACT_ANALYSIS.md), [refresh/absences](statistics/DAILY_REFRESH_RECOVERY.md), [rétention](statistics/LIFECYCLE.md) ; Worker/cache, scripts Python et workflows. |
| Rooms/droits/imports | Sections 2/5, [interactions](ui/DRAFT_INTERACTIONS.md), [invitations](ui/INVITATIONS.md), [passation 030](seat-occupants-supabase-handoff.md) ; App, pages, lib/rooms, domain et dernières définitions SQL. |
| Comptes/bibliothèque | [Comptes](ui/PASSWORD_ACCOUNTS.md), [profil](ui/PROFILE_ENTRY_OBSERVERS.md) ; lib/accounts, lib/scouting, ScoutingLibrary, migration 028 et Edge Function. |
| Assets/captures | [Assets](ASSETS.md), [capture](ui/SCREENSHOT_IMPORT.md) ; src/vision et scripts/prepare-image-tools.mjs. |

Le code et les dernières définitions SQL décrivent ce qui est implémenté ; ce
contexte expose les décisions ; les notes thématiques apportent contrats/preuves.
Les rapports datés décrivent leur révision. [HANDOFF](HANDOFF.md), [SPEC_V2](SPEC_V2.md)
et les premiers POC ne sont pas des plans à rejouer : modes, dénominateurs,
participants et source ont évolué. Les instructions d’un ancien lot ne sont pas
des ordres pour la tâche suivante.

À chaque décision nouvelle, actualiser le paragraphe/lien concerné ; garder les
mesures détaillées dans leur note, plutôt qu’un second manuel ou une chronologie
de conversation. Distinguer fait implémenté, contrôle distant daté et piste future.
