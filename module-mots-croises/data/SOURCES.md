# Sources & Licences de la base lexicale (`module-mots-croises/data/`)

Conformément à la séparation code/données du projet **NoMag** :
- Le **code source** du module `@nomag/mots-croises` est distribué sous licence **Apache 2.0**.
- Les **données lexicales et définitions** situées dans ce répertoire `data/` sont distribuées sous licence **Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 International (CC BY-SA 4.0)** :
  https://creativecommons.org/licenses/by-sa/4.0/

## Référentiels sources

1. **Wiktionnaire francophone (via Kaikki.org / Wiktextract)**
   - Source : https://fr.wiktionary.org/ et extraction structurée https://kaikki.org/frwiktionary/ (`raw-wiktextract-data.jsonl.gz`, Tatu Ylönen, `wiktextract`).
   - *(Attention : ne pas utiliser `kaikki.org/dictionary/French/`, qui provient du Wiktionnaire anglophone et contient des définitions en anglais.)*
   - Licence : CC BY-SA 4.0 / GFDL.
   - Contenu utilisé : lemmes français courants, moyens et soutenus et leurs définitions concises.

2. **Lexique 4 / Lexique 3 (OpenLexicon)**
   - Auteurs : Boris New & Christophe Pallier (http://www.lexique.org/).
   - Licence : CC BY-SA 4.0.
   - Contenu utilisé : fréquences d'usage (`11_FreqOrtho` sous Lexique 4.x ou `freqlivres` sous Lexique 3) permettant de répartir le vocabulaire sur les 3 niveaux de difficulté (1★ Facile, 2★ Intermédiaire, 3★ Difficile).

## Modifications effectuées

- Normalisation des entrées en majuscules `A-Z` sans accents (`É→E`, `Ç→C`, `Œ→OE`, etc.).
- Filtrage des longueurs de 2 à 11 lettres, exclusion des locutions composées et sigles obscurs.
- Sélection de définitions courtes (≤ 85 caractères) ne reprenant pas le mot solution.

## Enrichir le dictionnaire (jusqu'à 25 000+ mots)

Le fichier `dictionary.json` embarqué contient déjà un lexique français soigneusement préparé permettant une utilisation immédiate hors-ligne. Pour reconstruire une base encore plus étendue depuis un dump complet Kaikki.org (`frwiktionary`) + Lexique 4.15 :

```bash
# 1. Télécharger et décompresser https://kaikki.org/frwiktionary/raw-wiktextract-data.jsonl.gz
# 2. Télécharger Lexique 4.x (.txt) ou Lexique 3 (.tsv) depuis http://www.lexique.org/
npm run dict:build -w @nomag/mots-croises -- \
  --kaikki /chemin/vers/raw-wiktextract-data.jsonl \
  --lexique /chemin/vers/Lexique4.15.txt \
  --max 18000
```
