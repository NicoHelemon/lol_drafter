# Rooms — Draft advantage

Captures Chromium du plateau Compact en mode démo local. Les joueurs et les interactions sont fictifs. Les chiffres proviennent du moteur de la Room, avec des données de test choisies pour reproduire les deux cas miroir. Le site utilise les données de la draft en cours.

## Choix exceptionnels

Dans cette Room de test, Malphite et Lee Sin sont des **Poor fits**. Sylas et Viego sont des **Excellent fits**. Les sélections conservent le cadre doré et portent un socle coloré. Pour les candidats, le contour entoure uniquement le portrait.

![En Top, socle rouge sous Malphite et vert menthe sous Sylas. En Jungle, couleurs inversées. Les scores des candidats restent hors du contour.](fits1366.webp)

[1366 × 768](fits1366.webp) / [1920 × 1080](fits1920.webp) / [390 px, page entière](fits390.webp)

## Evelynn → Xin Zhao

Pendant le survol, la barre centrale indique toujours l’avantage actuel des alliés. La fiche compare la situation avant et après le remplacement. Le score de Xin Zhao (**Individual score**) vaut +0.27 dans les deux camps. Sa contribution se lit de son point de vue. La variation collective entre parenthèses se lit du point de vue allié.

| Candidat | Avantage actuel | Après sélection | Variation | Alliés côté bleu | Alliés côté rouge |
| --- | ---: | ---: | ---: | --- | --- |
| Allié | −0.12 | +0.05 | +0.17 | [1366 × 768](ally1366.webp) | [1920 × 1080](ally1920.webp) |
| Ennemi | +0.12 | −0.05 | −0.17 | [1366 × 768](enemy1366.webp) | [1920 × 1080](enemy1920.webp) |

### Survol du candidat allié

![Remplacement allié avec quatre interactions connues](ally1366.webp)

### Survol du candidat ennemi

![Remplacement ennemi avec les colonnes Against et With inversées](enemy1366.webp)

### Après sélection côté allié

![Avantage passé à +0.05 et nouveau portrait sélectionné](after.webp)

## Suggested swaps

La même draft commence avec un avantage allié de +0.100. Les images montrent la sélection initiale, de la permutation la plus simple à la plus complexe. **Show all** trie par amélioration pour le camp concerné. La plus forte baisse de l’avantage allié arrive donc en tête côté ennemi.

### Allied swaps

![Rotation alliée de Pantheon, Gragas et Sylas, de +0.100 à +0.400 (+0.300)](swaps-ally1366.webp)

### Enemy swaps

![Rotation ennemie de Jayce, Diana et Akali, de +0.100 à −0.200 (−0.300)](swaps-enemy1366.webp)

À 390 px, **Change in draft advantage** indique la variation seule. Voir les [alliés](swaps-ally390.webp) et les [ennemis](swaps-enemy390.webp). Les infobulles des flèches, les libellés accessibles et la confirmation tactile suivent cette même convention. La différence est calculée avant arrondi.

## Autres interactions

- [Légende Best fit](legend.webp)
- [Panneau +N et interaction sans données](overflow.webp)

Les scénarios miroir sont reproductibles dans `tests/browser/compact-inspection.spec.ts`. La galerie ajoute des joueurs et des candidats pour illustrer la densité du plateau.

## Guide et séquences à réenregistrer

Les [captures et affiches](../../public/guide), les textes alternatifs, les étapes du guide et les consignes de rendu ont été actualisés. Les fichiers vidéo MP4 et WebM n’ont pas été remplacés. Repères de montage pour la prochaine prise avec le [script de rendu](../../scripts/render-guide.cjs) et la [procédure](../ux7b/README.md) (temps en secondes, avant recadrage).

| Clip | Plans à reprendre | Élément à contrôler |
| --- | --- | --- |
| `swaps` | 0–13, en particulier 3–8 | Barre avant et après, infobulle **Change in draft advantage +0.280** et consigne de lecture |
| `moves` | 0–2 et 14,5–18 | Barre aux plans d’ouverture et de fin |
| `screenshot` | 0–3 et 10,5–14 | Barre avant et après import |
| `compare` | 3–15,5, lorsque la distribution est visible | Légende **Expected advantage** |
| `find` | 7,5–14,5 et plan final si la distribution est visible | Même légende dans le détail de la composition |
