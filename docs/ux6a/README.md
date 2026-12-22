# UX-6A — Lobby et draft autour d’un axe commun

Branche `experiment/ux6-visual-harmonization`, issue de `2976a52` (UX-5).
Cette proposition est destinée à la revue visuelle. Elle ne nécessite ni migration ni changement de configuration.

## Galerie

Captures Chromium de l’application, avec des noms fictifs, des Rooms de test et des réponses réseau locales. Les simulations et les swaps utilisent le moteur du produit et un snapshot statistique du 18 décembre. Library montre ici une bibliothèque locale. Les données de la maquette ne sont pas utilisées par le produit.

![En-têtes du lobby, de la draft, de Draft analysis et de Library à 1366 px](headers.webp)

| Même Room à 1366 × 768 | |
| --- | --- |
| [![Préparation](lobby1366.webp)](lobby1366.webp) | [![Draft complète](full1366.webp)](full1366.webp) |
| [Lobby](lobby1366.webp) | [Draft complète](full1366.webp) |
| [![Sans picks ni bans](empty1366.webp)](empty1366.webp) | [![Sélection partielle](partial1366.webp)](partial1366.webp) |
| [Draft vide](empty1366.webp) | [Picks et bans partiels](partial1366.webp) |
| [![Permutation entre Jayce et Akali](swap.webp)](swap.webp) | [![Score depuis le centre](tip.webp)](tip.webp) |
| [Suggested swaps](swap.webp) | [Matrice de contributions](tip.webp) |
| [![Quarante candidats](large1366.webp)](large1366.webp) | [![Alternatives](pool.webp)](pool.webp) |
| [40 candidats Top et hôte observateur](large1366.webp) | [Expansion du compteur](pool.webp) |

| Fenêtre 800 × 720 | |
| --- | --- |
| [![Lobby](lobby800.webp)](lobby800.webp) | [![Draft](full800.webp)](full800.webp) |
| [Lobby](lobby800.webp) | [Open](full800.webp) et [tour actif en Tournament](guided800.webp) |

Autres formats de draft — [1920 × 1080](full1920.webp), [1280 × 650](full1280.webp), [390 × 844 avec défilement](full390.webp).

| Autres espaces | |
| --- | --- |
| [![Analyse](analysis-team1366.webp)](analysis-team1366.webp) | [![Liste des joueurs](library1366.webp)](library1366.webp) |
| [Draft analysis](analysis-team1366.webp) | [Library](library1366.webp) |
| [![Joueur](player1366.webp)](player1366.webp) | [![Équipe](team1366.webp)](team1366.webp) |
| [Éditeur de joueur](player1366.webp) | [Éditeur d’équipe](team1366.webp) |

[![My profile](profile1366.webp)](profile1366.webp)

## UX-6A bis — Comparaison avec la variante C

> Ces mesures décrivent la version UX-6A bis. Depuis la mise en place de la
> grille commune, les portraits commencent sur la même colonne intérieure.
> À 800 × 720, quatre candidats donnent trois portraits et un compteur `+1` dans le lobby et la draft.

Mesures Chromium en pixels CSS sur les deux équipes. On mesure horizontalement du bord du bouton `+` au bord de l’élément voisin, portrait ou compteur `+N`. Les colonnes « avant » correspondent à `ef8d0ae`. Le lobby présente quatre candidats Jungle par équipe. En draft, les candidats dépendent aussi des picks et des recommandations.

| Jungle | Avant, alliés | Avant, adversaires | Après, deux équipes | Prototype C |
| --- | ---: | ---: | ---: | ---: |
| Lobby 1366 × 768 | 134,77 | 134,77 | 11,33 | 11,33 |
| Draft 1366 × 768 | 33,22 | 44,94 | 11,33 | 11,33 |
| Lobby 800 × 720 | 43,50 | 43,50 | 7 | 7 |
| Draft 800 × 720 | 34,34 | 34,34 | 7 | 7 |

À 800 px, les quatre portraits Jungle tiennent désormais dans chaque cellule du lobby. Les identités gardent l’espace nécessaire aux rangs, aux statuts et aux commandes de rôle. La première recommandation reste du côté du centre dans chaque groupe. L’ordre de tabulation suit toujours l’ordre de priorité.

Les surfaces reprennent les teintes, dégradés et ombres internes de la démo. Les rôles centraux utilisent la même graisse dans les deux phases. Les étoiles et la légende distinguent les deux sources de suggestions. En Open, la croix de suppression d’un ban apparaît au survol et au focus sur ordinateur. Elle reste visible sur écran tactile.

## Ce qui change

- `src/foundation.css` charge une seule paire de polices Inter locales. `components/Visual.tsx` mutualise la marque, les SVG des rôles et les icônes. Les commandes principales, les sélections, la navigation, les actions de suppression et le focus gardent des traitements distincts.
- `App` garde le même en-tête entre les deux phases. `DatasetInfo` affiche le contexte et donne accès à la date complète en heure suisse. Dans Analysis, l’actualisation reste personnelle. La Room suit son fonctionnement antérieur, automatique dans le lobby puis à l’initiative de l’hôte sur publication d’un nouveau snapshot en draft. Les détails de couverture sont accessibles sur le compteur de picks de chaque côté. Le Draft index ne prédit pas une probabilité de victoire.
- Le deuxième bandeau réunit les commandes propres à la tâche. Le réglage personnel **Show best fits** est dans le panneau des curseurs à droite des commandes de draft. La clé locale, la valeur par défaut et le calcul ne changent pas. Le tour guidé, le choix de passer les bans, les permissions et les raccourcis restent disponibles. Dans Library, la création rejoint les onglets, au-dessus des filtres. La première création garde son appel à l’action dans l’état vide.
- Dans les Rooms, les alliés restent à gauche quel que soit le côté de carte. Les couleurs de la carte suivent le côté réel. La grille centre les rôles, puis les picks, puis les identités. La préparation réutilise l’axe sans réserver d’emplacement au pick. Les deux conteneurs flex alliés inversent la présentation. Les tableaux de candidats, leurs priorités, les cibles des événements et les droits restent inchangés. Le compteur et les portraits sont mesurés par `PoolStrip`.
- Draft analysis garde ses identités extérieures et ses commandes d’édition intérieures. Les catalogues, la sélection automatique d’un nouveau candidat admissible, les méthodes de calcul, les RPC et les profils restent inchangés.

## Revue et limites

Comparaison avec le HTML autonome après navigation entre les variantes A, B et C, comparaison des bandeaux et inspection des quatre vues. Le modèle C concentre les dix picks dans un espace facile à parcourir. À 1366 × 768, le plateau réel réserve environ 74 px à l’axe, 61 px au portrait principal et 49 px aux options. À 800 × 720, ces dimensions passent à 55, 42 et 34 px. Les six formats de bureau testés incluent aussi 1440 × 900 et 960 × 768. Les cinq lignes restent visibles dans les deux phases, sans mise à l’échelle de la page.

La première passe a révélé un nom de session masqué uniquement dans le lobby à 800 px, des commandes de profil trop éloignées du nom et un panneau de permutations qui interceptait le glisser-déposer du pick Top. Les actions suivent maintenant le nom. Le panneau se place au bord droit et passe à une colonne selon sa largeur, pour dégager les deux colonnes de portraits.

Les compromis les plus visibles concernent les petites fenêtres. Les vrais profils ont des actions de prise de rôle, d’importation, de sauvegarde et de consentement. Elles gardent des cibles distinctes près de l’identité pour éviter de confondre ouverture d’un menu et déplacement. Cela réduit le nombre de candidats immédiatement visibles. Le nom complet reste disponible au survol en cas de troncature. Le détail des swaps masque temporairement une partie des alternatives de droite. Sur téléphone, chaque cellule se lit sur deux niveaux avec défilement vertical. Les résultats d’Analysis peuvent aussi défiler sur écran bas. Les portraits vides ne portent pas de faux bouton d’ouverture du catalogue.

## Vérification reproductible

- `npm run build` exécute TypeScript et Vite. `npm test` et `python3 -m unittest discover -s tests/statistics` vérifient les règles existantes.
- `npm run test:e2e` couvre les parcours locaux et les clients Supabase simulés. Le build préalable fournit les ressources OCR.
- `center-board.spec.ts` contrôle les deux équipes, l’hôte observateur, 40 candidats, les six tailles de bureau, la stabilité de l’en-tête, l’alignement après un pick, le focus et le toucher. Les tests existants vérifient les pools, les rôles, les modes guidés, le retour au lobby, l’historique, l’import d’image, les échanges, les profils, les bibliothèques et Analysis. Les distances des cellules alliées se mesurent désormais depuis le bord opposé sur bureau.

## Diagnostic UX-6B, sans implémentation

### Distinguer le choix et le pool

Le stockage distingue déjà `picks`, `players[].pool`, `rolePools` et `rankedEnemyPools`. `setRolePool` et `set_role_candidates` modifient une liste sans supprimer le pick. L’ajout unitaire reste couplé dans `domain/rolePools.ts:addRoleCandidate` et la RPC `add_role_candidate` (027). Pour 6B, réserver le bouton + à l’édition de liste, séparer l’ajout atomique de la sélection et conserver la vérification de version. Une RPC d’ajout limitée au pool éviterait qu’un ancien client déclenche un pick par inadvertance. Vérifier aussi les chemins historiques `add_draft_candidate` et les protections Ranked (030).

Créer une intention explicite de choix/remplacement depuis le grand portrait. Le petit portrait peut garder la validation de `toggleRoleCandidate` contre la liste visible. Le choix direct doit valider le champion, les bans, l’unicité, le rôle, la phase et le tour sans exiger son appartenance au pool. Attention à `place`, qui sait aussi déplacer un champion déjà utilisé. Refuser ce cas pour une sélection directe. `draftCandidates` réinjecte déjà le pick courant dans l’affichage, ce qui permet un pick hors pool sans l’enregistrer dans la liste.

Conserver le contrôle des droits des deux côtés de la connexion. L’hôte et le titulaire ont leurs droits actuels, les places libres et adverses leurs règles collectives, l’observateur non hôte reste en lecture seule. Vérifier `canSelectPick`, `canPick`, les échanges en attente et les protections autour de `save_room` côté SQL. Un choix validé doit produire une seule avancée et un seul point Undo/Redo. Une édition du pool ne doit ni avancer le tour ni modifier les checkpoints de `draftHistory.ts`. Tester les conflits de version entre deux clients. Garder le mouvement, le consentement et la revalidation des swaps indépendants du choix direct. L’import OCR doit toujours préserver les choix existants et former une opération groupée.

### Catalogue et popularité

`Champions.tsx` et `analysis/Catalogue.tsx` utilisent déjà `domain/catalogue.ts:catalogueChoices`. Mutualiser la barre et la grille avec cinq rôles désactivables au second clic, un séparateur et deux tris directs. Conserver des adaptateurs pour la sélection unique, les ajouts successifs, les bans, les exclusions et le brouillon local validé ou annulé. Normaliser requête et noms de la même manière (casse, espaces, ponctuation et apostrophes). Proposer les correspondances hors rôle lors d’une recherche explicite, sans élargir les critères de recommandation. Formater à une décimale seulement au rendu.

Les données permettent une **estimation globale** sur un catalogue complet. Elles ne garantissent pas un taux exact par partie. Le collecteur lit `header.n` et `header.pr` par couple champion-rôle, ainsi que la répartition par rôle du champion. Cette dernière ne mesure pas la popularité dans l’ensemble des parties.

Sur la copie du 18 décembre 2026, 173 champions × 5 rôles donnent 865 lignes. Les volumes par rôle sont 5 045 027 en Top, 5 060 229 en Jungle, 5 087 448 en Mid, 5 113 294 en Bottom et 5 003 213 en Support. Les taux publiés totalisent environ 200 % pour chaque rôle. Ils sont compatibles avec deux places par partie et un dénominateur **différent par rôle**. La somme des pourcentages arrondis ne donne donc pas un taux global fiable.

Sous l’hypothèse de dix observations comparables par partie, estimer le pourcentage par `1000 × somme des games du champion / somme des games de tous les champions et rôles`. Le total observé est 25 309 211. Pour Ahri, cette convention donne 11,246 % contre 11,19 % en sommant les taux par rôle. Elle pondère les rôles selon leur volume et évite les arrondis intermédiaires. Le total non divisible par dix et les écarts entre rôles empêchent de certifier un nombre de parties distinctes. Pour un taux exact, obtenir le dénominateur global de la source ou un taux tous rôles directement publié.

Vérifier les 5 × N couples attendus avant calcul. Le collecteur accepte des builds indisponibles documentés et l’ancien catalogue de démarrage applique des seuils de 2 % et 100 parties. Une absence n’est pas un zéro. En cas de catalogue incomplet, garder le taux indisponible. Ne jamais utiliser les interactions pair à pair comme dénominateur.

### Expansions et infobulles

Réutiliser `poolCapacity`, `PoolStrip`, `useBoardPopover` et les comportements de survol, d’épinglage, de repositionnement et de retour du focus. Rapprocher progressivement les expansions d’Analysis et les aperçus de Library autour de ces primitives. Garder la matrice de `ContributionTooltip` et les définitions d’Analysis comme contenus spécialisés. Une infobulle informative et une grille interactive ont des besoins clavier et tactiles différents.
