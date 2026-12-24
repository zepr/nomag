# Sources & Licences de la banque lexicale (`module-mots-meles/data/`)

Conformément à la séparation code/données du projet **NoMag** :
- Le **code source** du module `@nomag/mots-meles` est distribué sous licence **Apache 2.0**.
- Les **données lexicales** situées dans ce répertoire `data/` (`words.json`) sont distribuées sous licence **Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 International (CC BY-SA 4.0)** :
  https://creativecommons.org/licenses/by-sa/4.0/

## Référentiels sources

1. **Wiktionnaire francophone (via Kaikki.org / Wiktextract)**
   - Source : https://fr.wiktionary.org/ et extraction structurée https://kaikki.org/frwiktionary/ (`raw-wiktextract-data.jsonl.gz`, Tatu Ylönen, `wiktextract`).
   - *(Attention : ne pas utiliser `kaikki.org/dictionary/French/`, qui provient du Wiktionnaire anglophone.)*
   - Licence : CC BY-SA 4.0 / GFDL.
   - Contenu utilisé : noms communs français catégorisés par domaine/thème (`senses[].topics`, `categories`), formes accentuées conservées pour l'affichage (`display`).

2. **Lexique 4 / Lexique 3 (OpenLexicon)**
   - Auteurs : Boris New & Christophe Pallier (http://www.lexique.org/).
   - Licence : CC BY-SA 4.0.
   - Contenu utilisé : fréquences d'usage orthographiques (`11_FreqOrtho` sous Lexique 4.x ou `freqlivres` sous Lexique 3) afin de privilégier les mots courants dans les grilles.

## Modifications effectuées

- Conservation de la forme accentuée en majuscules pour la liste à trouver (`display`, ex. `FORÊT`, `ÉTOILE`).
- Normalisation des entrées en majuscules `A-Z` sans accents (`w`, ex. `FORET`, `ETOILE`) pour la grille.
- Filtrage des longueurs de 4 à 10 lettres, exclusion des locutions composées et des noms propres.
- Regroupement sur les 18 thèmes du jeu (`Animaux`, `Architecture`, `Arts`, `Cinéma`, `Cuisine`, `Espace`, `Histoire`, `Jardin`, `Littérature`, `Maison`, `Mer`, `Montagne`, `Musique`, `Métiers`, `Nature`, `Sciences`, `Sports`, `Voyages`).

## Enrichir la banque de mots

Le fichier `words.json` embarqué permet une utilisation immédiate hors-ligne. Pour l'enrichir depuis un dump complet Kaikki.org (`frwiktionary`) + Lexique 4.15 :

```bash
# 1. Télécharger et décompresser https://kaikki.org/frwiktionary/raw-wiktextract-data.jsonl.gz
npm run dict:build -w @nomag/mots-meles -- \
  --kaikki /chemin/vers/raw-wiktextract-data.jsonl \
  --lexique /chemin/vers/Lexique4.15.txt \
  --max-per-theme 120 \
  --min-freq 1.5
```
