# Suggested swaps projetés en Room

> Recette historique de la PR #32. Voir [les nouvelles actions et le consentement collectif](../collective-swaps/README.md) pour l’interface et les règles d’historique actuelles.

Recette 5D sur l’instantané du **18 décembre 2026** `454a42778a5282dfb96ed6697c6db6f96d479a46b7cbac3c559128fbac9f1ce6`, avec son catalogue de 173 champions et sa calibration. Chromium à 1366 × 768, Room Open de test, alliés bleus à gauche, aucun ban. Le navigateur exécute le vrai worker sur l’artefact compact avec un serveur de Room simulé, sans présence en ligne ni écriture distante.

## Galerie

Les nombres de la colonne courte donnent les rangs correspondants dans Show all. Les flèches signalent toujours la meilleure amélioration du camp. Le delta affiché reste allié.

| Cas | Plateau | Vue courte | Show all |
| --- | --- | --- | --- |
| E, alliés | [3 flèches](E.webp) | [2 puis 1](E-ally-short.webp) | [3 options](E-ally-all.webp) |
| G, ennemis | [2 et 3 flèches](G.webp) | [2 puis 1](G-enemy-short.webp) | [3 options](G-enemy-all.webp) |
| H, alliés | [2 et 4 flèches](H.webp) | [1](H-ally-short.webp) | [2 options](H-ally-all.webp) |
| H, ennemis | [même plateau](H.webp) | [14, 3 puis 1](H-enemy-short.webp) | [19 options](H-enemy-all.webp) |

Suite de la liste ennemie H en faisant défiler le panneau, avec recouvrement entre vues pour garder les lignes lisibles — [2](H-enemy-all-1.webp), [3](H-enemy-all-2.webp), [4](H-enemy-all-3.webp), [5](H-enemy-all-4.webp), [6](H-enemy-all-5.webp), [7](H-enemy-all-6.webp), [8](H-enemy-all-7.webp).

Sur les huit compositions de référence, les 36 améliorations retrouvées concordent avec les destinations, avant, après, deltas et rangs attendus. Les huit plateaux donnent les flèches et les accès attendus. Pour reproduire les captures, ne renseigner aucun pool et sélectionner dans l’ordre Top, Jungle, Mid, Bottom, Support.

| Cas | Alliés | Ennemis | Barre au millième | Ouverture |
| --- | --- | --- | ---: | --- |
| E | Mordekaiser, Cho'Gath, Sylas, Draven, Karma | Maokai, Elise, Ahri, Kog'Maw, Nami | −0,155 | Allied swaps |
| G | Gangplank, Kayn, Irelia, Xayah, Braum | Ryze, Zed, Sylas, Ezreal, Leona | +0,025 | Enemy swaps |
| H | Irelia, Ekko, LeBlanc, Ashe, Xerath | Zaahen, Sylas, Vladimir, Swain, Brand | +0,100 | Allied swaps |

## Deux picks et huit postes libres

Ambessa Top et Sylas Mid alliés. Seul le pool Top ennemi change. Comparaison à deux projections complètes en inversant les deux champions. Les nombres sont arrondis séparément.

| Top ennemi | Avant | Après | Delta allié | Flèches |
| --- | ---: | ---: | ---: | --- |
| Libre | +0,056 | +0,030 | −0,026 | Non |
| [Renekton](P1.webp) | −0,022 | +0,028 | +0,050 | Oui |
| Renekton, Ornn, Camille | −0,015 | +0,004 | +0,019 | Non |
| [Malphite, Ornn, Sion](P3.webp) | +0,128 | +0,060 | −0,068 | Non |

Avec Renekton, la flèche annonce +0,050 et le clic fait passer la barre de −0,02 à +0,03. Le test navigateur vérifie séparément que l’annulation et le rétablissement d’un ban recalculent les flèches. Comme pour le glisser-déposer, déplacer un champion d’un rôle à un autre réinitialise l’historique de la Room (trigger `track_draft_choices`).

**Écart de référence sur la dernière ligne.** Le brief donne +0,084 puis +0,016. Les deux projections du moteur de la barre donnent +0,128213 puis +0,060354. Les probabilités marginales initiales sont de 33,67 %, 34,16 % et 32,17 % respectivement. Le delta de −0,067858 et la décision concordent. La référence de la barre est conservée.

## Surcoût mesuré

Node 24.22.1, artefact compilé en mémoire, cinq passages de chauffe et 30 mesures par cas, hors réseau et rendu. Durées médianes en ms. Le coût isolé des swaps est mesuré directement, car la différence des durées totales est sensible au bruit. Le clonage des listes est estimé séparément par structuredClone.

| Cas | Évaluées / exclues pour couverture | Projection 5C | Avec swaps | Swaps seuls, médiane / p95 | Clonage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Renekton, deux picks | 1 / 0 | 50,64 | 50,22 | 0,075 / 0,310 | 0,011 |
| H | 22 / 0 | 6,61 | 6,84 | 0,069 / 0,191 | 0,101 |
| H avec les cinq champions de chaque camp dans chacun de ses pools | 65 / 173 | 6,41 | 7,29 | 0,332 / 0,592 | 0,301 |

Le calcul projeté réutilise les données en mémoire. Ces mesures ne déduisent pas le coût des fragments et du calcul 4A désormais réservés au repli. Voir [la méthode](../statistics/SUGGESTED_SWAPS.md) et [les tests de référence](../../tests/projected-swaps.test.ts).
