# Sources & Licences de la base lexicale (`module-mots-croises/data/`)

Conformément à la séparation code/données du projet **NoMag** :
- Le **code source** du module `@nomag/mots-croises` est distribué sous licence **Apache 2.0**.
- Les **données lexicales et définitions** situées dans ce répertoire `data/` sont distribuées sous licence **Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 International (CC BY-SA 4.0)** :
  https://creativecommons.org/licenses/by-sa/4.0/

## Référentiels sources

1. **Wiktionnaire francophone (via Kaikki.org / Wiktextract)**
   - Source : https://fr.wiktionary.org/ et extraction structurée https://kaikki.org/dictionary/French/ (Tatu Ylönen, `wiktextract`).
   - Licence : CC BY-SA 4.0 / GFDL.
   - Contenu utilisé : lemmes français courants, moyens et soutenus et leurs définitions concises.

2. **Lexique 3 (OpenLexicon)**
   - Auteurs : Boris New & Christophe Pallier (http://www.lexique.org/).
   - Licence : CC BY-SA 4.0.
   - Contenu utilisé : fréquences d'usage en français permettant de répartir le vocabulaire sur les 3 niveaux de difficulté (1★ Facile, 2★ Intermédiaire, 3★ Difficile).

## Modifications effectuées

- Normalisation des entrées en majuscules `A-Z` sans accents (`É→E`, `Ç→C`, `Œ→OE`, etc.).
- Filtrage des longueurs de 2 à 11 lettres, exclusion des locutions composées et sigles obscurs.
- Sélection de définitions courtes (≤ 85 caractères) ne reprenant pas le mot solution.

## Enrichir le dictionnaire (jusqu'à 25 000+ mots)

Le fichier `dictionary.json` embarqué contient déjà un lexique français soigneusement préparé permettant une utilisation immédiate hors-ligne. Pour reconstruire une base encore plus étendue depuis un dump complet Kaikki.org + Lexique 3 :

```bash
# 1. Télécharger le dump JSONL français depuis https://kaikki.org/dictionary/French/
# 2. (Optionnel) Télécharger Lexique4.15.txt depuis http://www.lexique.org/
npm run dict:build -w @nomag/mots-croises -- \
  --kaikki /chemin/vers/kaikki.org-dictionary-French.jsonl \
  --lexique /chemin/vers/Lexique4.15.txt \
  --max 18000
```
