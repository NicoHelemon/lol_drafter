# Draftroom 5A — Projections probabilistes en Live draft

Cette étude examine comment les choix encore possibles influencent le classement des champions pendant une draft. Elle s’appuie sur les statistiques du 18 décembre 2026 et sur des drafts synthétiques. Les gains mesurent des variations du Draft index. Leur effet sur les résultats de parties reste à évaluer.

## Lire sur GitHub

- [Rapport synthétique et recommandations](Rapport-5A.md)
- [Documentation technique, méthodes et limites](Technique-5A.md)
- [Les deux documents réunis en Markdown](Draftroom-5A-Etude.md)

## Télécharger les fichiers

| Fichier | Taille | Usage |
|---|---:|---|
| [Dossier de lecture](https://raw.githubusercontent.com/NicoHelemon/lol_drafter/etude-5a/Draftroom-5A-Lecture.zip) | 671 Ko | Lire les rapports et examiner les résultats par décision. |
| [Archive compacte](https://raw.githubusercontent.com/NicoHelemon/lol_drafter/etude-5a/Draftroom-5A-Compact.zip) | 4,78 Mo | Reproduire les expériences avec les scripts et le snapshot. Une commande Node régénère le tableau brut des candidats. |
| [Archive complète](https://raw.githubusercontent.com/NicoHelemon/lol_drafter/etude-5a/Draftroom-5A-Complete.zip) | 7,93 Mo | Obtenir toutes les données sans relancer les calculs. Le grand tableau des candidats est compressé au format XZ dans le ZIP. |

Pour une contre-analyse complète, choisir la dernière archive. Après extraction, ouvrir le fichier dont le nom commence par `00-`. Les instructions permettent de vérifier les données sans accès à Supabase.

## Examiner les principaux CSV

[Progression de la draft](csv/stage.csv) | [Précision Monte-Carlo](csv/mc_summary.csv) | [Performances](csv/perf.csv) | [Détail des décisions](csv/decisions.csv)

Les colonnes et les conventions de calcul sont décrites dans les archives. Les [empreintes SHA-256](SHA256SUMS) permettent de contrôler les téléchargements.

Version applicative étudiée [7f5c45a](https://github.com/NicoHelemon/lol_drafter/commit/7f5c45af3cb772b277e4c2e69993cbf3c8b3b61c). Cette branche est réservée au partage des résultats.
