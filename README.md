# NoMag

Application web modulaire (Node.js / TypeScript / React / Vite) permettant de jouer en ligne et de générer des **magazines de jeux papier au format PDF (A4)** avec solutions regroupées par 4 (format A6) et QR code de configuration compact.

## Structure du workspace

| Sous-répertoire | Package | Rôle |
| :--- | :--- | :--- |
| `nomag-lib/` | `@nomag/lib` | Bibliothèque transverse : interfaces `GameModule`, RNG déterministe, moteur PDF (`pdf-lib`), persistance navigateur, coque UI normalisée. |
| `nomag/` | `@nomag/app` | Agrégateur web : catalogue des jeux unitaires + constructeur de magazine PDF avec QR Code compact (ID module sur 2 caractères en base 16). |
| `module-sudoku/` | `@nomag/sudoku` | Module Sudoku 9×9 (autonome + importable), mode Normal/Candidat (`Espace`/`Shift`), pavé 3×3, unicité garantie. |
| `module-hashi/` | `@nomag/hashi` | Module Hashiwokakero (autonome + importable), îles & ponts interactifs SVG, connexité et unicité garanties. |
| `module-mots-croises/` | `@nomag/mots-croises` | Module Mots-croisés français (autonome + importable), numérotation traditionnelle (`I..XI` / `1..11`), clic définition → saisie mot entier, clavier virtuel AZERTY. |
| `module-logigramme/` | `@nomag/logigramme` | Module Logigramme / Logigrille (autonome + importable), 200 scénarios français originaux, grille en escalier clavier (`Espace`/`Suppr`) + palette 3 valeurs, unicité et indices minimaux garantis. |
| `module-kakuro/` | `@nomag/kakuro` | Module Kakuro / Kakkuro (autonome + importable), grilles 6×6 à 10×10 à solution unique, pavé 3×3 souris/tactile, mode candidats et détection des conflits. |
| `module-labyrinthe/` | `@nomag/labyrinthe` | Module Labyrinthe (autonome + importable), 48 images vectorielles colorées prédécoupées en cellules non carrées (concentriques, hexagonales, triangulaires, Voronoï, pentagonales, déformées), pilotage souris/tactile + flèches clavier dynamiques. |
| `module-slitherlink/` | `@nomag/slitherlink` | Module Slitherlink (autonome + importable), boucle fermée unique sur grilles 5×5 à 12×12 à solution unique, pilotage clavier (flèches + Espace maintenu + flèche) et souris. |
| `module-mots-meles/` | `@nomag/mots-meles` | Module Mots mêlés (autonome + importable), grilles 10×10 à 18×18 avec banque de 691 mots français sur 18 thèmes, sélection directionnelle clavier (flèches + Espace + Échap) et cliquer-glisser souris/tactile. |

## Démarrage rapide

```bash
npm install

# Lancer l'agrégateur NoMag (port 5173)
npm run dev

# Ou lancer un module isolé en mode standalone
npm run dev:sudoku      # port 5174
npm run dev:hashi       # port 5175
npm run dev:crossword   # port 5176
npm run dev:logigramme  # port 5177
npm run dev:kakuro      # port 5178
npm run dev:labyrinthe  # port 5179
npm run dev:slitherlink # port 5180
npm run dev:mots-meles  # port 5181
```

## Vérification & Build

```bash
npm run typecheck   # Vérification TypeScript stricte sur tous les packages
npm test            # Suite complète de tests unitaires, UI et génération PDF
npm run build       # Build de production de tous les modules et de NoMag
```

## Format compact du QR Code Magazine

```text
<seed>-<idHex2><diff><ratio>-<idHex2><diff><ratio>-...-<nbpages>
```

- `idHex2` : identifiant séquentiel du module (tri alphabétique) sur **2 caractères en base 16** (`01`..`ff`, jusqu'à 255 modules).
- `diff` : masque binaire de difficulté en hexadécimal sur 1 caractère (`1` = Facile, `2` = Intermédiaire, `4` = Difficile, `8` = Diabolique ; ex. `4` = Difficile seul, `c` = Difficile + Diabolique, `f` = Tous les 4 niveaux).
- `ratio` : poids relatif du module dans le magazine.

## Licences

- **Code source** : licence Apache 2.0 (voir `LICENSE`).
- **Données lexicales Mots-croisés (`module-mots-croises/data/`)** : licence **CC BY-SA 4.0** (Wiktionnaire FR via Kaikki.org + Lexique 3/4). Voir `NOTICE` et `module-mots-croises/data/SOURCES.md`.
- **Banque lexicale Mots mêlés (`module-mots-meles/data/`)** : licence **CC BY-SA 4.0** (Wiktionnaire FR via Kaikki.org + Lexique 3/4). Voir `NOTICE` et `module-mots-meles/data/SOURCES.md`.
