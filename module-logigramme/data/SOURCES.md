# Sources & Conception des scénarios (`module-logigramme/data/`)

## Étude des bases open source existantes

Une recherche a été menée sur les corpus ouverts de grilles logiques (*logic grid puzzles* / *Zebra puzzles*) :

1. **ZebraLogicBench** (`allenai/ZebraLogicBench`, Allen Institute for AI — licence **Apache 2.0**) et **GeneralReasoning/env-zebra** (licence **MIT**) :
   - Excellents benchmarks CSP pour l'évaluation de modèles d'IA, mais rédigés en anglais et centrés sur un thème unique répétitif (*« N maisons alignées »*).
2. **MultiZebraLogic** (`alexandrainst/zebra_puzzles`) :
   - Extension multilingue du même modèle de maisons alignées, encore préliminaire pour le français et insuffisante en variété narrative pour un usage régulier en magazine papier.

## Base originale embarquée (200 scénarios français — Licence Apache 2.0)

Afin d'offrir une grande diversité thématique sans répétition pour les joueurs réguliers, le fichier `data/scenarios.json` regroupe **200 scénarios originaux en français** répartis sur **20 univers distincts** (voyages, gastronomie, enquêtes, sport, musique, cinéma, espace, nature, artisanat, littérature, histoire, mer, montagne, sciences, architecture, festivals, jardinage, théâtre, musées, jeux).

Chaque scénario définit :
- Un titre et un énoncé narratif contextualisé ;
- Une catégorie ordonnée (horaire, rang, jour, étage, budget, durée, année, etc.) permettant des indices relatifs riches (*avant*, *juste après*, *consécutifs*) ;
- Trois catégories thématiques (participants + 2 attributs) dotées de 5 éléments chacune, permettant de générer des grilles **3×4 (Facile)**, **4×4 (Intermédiaire)** et **4×5 (Difficile)** avec une solution mathématiquement unique et des indices minimaux.

Le fichier est intégralement reproductible via :
```bash
npm run scenarios:build -w @nomag/logigramme
```
