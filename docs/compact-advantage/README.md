# Rooms — Draft advantage

Captures Chromium du plateau Compact en mode démo local. Les joueurs et les interactions sont fictifs. Les chiffres proviennent du moteur de la Room, avec des données de test choisies pour reproduire les deux cas miroir. Le site utilise les données de la draft en cours.

## Evelynn → Xin Zhao

Pendant le survol, la barre centrale indique toujours l’avantage actuel des alliés. La fiche compare la situation avant et après le remplacement. Le Draft index individuel de Xin Zhao vaut +0.27 dans les deux camps.

| Candidat | Avantage actuel | Après sélection | Alliés côté bleu | Alliés côté rouge |
| --- | ---: | ---: | --- | --- |
| Allié | −0.12 | +0.05 | [1366 × 768](ally1366.webp) | [1920 × 1080](ally1920.webp) |
| Ennemi | +0.12 | −0.05 | [1366 × 768](enemy1366.webp) | [1920 × 1080](enemy1920.webp) |

### Survol du candidat allié

![Remplacement allié avec quatre interactions connues](ally1366.webp)

### Survol du candidat ennemi

![Remplacement ennemi avec les colonnes Against et With inversées](enemy1366.webp)

### Après sélection côté allié

![Avantage passé à +0.05 et nouveau portrait sélectionné](after.webp)

## Autres interactions

- [Légende Best fit](legend.webp)
- [Panneau +N et interaction sans données](overflow.webp)

Les scénarios miroir sont reproductibles dans `tests/browser/compact-inspection.spec.ts`. La galerie ajoute des joueurs et des candidats pour illustrer la densité du plateau.
