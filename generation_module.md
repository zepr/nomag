# Guide de création, d'intégration et de déploiement d'un module NoMag

Ce document est le mode d'emploi officiel pour ajouter un nouveau jeu à **NoMag**. Il est conçu pour deux lecteurs :

- **Développeur humain** : installation complète de l'environnement (Linux, Windows, macOS), architecture du projet, tutoriel pas-à-pas illustré par un exemple simple (**Tic-Tac-Toe**), tests et déploiement en production.
- **Agent IA** : contrat technique strict, invariants non négociables, liste exacte des fichiers à créer/modifier, pièges connus et checklist de validation automatisée.

> [!NOTE]
> L'exemple fil rouge **Tic-Tac-Toe** (`module-tic-tac-toe/`, `@nomag/tic-tac-toe`) déroulé dans ce guide est **purement pédagogique** : il illustre de bout en bout toutes les pièces nécessaires sans exister dans le dépôt.

---

## Sommaire

1. [Prérequis et installation de l'environnement (Humain)](#1-prérequis-et-installation-de-lenvironnement-humain)
2. [Architecture NoMag et contrat technique (Agent IA & Humain)](#2-architecture-nomag-et-contrat-technique-agent-ia--humain)
3. [Tutoriel complet : créer le module `Tic-Tac-Toe`](#3-tutoriel-complet--créer-le-module-tic-tac-toe)
4. [Intégration dans le monorepo NoMag](#4-intégration-dans-le-monorepo-nomag)
5. [Vérification, tests et contrôle visuel PDF](#5-vérification-tests-et-contrôle-visuel-pdf)
6. [Déploiement en production](#6-déploiement-en-production)
7. [Checklist finale et pièges fréquents](#7-checklist-finale-et-pièges-fréquents)
8. [Modèle de prompt pour déléguer un module à un agent IA](#8-modèle-de-prompt-pour-déléguer-un-module-à-un-agent-ia)

---

## 1. Prérequis et installation de l'environnement (Humain)

*(Un agent IA exécutant déjà ses commandes dans un workspace initialisé peut passer directement à la [Section 2](#2-architecture-nomag-et-contrat-technique-agent-ia--humain).)*

### 1.1 Outils requis

| Outil | Version minimale | Rôle |
| :--- | :--- | :--- |
| **Node.js** | **20 LTS** (recommandé : 22 LTS) | Exécution des outils de build (Vite, TypeScript, Vitest) |
| **npm** | **10+** (fourni avec Node.js) | Gestion du monorepo (npm workspaces) et des scripts |
| **Git** | **2.35+** | Clonage, branches et suivi des versions |
| **IDE** | **VS Code** (ou WebStorm / Neovim) | Édition TypeScript/React avec vérification de types en direct |
| **Poppler (`pdftoppm`)** *(optionnel)* | Récente | Conversion des PDF générés en images PNG pour contrôle visuel |

### 1.2 Installation selon votre système d'exploitation

#### Linux (Debian / Ubuntu / Mint)

```bash
# 1. Installer Git, curl et Poppler (optionnel pour inspecter les PDF)
sudo apt update
sudo apt install -y git curl poppler-utils

# 2. Installer Node.js LTS via nvm (recommandé pour isoler les versions)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
# Redémarrer le terminal ou exécuter :
export NVM_DIR="$HOME/.nvm" && [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

nvm install --lts
nvm use --lts

# 3. Installer VS Code (optionnel)
# Téléchargement officiel : https://code.visualstudio.com/
# Ou sur Ubuntu : sudo snap install code --classic
```

*(Sur Fedora : `sudo dnf install git poppler-utils` ; sur Arch : `sudo pacman -S git poppler`, puis installer Node.js via `nvm`.)*

#### Windows (10 / 11)

Via **winget** (recommandé, dans PowerShell ou Terminal Windows) :

```powershell
# 1. Installer Git, Node.js LTS et VS Code
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Microsoft.VisualStudioCode -e

# 2. (Optionnel) Poppler pour pdftoppm
winget install --id oschwartz10612.Poppler -e
```

*Alternative sans `winget`* : téléchargez les installateurs officiels sur [nodejs.org](https://nodejs.org/) (version LTS), [git-scm.com](https://git-scm.com/) et [code.visualstudio.com](https://code.visualstudio.com/). Redémarrez ensuite votre terminal PowerShell (ou Git Bash).

#### macOS (Apple Silicon ou Intel)

Via **Homebrew** (recommandé) :

```bash
# 1. Installer Homebrew si absent
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# 2. Installer Git, Node.js LTS, Poppler (optionnel) et VS Code
brew install git node@22 poppler
brew install --cask visual-studio-code
```

### 1.3 Extensions IDE recommandées (VS Code)

- **TypeScript and JavaScript Language Features** (intégrée à VS Code — garantit la détection immédiate des erreurs `tsc`).
- **Vitest** (`vitest.explorer`) : exécution des tests unitaires et UI directement depuis l'éditeur.
- **Prettier - Code formatter** (`esbenp.prettier-vscode`) : formatage homogène.

### 1.4 Vérification et démarrage initial du projet

```bash
# Vérifier les versions installées
node -v    # ex: v22.x.x
npm -v     # ex: 10.x.x
git -v

# Se placer dans le dépôt NoMag et installer les dépendances du monorepo
cd /chemin/vers/nomag
npm install

# Vérifier que tout compile et passe les tests avant toute modification
npm run typecheck
npm test
npm run dev   # Ouvre NoMag sur http://localhost:5173
```

---

## 2. Architecture NoMag et contrat technique (Agent IA & Humain)

### 2.1 Organisation du monorepo

NoMag utilise les **npm workspaces**. Chaque jeu est un package indépendant situé dans un sous-répertoire dédié `module-<slug>/`, capable de fonctionner :
1. **En mode autonome (standalone)** sur son propre port Vite (avec `<ModulePlayer module={...} standalone />`),
2. **Importé dans l'agrégateur `@nomag/app`** (catalogue des jeux unitaires, Challenge du jour, et constructeur de magazine PDF).

```text
nomag/
├── package.json                  # Workspaces + scripts globaux (dev:*, build, typecheck, test)
├── tsconfig.base.json            # Configuration TypeScript stricte partagée
├── vitest.config.ts              # Découvre automatiquement module-*/src/**/*.test.{ts,tsx}
├── nomag-lib/                    # @nomag/lib : types, RNG, moteur PDF, persistance, ModulePlayer
├── nomag/                        # @nomag/app : catalogue web + générateur de magazine PDF + QR code
├── module-sudoku/                # port 5174
├── module-hashi/                 # port 5175
├── module-mots-croises/          # port 5176
├── module-logigramme/            # port 5177
├── module-kakuro/                # port 5178
├── module-labyrinthe/            # port 5179
├── module-slitherlink/           # port 5180
├── module-mots-meles/            # port 5181
└── module-tic-tac-toe/           # <-- Exemple de nouveau module (prochain port libre : 5182)
```

### 2.2 Contrat `GameModule<TInstance, TPlayState>`

Tout module **doit** exporter un objet conforme à `GameModule<TInstance, TPlayState>` défini dans `nomag-lib/src/types/module.ts` :

```ts
export interface GameModule<TInstance = any, TPlayState = any> {
  readonly id: string;                 // Slug unique stable (ex: "tic-tac-toe")
  readonly name: string;               // Nom affiché (sert au tri alphabétique dans NoMag)
  readonly shortDescription: string;   // Courte description pour les cartes et la couverture PDF
  readonly logoSvg: string;            // SVG inline autonome (recommandé : viewBox="0 0 64 64")
  readonly info: GameInfoContent;      // Résumé, règles, contrôles, notes des 4 niveaux, crédits optionnels

  generate(rng: SeededRng, difficulty: Difficulty): TInstance;
  createInitialPlayState(instance: TInstance): TPlayState;
  isSolved(instance: TInstance, playState: TPlayState): boolean;

  renderPuzzlePdf(ctx: PdfDrawContext, instance: TInstance, box: PdfRect): void;
  renderSolutionPdf(ctx: PdfDrawContext, instance: TInstance, box: PdfRect): void;

  readonly GameView: ComponentType<GameViewProps<TInstance, TPlayState>>;
}
```

#### Types clés fournis par `@nomag/lib`

- **`Difficulty`** : `1 | 2 | 3 | 4` (`1` = Facile ★, `2` = Intermédiaire ★★, `3` = Difficile ★★★, `4` = Diabolique ★★★★).
  - `info.difficultyNotes` **doit obligatoirement** fournir une description pour les 4 clés `1`, `2`, `3` et `4`.
- **`SeededRng`** : `next()`, `int(min, max)`, `bool(p?)`, `pick(items)`, `shuffle(items)`, `weightedPick(entries)`, `fork(salt)`.
- **`GameViewProps<TInstance, TPlayState>`** :
  ```ts
  export interface GameViewProps<TInstance, TPlayState> {
    instance: TInstance;
    playState: TPlayState;
    onChangePlayState: (next: TPlayState) => void;
    showSolution: boolean;
    readOnly: boolean;
  }
  ```
- **`PdfDrawContext`** (coordonnées en **millimètres**, origine `(0, 0)` en haut à gauche) :
  - Primitives : `rect`, `circle`, `line`, `polygon`, `polyline`, `text`, `centeredText`, `wrappedText`, `measureTextWidth`, `wrapLines`, `drawStars`, `drawQrMatrix`.
  - Options de dessin (`PdfDrawOptions`) : `fillColor`, `strokeColor`, `lineWidth`, `dashArray`, `opacity` (`0..1`), `lineCap` (`'butt' | 'round' | 'square'`).
  - Couleurs : type `PdfColor = { r: number; g: number; b: number }` (`0..1`) + constantes `PDF_COLORS` (`black`, `darkGray`, `gray`, `lightGray`, `veryLightGray`, `white`, `accent`, `gold`).
  - **Important sur `ctx.text(content, x, y)`** : `y` représente le **haut de la ligne de texte** (pas la ligne de base). Pour centrer un caractère dans une case, préférez toujours `ctx.centeredText(content, cx, cy)`.

### 2.3 Invariants non négociables (à respecter impérativement)

1. **Déterminisme absolu** : à `rng` (seed) et `difficulty` identiques, `generate(rng, difficulty)` doit produire une instance **rigoureusement identique**. Interdiction totale d'utiliser `Math.random()`, `Date.now()` ou l'itération sur des ordres non déterministes dans le moteur.
2. **Séparation stricte moteur / PDF / UI** :
   - `src/engine/*` et `src/pdf/*` ne doivent **jamais** importer `react` ni `react-dom`.
   - `src/pdf/*` ne doit **jamais** importer `pdf-lib` directement : tout passe par `PdfDrawContext` fourni par `@nomag/lib`.
3. **État sérialisable JSON** : `TPlayState` est automatiquement sauvegardé dans `localStorage` par `ModulePlayer`. Utilisez exclusivement des types JSON purs (tableaux, objets simples, chaînes, nombres, booléens) — jamais de `Set`, `Map` ou instances de classes. Prévoyez une fonction `normalizePlayState(instance, playState)` pour supporter proprement d'anciens états ou des changements de taille de grille.
4. **4 niveaux de difficulté progressifs (`1..4`)** : le niveau `4` (*Diabolique*) doit être nettement plus exigeant (grille plus grande et/ou logique plus poussée) que le niveau `3` (*Difficile*).
5. **Ergonomie web complète** :
   - Jouable **au clavier** ET **à la souris / au tactile**.
   - Respect strict de `readOnly` (partie en pause ou terminée : bloquer toute saisie) et `showSolution` (afficher la solution clairement dans la grille).
   - Ignorer les raccourcis clavier globaux (`window.addEventListener('keydown', ...)`) lorsque le focus est dans un `<input>`, `<textarea>`, `<select>` ou élément `contentEditable` (pour ne pas perturber le champ Seed de `ModulePlayer`).
   - Ne jamais déformer la grille lors de la saisie (utiliser `minmax(0, 1fr)` et `aspect-ratio: 1 / 1`).
6. **Tests TypeScript propres** : tout fichier `*.test.tsx` utilisant des matchers `jest-dom` (`toBeInTheDocument`, `toHaveClass`, `toHaveAttribute`, etc.) doit commencer par :
   ```ts
   import '@testing-library/jest-dom/vitest';
   ```
7. **Licences** : le code source NoMag est sous licence **Apache 2.0**. Si votre module embarque des données tierces (dictionnaires, banques de grilles, images), vérifiez la compatibilité de licence et documentez-les dans `NOTICE` et un fichier `data/SOURCES.md`.

---

## 3. Tutoriel complet : créer le module `Tic-Tac-Toe`

Pour illustrer concrètement chaque étape, nous allons concevoir un module **Tic-Tac-Toe tactique** :
- Le jeu présente une grille carrée pré-remplie de `X` et de `O`.
- Le joueur incarne `X` et doit **compléter la ligne gagnante unique** (horizontale, verticale ou diagonale) en plaçant le nombre exact de `X` manquants, sans former d'alignement illégal ailleurs.
- Progression sur les 4 niveaux :
  - **Facile (1)** : grille `3×3`, 1 coup gagnant (`X`) à trouver.
  - **Intermédiaire (2)** : grille `4×4`, 2 cases `X` à compléter sur la ligne gagnante.
  - **Difficile (3)** : grille `5×5`, 2 cases `X` à compléter avec nombreux leurres `X`/`O`.
  - **Diabolique (4)** : grille `6×6`, 3 cases `X` à compléter sur une grille dense.

Ce design est volontairement compact (~120 lignes de moteur), **100 % jouable sur papier (PDF A4 + solution A6)** et **interactif sur le web**.

### 3.1 Arborescence cible du module

```text
module-tic-tac-toe/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
└── src/
    ├── index.ts                      # Export du GameModule (métadonnées + SVG + branchements)
    ├── standalone.tsx                # Point d'entrée autonome avec ModulePlayer
    ├── engine/
    │   ├── ticTacToeEngine.ts        # Génération déterministe + validation (sans React)
    │   └── ticTacToeEngine.test.ts   # Tests unitaires Vitest
    ├── pdf/
    │   └── ticTacToePdf.ts           # Rendu vectoriel A4 (grille) + A6 (solution)
    └── ui/
        ├── TicTacToeView.tsx         # Vue React clavier + souris/tactile
        ├── ticTacToe.css             # Styles isolés (préfixe .ttt-*)
        └── TicTacToeView.test.tsx    # Tests d'interaction UI (Testing Library)
```

---

### Étape 1 — Créer les fichiers de configuration du package

#### `module-tic-tac-toe/package.json`

Choisissez le prochain port libre (`5182` en dev, `4182` en preview) :

```json
{
  "name": "@nomag/tic-tac-toe",
  "version": "1.0.0",
  "license": "Apache-2.0",
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": {
    ".": {
      "types": "./src/index.ts",
      "default": "./src/index.ts"
    }
  },
  "scripts": {
    "dev": "vite --port 5182",
    "build": "tsc -p tsconfig.json --noEmit && vite build",
    "preview": "vite preview --port 4182",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "dependencies": {
    "@nomag/lib": "*",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  }
}
```

#### `module-tic-tac-toe/tsconfig.json`

```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@nomag/lib": ["../nomag-lib/src/index.ts"]
    }
  },
  "include": ["src"]
}
```

#### `module-tic-tac-toe/vite.config.ts`

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@nomag/lib': path.resolve(__dirname, '../nomag-lib/src/index.ts'),
    },
  },
  server: {
    port: 5182,
  },
});
```

#### `module-tic-tac-toe/index.html`

```html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Tic-Tac-Toe — Module autonome NoMag</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/standalone.tsx"></script>
  </body>
</html>
```

---

### Étape 2 — Implémenter le moteur de jeu et ses tests unitaires

#### `module-tic-tac-toe/src/engine/ticTacToeEngine.ts`

```ts
import type { Difficulty, SeededRng } from '@nomag/lib';

export type CellSymbol = '' | 'X' | 'O';

export interface TicTacToeInstance {
  /** Taille N de la grille carrée N×N */
  size: number;
  /** Grille initiale de longueur size * size ('', 'X' ou 'O') */
  initialGrid: CellSymbol[];
  /** Indices linéaires (r * size + c) des cases vides à remplir avec 'X' pour gagner */
  solutionMoves: number[];
  /** Indices linéaires de toute la ligne gagnante (pour la surbrillance en solution) */
  winningLine: number[];
  difficulty: Difficulty;
}

export interface TicTacToePlayState {
  /** Indices linéaires où le joueur a posé un 'X' */
  placedMoves: number[];
}

const PRESETS: Record<Difficulty, { size: number; missingCount: number; decoyDensity: number }> = {
  1: { size: 3, missingCount: 1, decoyDensity: 0.45 },
  2: { size: 4, missingCount: 2, decoyDensity: 0.52 },
  3: { size: 5, missingCount: 2, decoyDensity: 0.62 },
  4: { size: 6, missingCount: 3, decoyDensity: 0.7 },
};

/** Retourne toutes les lignes gagnantes possibles (horizontales, verticales, 2 diagonales). */
export function getAllLines(size: number): number[][] {
  const lines: number[][] = [];
  for (let r = 0; r < size; r++) {
    lines.push(Array.from({ length: size }, (_, c) => r * size + c));
  }
  for (let c = 0; c < size; c++) {
    lines.push(Array.from({ length: size }, (_, r) => r * size + c));
  }
  lines.push(Array.from({ length: size }, (_, i) => i * size + i));
  lines.push(Array.from({ length: size }, (_, i) => i * size + (size - 1 - i)));
  return lines;
}

/**
 * Génère une grille de Tic-Tac-Toe tactique 100 % déterministe :
 * exactement une ligne ne contient aucun 'O' et manque exactement `missingCount` symboles 'X'.
 */
export function generateTicTacToe(rng: SeededRng, difficulty: Difficulty): TicTacToeInstance {
  const { size, missingCount, decoyDensity } = PRESETS[difficulty];
  const allLines = getAllLines(size);

  // 1. Choisir une ligne gagnante unique
  const winningLine = rng.pick(allLines);
  const winningSet = new Set(winningLine);

  // 2. Choisir les cases qui resteront vides sur cette ligne
  const shuffledLine = rng.shuffle(winningLine);
  const solutionMoves = shuffledLine.slice(0, missingCount).sort((a, b) => a - b);
  const solutionSet = new Set(solutionMoves);

  const grid: CellSymbol[] = new Array<CellSymbol>(size * size).fill('');
  for (const idx of winningLine) {
    grid[idx] = solutionSet.has(idx) ? '' : 'X';
  }

  // 3. Bloquer toutes les autres lignes avec au moins un 'O' (hors ligne gagnante)
  //    pour garantir l'unicité mathématique de la solution.
  for (const line of allLines) {
    if (line === winningLine) continue;
    const hasO = line.some((idx) => grid[idx] === 'O');
    if (hasO) continue;
    const candidates = line.filter((idx) => !winningSet.has(idx) && grid[idx] === '');
    if (candidates.length > 0) {
      grid[rng.pick(candidates)] = 'O';
    }
  }

  // 4. Ajouter quelques leurres 'X' / 'O' dans les cases libres restantes
  //    sans jamais créer une ligne complète de 'O' ou une seconde ligne gagnante de 'X'.
  for (let idx = 0; idx < grid.length; idx++) {
    if (winningSet.has(idx) || grid[idx] !== '') continue;
    if (!rng.bool(decoyDensity)) continue;

    const candidate: CellSymbol = rng.bool(0.55) ? 'X' : 'O';
    grid[idx] = candidate;
    const createsIllegalFullLine = allLines.some(
      (line) =>
        line !== winningLine &&
        (line.every((i) => grid[i] === 'O') || line.every((i) => grid[i] === 'X'))
    );
    if (createsIllegalFullLine) {
      grid[idx] = '';
    }
  }

  return {
    size,
    initialGrid: grid,
    solutionMoves,
    winningLine,
    difficulty,
  };
}

export function createInitialTicTacToePlayState(): TicTacToePlayState {
  return { placedMoves: [] };
}

export function normalizeTicTacToePlayState(
  instance: TicTacToeInstance,
  playState: TicTacToePlayState | null | undefined
): TicTacToePlayState {
  if (!playState || !Array.isArray(playState.placedMoves)) {
    return createInitialTicTacToePlayState();
  }
  const clean = playState.placedMoves.filter(
    (idx) =>
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < instance.initialGrid.length &&
      instance.initialGrid[idx] === ''
  );
  return { placedMoves: Array.from(new Set(clean)).sort((a, b) => a - b) };
}

export function isTicTacToeSolved(
  instance: TicTacToeInstance,
  playState: TicTacToePlayState
): boolean {
  const safe = normalizeTicTacToePlayState(instance, playState);
  if (safe.placedMoves.length !== instance.solutionMoves.length) return false;
  return instance.solutionMoves.every((idx, i) => safe.placedMoves[i] === idx);
}
```

#### `module-tic-tac-toe/src/engine/ticTacToeEngine.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { createSeededRng, DIFFICULTY_LEVELS } from '@nomag/lib';
import {
  createInitialTicTacToePlayState,
  generateTicTacToe,
  isTicTacToeSolved,
} from './ticTacToeEngine';

describe('Tic-Tac-Toe engine', () => {
  it('generates deterministic, valid puzzles across all 4 difficulty levels', () => {
    for (const diff of DIFFICULTY_LEVELS) {
      const a = generateTicTacToe(createSeededRng(`ttt-${diff}`), diff);
      const b = generateTicTacToe(createSeededRng(`ttt-${diff}`), diff);
      expect(a).toEqual(b);

      // Toutes les cases solutions sont initialement vides
      for (const idx of a.solutionMoves) {
        expect(a.initialGrid[idx]).toBe('');
      }
      // État initial non résolu, état solution résolu
      expect(isTicTacToeSolved(a, createInitialTicTacToePlayState())).toBe(false);
      expect(isTicTacToeSolved(a, { placedMoves: a.solutionMoves })).toBe(true);
    }
  });

  it('rejects incomplete or extra placements', () => {
    const inst = generateTicTacToe(createSeededRng('ttt-check'), 2);
    expect(isTicTacToeSolved(inst, { placedMoves: inst.solutionMoves.slice(0, 1) })).toBe(false);
    const wrongIdx = inst.initialGrid.findIndex(
      (cell, idx) => cell === '' && !inst.solutionMoves.includes(idx)
    );
    if (wrongIdx >= 0) {
      expect(isTicTacToeSolved(inst, { placedMoves: [...inst.solutionMoves, wrongIdx] })).toBe(
        false
      );
    }
  });
});
```

---

### Étape 3 — Créer l'interface web interactive et ses tests UI

#### `module-tic-tac-toe/src/ui/TicTacToeView.tsx`

Points essentiels illustrés ci-dessous :
- Respect des props exactes de `GameViewProps` (`instance`, `playState`, `onChangePlayState`, `showSolution`, `readOnly`).
- Contrôle complet au **clavier** (`Arrow*` pour déplacer la sélection, `Espace`/`Entrée` pour poser ou retirer un `X`, `Suppr`/`Backspace` pour effacer) et à la **souris / tactile** (clic direct).
- Protection contre les conflits de saisie lorsque le curseur est dans un `<input>` de `ModulePlayer`.

```tsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { GameViewProps } from '@nomag/lib';
import {
  normalizeTicTacToePlayState,
  type TicTacToeInstance,
  type TicTacToePlayState,
} from '../engine/ticTacToeEngine';
import './ticTacToe.css';

export const TicTacToeView: React.FC<GameViewProps<TicTacToeInstance, TicTacToePlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const safeState = useMemo(
    () => normalizeTicTacToePlayState(instance, playState),
    [instance, playState]
  );
  const placedSet = useMemo(() => new Set(safeState.placedMoves), [safeState.placedMoves]);
  const solutionSet = useMemo(() => new Set(instance.solutionMoves), [instance.solutionMoves]);
  const winLineSet = useMemo(() => new Set(instance.winningLine), [instance.winningLine]);

  const [cursor, setCursor] = useState<{ r: number; c: number }>({ r: 0, c: 0 });

  useEffect(() => {
    setCursor({ r: 0, c: 0 });
  }, [instance]);

  const toggleCell = useCallback(
    (idx: number) => {
      if (readOnly || showSolution) return;
      if (instance.initialGrid[idx] !== '') return;

      const next = new Set(safeState.placedMoves);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      onChangePlayState({ placedMoves: Array.from(next).sort((a, b) => a - b) });
    },
    [readOnly, showSolution, instance.initialGrid, safeState.placedMoves, onChangePlayState]
  );

  useEffect(() => {
    if (readOnly || showSolution) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((p) => ({ r: Math.max(0, p.r - 1), c: p.c }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor((p) => ({ r: Math.min(instance.size - 1, p.r + 1), c: p.c }));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCursor((p) => ({ r: p.r, c: Math.max(0, p.c - 1) }));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursor((p) => ({ r: p.r, c: Math.min(instance.size - 1, p.c + 1) }));
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        toggleCell(cursor.r * instance.size + cursor.c);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        const idx = cursor.r * instance.size + cursor.c;
        if (placedSet.has(idx)) {
          e.preventDefault();
          toggleCell(idx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly, showSolution, instance.size, cursor, placedSet, toggleCell]);

  const remaining = instance.solutionMoves.length - safeState.placedMoves.length;

  return (
    <div className="ttt-container">
      <div className="ttt-status" aria-live="polite">
        Objectif : placer <strong>{instance.solutionMoves.length}</strong> symbole(s){' '}
        <strong>X</strong> pour compléter la ligne gagnante unique (
        {remaining >= 0 ? `reste ${remaining}` : `${-remaining} en trop`}).
      </div>

      <div
        className="ttt-grid"
        role="grid"
        aria-label={`Grille de Tic-Tac-Toe ${instance.size} par ${instance.size}`}
        style={{ '--ttt-size': instance.size } as React.CSSProperties}
      >
        {instance.initialGrid.map((fixed, idx) => {
          const r = Math.floor(idx / instance.size);
          const c = idx % instance.size;
          const isCursor = cursor.r === r && cursor.c === c && !readOnly && !showSolution;
          const isPlayerX = placedSet.has(idx);
          const isSolutionX = showSolution && solutionSet.has(idx);
          const symbol = fixed || (isSolutionX ? 'X' : isPlayerX ? 'X' : '');

          return (
            <button
              key={idx}
              type="button"
              role="gridcell"
              data-row={r}
              data-col={c}
              data-symbol={symbol}
              disabled={fixed !== '' || readOnly || showSolution}
              className={[
                'ttt-cell',
                fixed ? 'ttt-cell-fixed' : 'ttt-cell-playable',
                isCursor ? 'ttt-cell-cursor' : '',
                isPlayerX ? 'ttt-cell-player' : '',
                showSolution && winLineSet.has(idx) ? 'ttt-cell-win' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => {
                setCursor({ r, c });
                toggleCell(idx);
              }}
            >
              {symbol}
            </button>
          );
        })}
      </div>
    </div>
  );
};
```

#### `module-tic-tac-toe/src/ui/ticTacToe.css`

```css
.ttt-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  width: 100%;
}

.ttt-status {
  font-size: 0.92rem;
  color: #334155;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 0.5rem 0.9rem;
  text-align: center;
}

.ttt-grid {
  display: grid;
  grid-template-columns: repeat(var(--ttt-size, 3), minmax(0, 1fr));
  grid-template-rows: repeat(var(--ttt-size, 3), minmax(0, 1fr));
  width: min(100%, 440px);
  aspect-ratio: 1 / 1;
  background: #1e293b;
  gap: 2px;
  padding: 2px;
  border-radius: 10px;
  box-sizing: border-box;
}

.ttt-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: #ffffff;
  font-weight: 800;
  font-size: clamp(1.2rem, calc(12rem / var(--ttt-size, 3)), 2.8rem);
  color: #0f172a;
  cursor: pointer;
  min-width: 0;
  min-height: 0;
  padding: 0;
}

.ttt-cell-fixed {
  background: #f1f5f9;
  color: #475569;
  cursor: default;
}

.ttt-cell-player {
  color: #1d4e89;
  background: #eff6ff;
}

.ttt-cell-cursor {
  outline: 3px solid #d97706;
  outline-offset: -3px;
}

.ttt-cell-win {
  background: #dcfce7;
  color: #166534;
}
```

#### `module-tic-tac-toe/src/ui/TicTacToeView.test.tsx`

```tsx
import React, { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { createSeededRng } from '@nomag/lib';
import {
  createInitialTicTacToePlayState,
  generateTicTacToe,
  type TicTacToePlayState,
} from '../engine/ticTacToeEngine';
import { TicTacToeView } from './TicTacToeView';

describe('TicTacToeView', () => {
  it('toggles X via mouse click and keyboard Space on an empty cell', () => {
    const inst = generateTicTacToe(createSeededRng('ui-ttt'), 1);
    const targetIdx = inst.solutionMoves[0];
    const targetR = Math.floor(targetIdx / inst.size);
    const targetC = targetIdx % inst.size;

    const Harness: React.FC = () => {
      const [state, setState] = useState<TicTacToePlayState>(createInitialTicTacToePlayState);
      return (
        <TicTacToeView
          instance={inst}
          playState={state}
          onChangePlayState={setState}
          readOnly={false}
          showSolution={false}
        />
      );
    };

    const { container } = render(<Harness />);
    const cell = container.querySelector(`[data-row="${targetR}"][data-col="${targetC}"]`)!;
    expect(cell).toHaveAttribute('data-symbol', '');

    fireEvent.click(cell);
    expect(cell).toHaveAttribute('data-symbol', 'X');

    // Retrait au clavier avec Espace (le curseur est déjà sur la case cliquée)
    fireEvent.keyDown(window, { key: ' ' });
    expect(cell).toHaveAttribute('data-symbol', '');
  });
});
```

---

### Étape 4 — Implémenter le rendu PDF (A4 & Solution A6)

#### `module-tic-tac-toe/src/pdf/ticTacToePdf.ts`

```ts
import { PDF_COLORS, type PdfDrawContext, type PdfRect } from '@nomag/lib';
import type { TicTacToeInstance } from '../engine/ticTacToeEngine';

function drawTicTacToeGrid(
  ctx: PdfDrawContext,
  instance: TicTacToeInstance,
  box: PdfRect,
  withSolution: boolean
): void {
  const { size, initialGrid, solutionMoves, winningLine } = instance;
  const solutionSet = new Set(solutionMoves);

  const headerH = withSolution ? 0 : 8;
  if (!withSolution) {
    ctx.text(
      `Placez ${solutionMoves.length} symbole(s) X pour compléter la ligne gagnante unique.`,
      box.x,
      box.y + 1,
      { fontSize: 9.5, weight: 'bold', color: PDF_COLORS.accent }
    );
  }

  const pad = withSolution ? 3 : 8;
  const availW = box.width - pad * 2;
  const availH = box.height - headerH - pad * 2;
  const cell = Math.min(availW / size, availH / size);
  const gridW = cell * size;
  const gridH = cell * size;
  const startX = box.x + (box.width - gridW) / 2;
  const startY = box.y + headerH + (box.height - headerH - gridH) / 2;

  // Cadre extérieur + quadrillage
  ctx.rect(startX, startY, gridW, gridH, {
    fillColor: PDF_COLORS.white,
    strokeColor: PDF_COLORS.black,
    lineWidth: withSolution ? 0.45 : 0.75,
  });

  for (let i = 1; i < size; i++) {
    ctx.line(startX, startY + i * cell, startX + gridW, startY + i * cell, {
      strokeColor: PDF_COLORS.darkGray,
      lineWidth: withSolution ? 0.25 : 0.4,
    });
    ctx.line(startX + i * cell, startY, startX + i * cell, startY + gridH, {
      strokeColor: PDF_COLORS.darkGray,
      lineWidth: withSolution ? 0.25 : 0.4,
    });
  }

  // En solution A6 : surligner la ligne gagnante par un trait translucide arrondi
  if (withSolution && winningLine.length >= 2) {
    const first = winningLine[0];
    const last = winningLine[winningLine.length - 1];
    const x1 = startX + ((first % size) + 0.5) * cell;
    const y1 = startY + (Math.floor(first / size) + 0.5) * cell;
    const x2 = startX + ((last % size) + 0.5) * cell;
    const y2 = startY + (Math.floor(last / size) + 0.5) * cell;
    ctx.line(x1, y1, x2, y2, {
      strokeColor: PDF_COLORS.accent,
      lineWidth: cell * 0.65,
      lineCap: 'round',
      opacity: 0.28,
    });
  }

  // Symboles X et O centrés dans chaque case
  const fontPt = withSolution
    ? Math.max(6, cell * 1.45)
    : Math.max(12, Math.min(28, cell * 1.55));

  for (let idx = 0; idx < initialGrid.length; idx++) {
    const fixed = initialGrid[idx];
    const isAdded = withSolution && solutionSet.has(idx);
    const ch = fixed || (isAdded ? 'X' : '');
    if (!ch) continue;

    const r = Math.floor(idx / size);
    const c = idx % size;
    ctx.centeredText(ch, startX + (c + 0.5) * cell, startY + (r + 0.5) * cell, {
      fontSize: fontPt,
      weight: 'bold',
      color: isAdded ? PDF_COLORS.accent : PDF_COLORS.black,
    });
  }
}

export function renderTicTacToePuzzlePdf(
  ctx: PdfDrawContext,
  instance: TicTacToeInstance,
  box: PdfRect
): void {
  drawTicTacToeGrid(ctx, instance, box, false);
}

export function renderTicTacToeSolutionPdf(
  ctx: PdfDrawContext,
  instance: TicTacToeInstance,
  box: PdfRect
): void {
  drawTicTacToeGrid(ctx, instance, box, true);
}
```

---

### Étape 5 — Créer les points d'entrée `src/index.ts` et `src/standalone.tsx`

#### `module-tic-tac-toe/src/index.ts`

```ts
import type { GameModule } from '@nomag/lib';
import {
  createInitialTicTacToePlayState,
  generateTicTacToe,
  isTicTacToeSolved,
  type TicTacToeInstance,
  type TicTacToePlayState,
} from './engine/ticTacToeEngine';
import { renderTicTacToePuzzlePdf, renderTicTacToeSolutionPdf } from './pdf/ticTacToePdf';
import { TicTacToeView } from './ui/TicTacToeView';

const TIC_TAC_TOE_LOGO_SVG = `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="56" height="56" rx="10" fill="#1D4E89"/>
  <rect x="12" y="12" width="40" height="40" rx="4" fill="#FFFFFF"/>
  <line x1="25.3" y1="14" x2="25.3" y2="50" stroke="#94A3B8" stroke-width="2"/>
  <line x1="38.7" y1="14" x2="38.7" y2="50" stroke="#94A3B8" stroke-width="2"/>
  <line x1="14" y1="25.3" x2="50" y2="25.3" stroke="#94A3B8" stroke-width="2"/>
  <line x1="14" y1="38.7" x2="50" y2="38.7" stroke="#94A3B8" stroke-width="2"/>
  <text x="19" y="23" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="#1D4E89">X</text>
  <text x="32" y="36" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="#1D4E89">X</text>
  <text x="45" y="49" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="#D97706">X</text>
  <circle cx="45" cy="19" r="3.6" stroke="#475569" stroke-width="2.2"/>
</svg>`;

export const ticTacToeModule: GameModule<TicTacToeInstance, TicTacToePlayState> = {
  id: 'tic-tac-toe',
  name: 'Tic-Tac-Toe',
  shortDescription:
    'Trouvez les cases exactes où placer X pour compléter l’unique alignement gagnant.',
  logoSvg: TIC_TAC_TOE_LOGO_SVG,
  info: {
    summary:
      'Variante logique du célèbre morpion : repérez dans une grille pré-remplie l’unique ligne, colonne ou diagonale encore gagnable par X et complétez-la.',
    rules: [
      'Vous jouez les X et ne pouvez remplir que les cases vides.',
      'Une seule ligne, colonne ou diagonale ne contient aucun O.',
      'Placez exactement le nombre de X demandé sur cette ligne pour remporter la partie.',
    ],
    controls: [
      'Au clavier : déplacez la sélection avec les flèches, puis appuyez sur Espace ou Entrée pour poser/retirer un X (Suppr pour effacer).',
      'À la souris ou au tactile : cliquez directement sur une case vide pour poser ou retirer un X.',
    ],
    difficultyNotes: {
      1: 'Grille 3×3 avec 1 coup gagnant immédiat.',
      2: 'Grille 4×4 avec 2 cases à compléter sur la ligne gagnante.',
      3: 'Grille 5×5 dense avec 2 cases manquantes et leurres.',
      4: 'Grille diabolique 6×6 avec 3 cases à repérer parmi de nombreux leurres.',
    },
  },
  generate: generateTicTacToe,
  createInitialPlayState: createInitialTicTacToePlayState,
  isSolved: isTicTacToeSolved,
  renderPuzzlePdf: renderTicTacToePuzzlePdf,
  renderSolutionPdf: renderTicTacToeSolutionPdf,
  GameView: TicTacToeView,
};

export * from './engine/ticTacToeEngine';
export { renderTicTacToePuzzlePdf, renderTicTacToeSolutionPdf } from './pdf/ticTacToePdf';
export { TicTacToeView } from './ui/TicTacToeView';
export default ticTacToeModule;
```

#### `module-tic-tac-toe/src/standalone.tsx`

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ModulePlayer } from '@nomag/lib';
import { ticTacToeModule } from './index';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: '1rem' }}>
      <ModulePlayer module={ticTacToeModule} standalone />
    </div>
  </React.StrictMode>
);
```

---

## 4. Intégration dans le monorepo NoMag

Une fois les fichiers de `module-tic-tac-toe/` créés, il y a **exactement 6 fichiers** du monorepo à mettre à jour :

### 4.1 `/package.json` (racine)

1. Ajouter `"module-tic-tac-toe"` dans `"workspaces"`.
2. Ajouter le script `"dev:tic-tac-toe": "npm run dev -w @nomag/tic-tac-toe"`.
3. Insérer `&& npm run build -w @nomag/tic-tac-toe` dans le script `"build"` **avant** `npm run build -w @nomag/app`.

### 4.2 `/nomag/package.json`

Ajouter la dépendance workspace dans `"dependencies"` :

```json
"@nomag/tic-tac-toe": "*",
```

### 4.3 `/nomag/src/registry/moduleRegistry.ts`

Importer le module et l'ajouter à `INSTALLED_MODULES` :

```ts
import { ticTacToeModule } from '@nomag/tic-tac-toe';

export const INSTALLED_MODULES: GameModule[] = [
  sudokuModule,
  hashiModule,
  crosswordModule,
  logigrammeModule,
  kakuroModule,
  labyrintheModule,
  slitherlinkModule,
  motsMelesModule,
  ticTacToeModule,
];
```

> [!IMPORTANT]
> `createModuleRegistry()` trie automatiquement `INSTALLED_MODULES` par **ordre alphabétique** (après normalisation NFD sans accents + `localeCompare`) et attribue les identifiants hexadécimaux `01`, `02`, ..., `ff`.
> Avec les 8 modules existants + `Tic-Tac-Toe`, l'ordre devient :
> `01` Hashi · `02` Kakuro · `03` Labyrinthe · `04` Logigramme · `05` Mots mêlés · `06` Mots-croisés · `07` Slitherlink · `08` Sudoku · **`09` Tic-Tac-Toe**.
>
> *(Attention si le nom de votre futur module contient un espace ou un tiret : en collation ICU `localeCompare`, l'espace se classe avant le tiret — par exemple `"Mots mêlés"` précède `"Mots-croisés"`.)*

### 4.4 `/nomag/src/magazine/magazine.test.ts`

Mettre à jour la liste alphabétique attendue et le tableau d'identifiants hexadécimaux (`'01'`..`'09'`) dans le test `sorts installed modules alphabetically and assigns 2-char base-16 IDs`.

### 4.5 `/nomag/src/App.test.tsx`

1. Vérifier que la carte lien `<a href="?jeu=tic-tac-toe">Tic-Tac-Toe</a>` apparaît bien sur la page d'accueil.
2. Mettre à jour l'expression régulière du code compact par défaut dans le Magazine Builder (où chaque module est coché par défaut sur le niveau Difficile = `4` avec ratio `1`) :
   ```ts
   expect(screen.getByTestId('magazine-compact-code').textContent).toMatch(
     /-0141-0241-0341-0441-0541-0641-0741-0841-0941-12$/
   );
   ```

### 4.6 `/README.md`

Documenter le nouveau sous-répertoire dans le tableau de structure du workspace et ajouter sa commande `npm run dev:tic-tac-toe # port 5182`.

### 4.7 Lier le nouveau workspace npm

Exécutez à la racine du dépôt :

```bash
# Sans connexion réseau requise si aucune dépendance externe n'a été ajoutée :
npm install --offline --no-audit --no-fund

# (Ou simplement `npm install` si vous avez ajouté de nouvelles dépendances npm)
```

---

## 5. Vérification, tests et contrôle visuel PDF

### 5.1 Vérification automatisée complète

```bash
# 1. Typage TypeScript strict sur tous les packages du workspace
npm run typecheck

# 2. Suite complète des tests unitaires, UI et génération PDF (Vitest)
npm test

# 3. Build de production de tous les modules et de l'agrégateur NoMag
npm run build
```

### 5.2 Test manuel dans le navigateur

```bash
# Tester le module isolé (port 5182)
npm run dev:tic-tac-toe

# Tester le module intégré dans NoMag (catalogue, Challenge du jour, Magazine PDF, port 5173)
npm run dev
```

Points à vérifier manuellement dans le navigateur :
- Navigation clavier complète + souris/tactile,
- Bouton **Pause / Reprendre** (la grille doit être masquée en pause et `readOnly` respecté),
- Persistance : recharger la page conserve la progression en cours,
- **Voir solution** et **Réinitialiser** en bas de page,
- **Challenge du jour** (graine `DDMMYYYY`, masquage du champ Seed),
- **Télécharger PDF** (unitaire) et **Créer un Magazine PDF** (multi-jeux).

### 5.3 Contrôle visuel des PDF générés (recommandé)

Pour vérifier qu'aucun texte ne déborde sur les 4 niveaux (en particulier le niveau `4` *Diabolique*) ni dans les quadrants **Solutions A6**, exécutez un petit script temporaire (hors du dépôt, par ex. dans `/tmp/verify-ttt-pdf.mts`) :

```ts
import fs from 'node:fs';
import { exportMagazinePdf } from '/chemin/vers/nomag/nomag-lib/src/pdf/exporters.ts';
import { ticTacToeModule } from '/chemin/vers/nomag/module-tic-tac-toe/src/index.ts';

const bytes = await exportMagazinePdf({
  title: 'NoMag — Spécial Tic-Tac-Toe',
  seed: 'ttt2026',
  compactCode: 'ttt2026-09f1-4',
  qrPayload: 'https://nomag.app/?m=ttt2026-09f1-4',
  moduleSummaries: [{ name: 'Tic-Tac-Toe', count: 4, difficultyMask: 15 }],
  pages: [
    { pageNumber: 1, module: ticTacToeModule, difficulty: 1, seedSalt: 't1' },
    { pageNumber: 2, module: ticTacToeModule, difficulty: 2, seedSalt: 't2' },
    { pageNumber: 3, module: ticTacToeModule, difficulty: 3, seedSalt: 't3' },
    { pageNumber: 4, module: ticTacToeModule, difficulty: 4, seedSalt: 't4' },
  ],
});

fs.writeFileSync('/tmp/sample-ttt.pdf', bytes);
```

Puis générez et inspectez les pages PNG :

```bash
npx vite-node --root / /tmp/verify-ttt-pdf.mts
pdftoppm -png -r 110 /tmp/sample-ttt.pdf /tmp/ttt-page
# Ouvrir /tmp/ttt-page-1.png .. /tmp/ttt-page-6.png (couverture, 4 grilles A4, page solutions A6)
```

---

## 6. Déploiement en production

NoMag est une **application 100 % statique côté client** : la génération des grilles, les solveurs, le rendu PDF (`pdf-lib`) et les QR codes s'exécutent intégralement dans le navigateur. Aucun serveur applicatif Node.js ni base de données n'est requis en production.

### 6.1 Produire les bundles de production

```bash
npm run typecheck && npm test && npm run build
```

Artefacts générés :
- **Application complète NoMag** : `nomag/dist/` (`index.html` + `assets/*`)
- **Module autonome** *(uniquement si vous souhaitez héberger le jeu seul sur un sous-domaine dédié)* : `module-tic-tac-toe/dist/`

Prévisualisation locale du build de production avant mise en ligne :

```bash
npm run preview -w @nomag/app   # http://localhost:4173
```

### 6.2 Options d'hébergement

#### Option A — Serveur web statique (Nginx)

Copiez le contenu de `nomag/dist/` vers `/var/www/nomag/` et configurez :

```nginx
server {
    listen 80;
    server_name nomag.example.com;
    root /var/www/nomag;
    index index.html;

    # Cache long sur les assets hashés par Vite
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Pas de cache agressif sur index.html afin que les nouveaux modules soient visibles immédiatement
    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    # Fallback SPA préservant les query strings (?jeu=..., ?mode=daily, ?m=...)
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

#### Option B — Plateformes statiques (Netlify / Vercel / Cloudflare Pages / GitHub Pages)

- **Commande de build** : `npm run build`
- **Répertoire publié** : `nomag/dist`
- **Version Node.js** : `22` (ou `20`)
- *(Note pour GitHub Pages en sous-chemin `/<repo>/`)* : si l'application n'est pas servie à la racine `/`, définissez `base: '/<repo>/'` dans `nomag/vite.config.ts` ou passez `npx vite build --base=/<repo>/`.

#### Option C — Conteneur Docker (multi-stage minimal)

```dockerfile
# Étape 1 : build du monorepo
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY nomag-lib ./nomag-lib
COPY nomag ./nomag
COPY module-* ./
RUN npm ci && npm run build

# Étape 2 : image statique légère
FROM nginx:alpine
COPY --from=builder /app/nomag/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### 6.3 Points d'attention en production (QR Codes & rétrocompatibilité)

> [!WARNING]
> **Impact sur les codes QR existants** : les identifiants hexadécimaux (`01`..`ff`) dans le code compact des magazines (`<seed>-<idHex2><diff><ratio>-...-<nbpages>`) sont dérivés du tri alphabétique des modules enregistrés.
> Si vous déployez un nouveau module dont le nom s'intercale *avant* des modules existants (par ex. `Bataille navale` avant `Hashi`), les codes QR imprimés sur d'anciens magazines pointeront vers des identifiants décalés.
> Avant de déployer en production publique, vérifiez si une compatibilité stricte des anciens QR codes est requise pour vos lecteurs.

---

## 7. Checklist finale et pièges fréquents

### Checklist (Humain & Agent IA)

- [ ] Dossier dédié `module-<slug>/` créé avec `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`.
- [ ] Port `dev` unique attribué (`5182`, `5183`, ...) et alias `@nomag/lib` configuré dans `vite.config.ts` et `tsconfig.json`.
- [ ] Moteur `src/engine/*` 100 % déterministe (aucun `Math.random()` ni `Date.now()`), sans import React, couvrant les **4 difficultés `1..4`**.
- [ ] `TPlayState` 100 % sérialisable en JSON + fonction de normalisation.
- [ ] Vue `src/ui/*View.tsx` respectant `GameViewProps` (`onChangePlayState`, `readOnly`, `showSolution`), jouable **clavier + souris/tactile**, ignorant les événements clavier dans `<input>`/`<textarea>`/`<select>`.
- [ ] Rendu PDF `src/pdf/*Pdf.ts` utilisant exclusivement `PdfDrawContext` et `PdfColor` (`{ r, g, b }`), vérifié visuellement en A4 et A6 sur les 4 niveaux.
- [ ] `src/index.ts` renseignant `id`, `name`, `shortDescription`, `logoSvg` et `info` (dont les 4 clés `difficultyNotes[1..4]`).
- [ ] Tests unitaires (`engine/*.test.ts`) et UI (`ui/*.test.tsx` avec `import '@testing-library/jest-dom/vitest';`) écrits et verts.
- [ ] Intégration effectuée dans `/package.json`, `/nomag/package.json`, `/nomag/src/registry/moduleRegistry.ts`, `/nomag/src/magazine/magazine.test.ts`, `/nomag/src/App.test.tsx`, `/README.md`.
- [ ] `npm install --offline --no-audit --no-fund`, `npm run typecheck`, `npm test` et `npm run build` tous sortis avec le code `0`.

### Pièges fréquents à éviter

| Piège | Solution |
| :--- | :--- |
| `Property 'toHaveClass' does not exist` au `typecheck` | Ajouter `import '@testing-library/jest-dom/vitest';` en haut de chaque `*.test.tsx`. |
| `Property 'onChange' / 'paused' does not exist` | Les props exactes de `GameViewProps` sont `onChangePlayState` et `readOnly` (pas `onChange` ni `paused`). |
| Couleurs PDF sous forme de tuple `[r, g, b]` | `PdfColor` est un objet `{ r: 0..1, g: 0..1, b: 0..1 }`. Les gris disponibles dans `PDF_COLORS` sont `darkGray`, `gray`, `lightGray`, `veryLightGray`. |
| Case à cocher ou icône décalée verticalement dans le PDF | Dans `ctx.text(str, x, y)`, `y` est le **haut** de la ligne (pas la baseline). Utiliser `ctx.centeredText` pour centrer dans une cellule. |
| Grille web qui se déforme lorsqu'on saisit un symbole | Utiliser `grid-template-columns: repeat(N, minmax(0, 1fr))`, `aspect-ratio: 1 / 1` et `min-width: 0; min-height: 0;` sur les cellules. |
| Échec de `magazine.test.ts` après ajout | Mettre à jour l'ordre alphabétique exact retourné par `localeCompare` et le tableau `hexId`. |
| Échec de `App.test.tsx` après ajout | Ajouter la vérification du lien `?jeu=<slug>` et mettre à jour la regex du code compact par défaut (`-0141-...-<lastHex>41-12$`). |

---

## 8. Modèle de prompt pour déléguer un module à un agent IA

Vous pouvez réutiliser ce modèle tel quel pour demander à un agent IA d'implémenter un futur jeu dans NoMag :

```markdown
Ajoute un nouveau module de jeu « <Nom du jeu> » (`module-<slug>/`, `@nomag/<slug>`) dans NoMag en suivant strictement les conventions décrites dans `generation_module.md`.

Spécifications du jeu :
- Règles : <décrire les règles et la condition de victoire / unicité>
- 4 niveaux de difficulté :
  1. Facile : <taille / paramètres>
  2. Intermédiaire : <taille / paramètres>
  3. Difficile : <taille / paramètres>
  4. Diabolique : <taille / paramètres>
- Contrôles web :
  - Clavier : <touches et comportements attendus>
  - Souris / tactile : <interactions attendues>
- Rendu PDF : <éléments attendus en A4 et en solution A6>

Termine en exécutant `npm run typecheck`, `npm test`, `npm run build` ainsi qu'une vérification visuelle des pages PDF générées (A4 + A6) sur les 4 niveaux.
```
