import type { Difficulty, SeededRng } from '@nomag/lib';
import rawWords from '../../data/words.json';

export interface WordBankEntry {
  w: string;
  display: string;
  theme: string;
}

export interface MotsMelesWord {
  id: string;
  /** Mot normalisé A-Z présent dans la grille */
  word: string;
  /** Forme affichée avec accents français (ex. "ÉTOILE") */
  display: string;
  row: number;
  col: number;
  dr: -1 | 0 | 1;
  dc: -1 | 0 | 1;
  length: number;
  /** Indice de couleur pastel (0..7) pour l'entourage */
  colorIndex: number;
}

export interface MotsMelesInstance {
  rows: number;
  cols: number;
  /** Tableau linéaire rows * cols de lettres majuscules A..Z */
  grid: string[];
  /** Liste triée alphabétiquement des mots à trouver */
  words: MotsMelesWord[];
  themeLabel: string;
  difficulty: Difficulty;
}

export interface MotsMelesPlayState {
  /** Identifiants des mots trouvés */
  foundIds: string[];
}

export type ArrowKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export interface Direction2D {
  dr: -1 | 0 | 1;
  dc: -1 | 0 | 1;
}

const ALL_WORDS: readonly WordBankEntry[] = rawWords.entries as WordBankEntry[];

export function getMotsMelesWordBankStats(): { count: number; license: string } {
  return { count: ALL_WORDS.length, license: rawWords.license };
}

const ALL_8_DIRS: readonly Direction2D[] = [
  { dr: 0, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: 1 },
  { dr: -1, dc: 1 },
  { dr: 0, dc: -1 },
  { dr: -1, dc: 0 },
  { dr: -1, dc: -1 },
  { dr: 1, dc: -1 },
];

const FORWARD_4_DIRS: readonly Direction2D[] = [
  { dr: 0, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: 1 },
  { dr: -1, dc: 1 },
];

const MEDIUM_6_DIRS: readonly Direction2D[] = [
  { dr: 0, dc: 1 },
  { dr: 0, dc: -1 },
  { dr: 1, dc: 0 },
  { dr: -1, dc: 0 },
  { dr: 1, dc: 1 },
  { dr: -1, dc: 1 },
];

// Fréquences réalistes des lettres en français pour le remplissage naturel
const FRENCH_FILL_ALPHABET =
  'EEEEEEEEEEEEAAAAAAAAAIIIIIIIISSSSSSSNNNNNNNRRRRRRRTTTTTTTOOOOOOLLLLLLUUUUUUDDDDCCCCMMMMPPPVVVBBGGFFHHQZJXYKW';

const PRESETS: Record<
  Difficulty,
  {
    rows: number;
    cols: number;
    targetWords: number;
    minLen: number;
    maxLen: number;
    dirs: readonly Direction2D[];
    decoyRate: number;
  }
> = {
  1: { rows: 10, cols: 10, targetWords: 8, minLen: 4, maxLen: 7, dirs: FORWARD_4_DIRS, decoyRate: 0.1 },
  2: { rows: 12, cols: 12, targetWords: 12, minLen: 4, maxLen: 8, dirs: MEDIUM_6_DIRS, decoyRate: 0.25 },
  3: { rows: 15, cols: 15, targetWords: 16, minLen: 5, maxLen: 9, dirs: ALL_8_DIRS, decoyRate: 0.5 },
  4: { rows: 18, cols: 18, targetWords: 24, minLen: 5, maxLen: 10, dirs: ALL_8_DIRS, decoyRate: 0.78 },
};

function reverseStr(s: string): string {
  return s.split('').reverse().join('');
}

function hasSubstringConflict(candidate: string, chosen: readonly string[]): boolean {
  const rev = reverseStr(candidate);
  for (const w of chosen) {
    if (w.includes(candidate) || candidate.includes(w) || w.includes(rev) || rev.includes(w)) {
      return true;
    }
  }
  return false;
}

/** Compte toutes les occurrences d'un mot dans les 8 directions de la grille. */
function countOccurrencesInGrid(
  rows: number,
  cols: number,
  grid: readonly string[],
  word: string
): number {
  const len = word.length;
  let count = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r * cols + c] !== word[0]) continue;
      for (const { dr, dc } of ALL_8_DIRS) {
        const endR = r + dr * (len - 1);
        const endC = c + dc * (len - 1);
        if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;
        let ok = true;
        for (let k = 1; k < len; k++) {
          if (grid[(r + dr * k) * cols + (c + dc * k)] !== word[k]) {
            ok = false;
            break;
          }
        }
        if (ok) count++;
      }
    }
  }
  return count;
}

/**
 * Génère une grille de Mots mêlés 100 % déterministe, calibrée sur les 4 niveaux,
 * sans sous-mots ambigus ni occurrences accidentelles en double.
 */
export function generateMotsMeles(rng: SeededRng, difficulty: Difficulty): MotsMelesInstance {
  const { rows, cols, targetWords, minLen, maxLen, dirs, decoyRate } = PRESETS[difficulty];

  // Sélectionner 1 thème (Facile) ou plusieurs thèmes variés pour les grandes grilles
  const allThemes = Array.from(new Set(ALL_WORDS.map((e) => e.theme)));
  const shuffledThemes = rng.shuffle(allThemes);
  const chosenThemes =
    difficulty === 1
      ? shuffledThemes.slice(0, 1)
      : difficulty === 2
        ? shuffledThemes.slice(0, 2)
        : shuffledThemes.slice(0, 4);

  const primaryPool = ALL_WORDS.filter(
    (e) => chosenThemes.includes(e.theme) && e.w.length >= minLen && e.w.length <= maxLen
  );
  const fallbackPool = ALL_WORDS.filter(
    (e) => !chosenThemes.includes(e.theme) && e.w.length >= minLen && e.w.length <= maxLen
  );

  // Trier en privilégiant d'abord les mots plus longs pour un meilleur maillage
  const orderedCandidates = [
    ...rng.shuffle(primaryPool).sort((a, b) => b.w.length - a.w.length),
    ...rng.shuffle(fallbackPool).sort((a, b) => b.w.length - a.w.length),
  ];

  const grid = new Array<string>(rows * cols).fill('');
  const locked = new Uint8Array(rows * cols);
  const placed: MotsMelesWord[] = [];
  const chosenNorms: string[] = [];

  // Compteur d'usage de chaque direction pour garantir un mélange équilibré des 8 sens
  const dirUsage = new Map<string, number>();
  const dirKey = (d: Direction2D) => `${d.dr},${d.dc}`;

  for (const entry of orderedCandidates) {
    if (placed.length >= targetWords) break;
    if (hasSubstringConflict(entry.w, chosenNorms)) continue;

    const len = entry.w.length;
    const placements: { r: number; c: number; dr: -1 | 0 | 1; dc: -1 | 0 | 1; score: number }[] = [];

    for (const d of dirs) {
      const usedCount = dirUsage.get(dirKey(d)) ?? 0;
      for (let r = 0; r < rows; r++) {
        const endR = r + d.dr * (len - 1);
        if (endR < 0 || endR >= rows) continue;
        for (let c = 0; c < cols; c++) {
          const endC = c + d.dc * (len - 1);
          if (endC < 0 || endC >= cols) continue;

          let ok = true;
          let overlaps = 0;
          for (let k = 0; k < len; k++) {
            const cur = grid[(r + d.dr * k) * cols + (c + d.dc * k)];
            if (cur !== '' && cur !== entry.w[k]) {
              ok = false;
              break;
            }
            if (cur === entry.w[k]) overlaps++;
          }
          if (!ok) continue;

          // Privilégier les croisements + l'équilibre entre toutes les directions autorisées
          const diagBonus = d.dr !== 0 && d.dc !== 0 ? 1.4 : 0;
          const reverseBonus = d.dr < 0 || d.dc < 0 ? 0.8 : 0;
          const score = overlaps * 5 + diagBonus + reverseBonus - usedCount * 1.8 + rng.next() * 2.2;
          placements.push({ r, c, dr: d.dr, dc: d.dc, score });
        }
      }
    }

    if (placements.length === 0) continue;
    placements.sort((a, b) => b.score - a.score);
    const chosen = placements[0];

    for (let k = 0; k < len; k++) {
      const idx = (chosen.r + chosen.dr * k) * cols + (chosen.c + chosen.dc * k);
      grid[idx] = entry.w[k];
      locked[idx] = 1;
    }

    const dk = `${chosen.dr},${chosen.dc}`;
    dirUsage.set(dk, (dirUsage.get(dk) ?? 0) + 1);
    chosenNorms.push(entry.w);
    placed.push({
      id: `w-${placed.length}`,
      word: entry.w,
      display: entry.display,
      row: chosen.r,
      col: chosen.c,
      dr: chosen.dr,
      dc: chosen.dc,
      length: len,
      colorIndex: placed.length % 8,
    });
  }

  // Construire le pool de lettres leurres à partir des mots cachés
  const decoyLetters = placed.map((w) => w.word).join('') || 'AEIOURSTNL';

  // En Difficile / Diabolique, semer quelques amorces trompeuses (2-3 premières lettres) dans les zones vides
  if (difficulty >= 3) {
    const decoyAttempts = difficulty === 4 ? 30 : 12;
    for (let i = 0; i < decoyAttempts; i++) {
      const w = rng.pick(placed);
      const fragLen = Math.min(3, w.length - 1);
      const frag = w.word.slice(0, fragLen);
      const d = rng.pick(dirs);
      const r = rng.int(0, rows - 1);
      const c = rng.int(0, cols - 1);
      const endR = r + d.dr * (fragLen - 1);
      const endC = c + d.dc * (fragLen - 1);
      if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;
      let canFit = true;
      for (let k = 0; k < fragLen; k++) {
        if (grid[(r + d.dr * k) * cols + (c + d.dc * k)] !== '') {
          canFit = false;
          break;
        }
      }
      if (canFit) {
        for (let k = 0; k < fragLen; k++) {
          grid[(r + d.dr * k) * cols + (c + d.dc * k)] = frag[k];
        }
      }
    }
  }

  // Compléter toutes les cases encore vides
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === '') {
      if (rng.bool(decoyRate)) {
        grid[i] = decoyLetters[rng.int(0, decoyLetters.length - 1)];
      } else {
        grid[i] = FRENCH_FILL_ALPHABET[rng.int(0, FRENCH_FILL_ALPHABET.length - 1)];
      }
    }
  }

  // Passe anti-doublon : garantir que chaque mot caché n'apparaît qu'une seule fois
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let pass = 0; pass < 6; pass++) {
    let fixedAny = false;
    for (const pw of placed) {
      if (countOccurrencesInGrid(rows, cols, grid, pw.word) <= 1) continue;
      // Localiser une occurrence qui ne correspond pas à la position officielle et muter une case non verrouillée
      const len = pw.word.length;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          for (const d of ALL_8_DIRS) {
            if (r === pw.row && c === pw.col && d.dr === pw.dr && d.dc === pw.dc) continue;
            const endR = r + d.dr * (len - 1);
            const endC = c + d.dc * (len - 1);
            if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;
            let matches = true;
            for (let k = 0; k < len; k++) {
              if (grid[(r + d.dr * k) * cols + (c + d.dc * k)] !== pw.word[k]) {
                matches = false;
                break;
              }
            }
            if (!matches) continue;
            for (let k = 0; k < len; k++) {
              const idx = (r + d.dr * k) * cols + (c + d.dc * k);
              if (!locked[idx]) {
                const cur = grid[idx];
                grid[idx] = alphabet[(alphabet.indexOf(cur) + 7) % 26];
                fixedAny = true;
                break;
              }
            }
          }
        }
      }
    }
    if (!fixedAny) break;
  }

  // Trier la liste affichée par ordre alphabétique français
  const sortedWords = [...placed].sort((a, b) => a.display.localeCompare(b.display, 'fr'));
  sortedWords.forEach((w, idx) => {
    w.colorIndex = idx % 8;
  });

  const themeLabel =
    difficulty === 1
      ? chosenThemes[0]
      : difficulty === 2
        ? chosenThemes.join(' & ')
        : 'Thèmes variés';

  return {
    rows,
    cols,
    grid,
    words: sortedWords,
    themeLabel,
    difficulty,
  };
}

// ============================================================================
// Utilitaires de sélection directionnelle (clavier & souris) et validation
// ============================================================================

export function getWordCells(word: MotsMelesWord): { r: number; c: number }[] {
  const cells: { r: number; c: number }[] = [];
  for (let k = 0; k < word.length; k++) {
    cells.push({ r: word.row + word.dr * k, c: word.col + word.dc * k });
  }
  return cells;
}

/**
 * Retourne toutes les cases du rayon partant de (startR, startC) dans la direction (dr, dc)
 * jusqu'au bord de la grille.
 */
export function getRayCells(
  rows: number,
  cols: number,
  startR: number,
  startC: number,
  dr: number,
  dc: number
): { r: number; c: number }[] {
  const out: { r: number; c: number }[] = [{ r: startR, c: startC }];
  if (dr === 0 && dc === 0) return out;
  let r = startR + dr;
  let c = startC + dc;
  while (r >= 0 && r < rows && c >= 0 && c < cols) {
    out.push({ r, c });
    r += dr;
    c += dc;
  }
  return out;
}

/**
 * Retourne la direction par défaut lorsqu'on ancre une lettre avec Espace :
 * horizontale vers la droite (0, +1), ou vers la gauche (0, -1) si l'ancre est sur le bord droit.
 */
export function getDefaultAnchorDirection(
  cols: number,
  anchorC: number
): Direction2D {
  return anchorC < cols - 1 ? { dr: 0, dc: 1 } : { dr: 0, dc: -1 };
}

/**
 * Calcule la nouvelle direction parmi les 8 possibles lors d'un appui fléché en mode sélection de direction :
 * - Si deux flèches orthogonales sont maintenues simultanément (ex. Bas + Droite) -> diagonale directe (1, 1)
 * - Si le joueur enchaîne deux flèches perpendiculaires (ex. Bas puis Droite) -> combine en diagonale (1, 1)
 * - Si déjà en diagonale et appui sur une composante déjà active -> revient à cette direction cardinale pure.
 */
export function computeNextKeyboardDirection(
  current: Direction2D,
  userPicked: boolean,
  key: ArrowKey,
  heldArrows: ReadonlySet<ArrowKey>
): { dir: Direction2D; userPicked: boolean } {
  // 1. Vérifier d'abord un accord simultané de touches maintenues
  const vHeld =
    (heldArrows.has('ArrowDown') ? 1 : 0) - (heldArrows.has('ArrowUp') ? 1 : 0);
  const hHeld =
    (heldArrows.has('ArrowRight') ? 1 : 0) - (heldArrows.has('ArrowLeft') ? 1 : 0);

  if (vHeld !== 0 && hHeld !== 0) {
    return {
      dir: { dr: vHeld as -1 | 0 | 1, dc: hHeld as -1 | 0 | 1 },
      userPicked: true,
    };
  }

  const keyDr: -1 | 0 | 1 = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
  const keyDc: -1 | 0 | 1 = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;

  // Premier appui fléché après Espace : adopte directement la direction de la flèche
  if (!userPicked) {
    return { dir: { dr: keyDr, dc: keyDc }, userPicked: true };
  }

  const isCurrentDiag = current.dr !== 0 && current.dc !== 0;

  if (!isCurrentDiag) {
    // Si la nouvelle flèche est perpendiculaire à la direction cardinale actuelle -> diagonale combinée !
    if (keyDr !== 0 && current.dr === 0 && current.dc !== 0) {
      return { dir: { dr: keyDr, dc: current.dc }, userPicked: true };
    }
    if (keyDc !== 0 && current.dc === 0 && current.dr !== 0) {
      return { dir: { dr: current.dr, dc: keyDc }, userPicked: true };
    }
    // Même axe (identique ou opposé) -> direction cardinale pure de la flèche
    return { dir: { dr: keyDr, dc: keyDc }, userPicked: true };
  }

  // Actuellement en diagonale :
  if (keyDr !== 0) {
    // Ré-appuyer sur la composante verticale déjà active -> bascule en vertical pur ; sinon inverse l'axe vertical
    if (keyDr === current.dr) return { dir: { dr: keyDr, dc: 0 }, userPicked: true };
    return { dir: { dr: keyDr, dc: current.dc }, userPicked: true };
  }
  if (keyDc === current.dc) return { dir: { dr: 0, dc: keyDc }, userPicked: true };
  return { dir: { dr: current.dr, dc: keyDc }, userPicked: true };
}

/**
 * Calcule la direction parmi les 8 possibles correspondant au glisser souris de l'ancre vers (targetR, targetC).
 */
export function snapPointerDirection(
  anchorR: number,
  anchorC: number,
  targetR: number,
  targetC: number
): Direction2D | null {
  const dy = targetR - anchorR;
  const dx = targetC - anchorC;
  if (dy === 0 && dx === 0) return null;
  const angle = Math.atan2(dy, dx);
  const octant = Math.round(angle / (Math.PI / 4));
  const rad = octant * (Math.PI / 4);
  const dr = Math.round(Math.sin(rad)) as -1 | 0 | 1;
  const dc = Math.round(Math.cos(rad)) as -1 | 0 | 1;
  if (dr === 0 && dc === 0) return null;
  return { dr, dc };
}

/**
 * Identifie si un mot encore non trouvé de la liste commence exactement sur (anchorR, anchorC)
 * dans la direction (dr, dc).
 */
export function findWordAlongRay(
  instance: MotsMelesInstance,
  foundIds: readonly string[],
  anchorR: number,
  anchorC: number,
  dr: -1 | 0 | 1,
  dc: -1 | 0 | 1
): MotsMelesWord | null {
  const foundSet = new Set(foundIds);
  // 1. Correspondance exacte sur (row, col, dr, dc)
  for (const w of instance.words) {
    if (foundSet.has(w.id)) continue;
    if (w.row === anchorR && w.col === anchorC && w.dr === dr && w.dc === dc) {
      return w;
    }
  }
  // 2. Correspondance par préfixe de lettres du rayon (ex. si un palindrome est sélectionné à l'envers)
  const ray = getRayCells(instance.rows, instance.cols, anchorR, anchorC, dr, dc);
  const rayStr = ray.map(({ r, c }) => instance.grid[r * instance.cols + c]).join('');
  for (const w of instance.words) {
    if (foundSet.has(w.id)) continue;
    if (rayStr.startsWith(w.word)) {
      return w;
    }
  }
  return null;
}

export function createInitialMotsMelesPlayState(): MotsMelesPlayState {
  return { foundIds: [] };
}

export function normalizeMotsMelesPlayState(
  instance: MotsMelesInstance,
  playState: MotsMelesPlayState | null | undefined
): MotsMelesPlayState {
  if (!playState || !Array.isArray(playState.foundIds)) {
    return createInitialMotsMelesPlayState();
  }
  const validIds = new Set(instance.words.map((w) => w.id));
  const clean = playState.foundIds.filter((id) => validIds.has(id));
  return { foundIds: Array.from(new Set(clean)) };
}

export function isMotsMelesSolved(
  instance: MotsMelesInstance,
  playState: MotsMelesPlayState
): boolean {
  const safe = normalizeMotsMelesPlayState(instance, playState);
  return instance.words.length > 0 && safe.foundIds.length === instance.words.length;
}
