import type { Difficulty, SeededRng } from '@nomag/lib';

export interface KakuroCell {
  type: 'wall' | 'white';
  /** Indice somme horizontale (triangle haut-droit) si un mot blanc commence à droite */
  across?: number;
  /** Indice somme verticale (triangle bas-gauche) si un mot blanc commence en dessous */
  down?: number;
}

export interface KakuroRun {
  id: string;
  direction: 'H' | 'V';
  clueRow: number;
  clueCol: number;
  sum: number;
  /** Indices linéaires (r * cols + c) des cases blanches composant ce bloc */
  cells: number[];
}

export interface KakuroInstance {
  rows: number;
  cols: number;
  cells: KakuroCell[];
  /** 0 sur les murs, 1..9 sur les cases blanches (solution unique) */
  solution: number[];
  runs: KakuroRun[];
  difficulty: Difficulty;
}

export interface KakuroPlayState {
  /** 0 = vide ou mur, 1..9 = chiffre saisi par le joueur */
  values: number[];
  /** Masque 9 bits (bit d-1) des candidats par case blanche */
  candidates: number[];
  history?: { values: number[]; candidates: number[] }[];
}

// ============================================================================
// Précalcul des 512 sous-ensembles de {1..9} regroupés par (longueur, somme)
// ============================================================================

const SUBSETS_BY_LEN_SUM: number[][][] = Array.from({ length: 10 }, () =>
  Array.from({ length: 46 }, () => [])
);

for (let mask = 0; mask < 512; mask++) {
  let len = 0;
  let sum = 0;
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << (d - 1))) {
      len++;
      sum += d;
    }
  }
  SUBSETS_BY_LEN_SUM[len][sum].push(mask);
}

/**
 * Retourne le masque de bits des chiffres encore autorisés dans un bloc
 * ayant `remLen` cases vides, une somme restante `remSum` et des chiffres déjà posés `usedMask`.
 */
function allowedDigitsForRun(remLen: number, remSum: number, usedMask: number): number {
  if (remLen === 0) return remSum === 0 ? 0 : -1;
  if (remSum < 0 || remSum > 45 || remLen < 0 || remLen > 9) return 0;
  const list = SUBSETS_BY_LEN_SUM[remLen][remSum];
  let union = 0;
  for (let i = 0; i < list.length; i++) {
    const sub = list[i];
    if ((sub & usedMask) === 0) {
      union |= sub;
    }
  }
  return union;
}

function popcount9(mask: number): number {
  let m = mask & 0x1ff;
  let c = 0;
  while (m !== 0) {
    m &= m - 1;
    c++;
  }
  return c;
}

// ============================================================================
// Construction et validation de masques Kakuro propres & connexes
// ============================================================================

function validateKakuroMask(
  rows: number,
  cols: number,
  isWhite: readonly boolean[],
  maxRunLen: number,
  minWhiteCells: number
): boolean {
  let whiteCount = 0;
  let firstWhite = -1;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (!isWhite[idx]) continue;
      if (r === 0 || c === 0) return false;
      whiteCount++;
      if (firstWhite === -1) firstWhite = idx;
    }
  }
  if (whiteCount < minWhiteCells || firstWhite === -1) return false;

  // Vérifier que chaque bloc horizontal et vertical a une longueur dans [2, maxRunLen]
  for (let r = 1; r < rows; r++) {
    let c = 1;
    while (c < cols) {
      if (!isWhite[r * cols + c]) {
        c++;
        continue;
      }
      let len = 0;
      while (c < cols && isWhite[r * cols + c]) {
        len++;
        c++;
      }
      if (len < 2 || len > maxRunLen) return false;
    }
  }

  for (let c = 1; c < cols; c++) {
    let r = 1;
    while (r < rows) {
      if (!isWhite[r * cols + c]) {
        r++;
        continue;
      }
      let len = 0;
      while (r < rows && isWhite[r * cols + c]) {
        len++;
        r++;
      }
      if (len < 2 || len > maxRunLen) return false;
    }
  }

  // Vérifier la connexité globale des cases blanches
  const vis = new Uint8Array(rows * cols);
  const stack = [firstWhite];
  vis[firstWhite] = 1;
  let seen = 1;
  while (stack.length > 0) {
    const u = stack.pop()!;
    const r = Math.floor(u / cols);
    const c = u % cols;
    const nbs = [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ];
    for (const [nr, nc] of nbs) {
      if (nr >= 1 && nr < rows && nc >= 1 && nc < cols) {
        const ni = nr * cols + nc;
        if (isWhite[ni] && !vis[ni]) {
          vis[ni] = 1;
          seen++;
          stack.push(ni);
        }
      }
    }
  }

  return seen === whiteCount;
}

/**
 * Gabarits d'intérieur (rows-1 x cols-1) garantis valides et symétriques,
 * combinés aux 8 symétries du carré pour une grande variété géométrique.
 */
const INTERIOR_TEMPLATES: Record<Difficulty, string[][]> = {
  // 5x5 -> grille 6x6 (tous les blocs de longueur 2..5)
  1: [
    ['..###', '....#', '#....', '#....', '###..'],
    ['#..##', '....#', '..#..', '#....', '##..#'],
    ['...##', '....#', '#...#', '#....', '##...'],
    ['..#..', '.....', '..#..', '.....', '..#..'],
    ['..###', '.....', '..#..', '.....', '###..'],
  ],
  // 7x7 -> grille 8x8 (tous les blocs de longueur 2..5)
  2: [
    ['..##...', '...#...', '....###', '#.....#', '###....', '...#...', '...##..'],
    ['...##..', '...#...', '.....##', '#.....#', '##.....', '...#...', '..##...'],
    ['..#..##', '....#..', '....#..', '###....', '..#....', '..#....', '##..#..'],
    ['..##..#', '.....##', '...#...', '#.....#', '...#...', '##.....', '#..##..'],
  ],
  // 9x9 -> grille 10x10 (tous les blocs de longueur 2..6)
  3: [
    [
      '..##...##',
      '....#....',
      '.....#...',
      '#....#...',
      '##.....##',
      '...#....#',
      '...#.....',
      '....#....',
      '##...##..',
    ],
    [
      '...##..##',
      '...#....#',
      '.....#...',
      '##....#..',
      '....#....',
      '..#....##',
      '...#.....',
      '#....#...',
      '##..##...',
    ],
    [
      '..#...###',
      '.....#...',
      '..#......',
      '#....#...',
      '###...###',
      '...#....#',
      '......#..',
      '...#.....',
      '###...#..',
    ],
  ],
  // 12x12 -> grille 13x13 (gabarits Nikoli sans bloc blanc 3x3, 78..90 cases blanches, blocs jusqu'à 7 cases)
  4: [
    [
      '#########..#',
      '#..###..#..#',
      '#..##...#..#',
      '.......#..##',
      '..#...#..###',
      '...#......##',
      '##......#...',
      '###..#...#..',
      '##..#.......',
      '#..#...##..#',
      '#..#..###..#',
      '#..#########',
    ],
    [
      '##..#...####',
      '#...#...####',
      '..#####.....',
      '..######....',
      '..####....##',
      '..###.......',
      '.......###..',
      '##....####..',
      '....######..',
      '.....#####..',
      '####...#...#',
      '####...#..##',
    ],
    [
      '###....#####',
      '###.....##..',
      '##..##..#...',
      '##..#..#..##',
      '#####.......',
      '..#...#.....',
      '.....#...#..',
      '.......#####',
      '##..#..#..##',
      '...#..##..##',
      '..##.....###',
      '#####....###',
    ],
    [
      '##..#......#',
      '##..#......#',
      '##.....#..##',
      '###..#...#..',
      '#..###......',
      '#..##...#..#',
      '#..#...##..#',
      '......###..#',
      '..#...#..###',
      '##..#.....##',
      '#......#..##',
      '#......#..##',
    ],
  ],
};

function transformTemplate(lines: readonly string[], sym: number): boolean[][] {
  const n = lines.length;
  const rot = sym % 4;
  const flip = sym >= 4;
  const out: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let nr = r;
      let nc = c;
      if (flip) nc = n - 1 - nc;
      for (let k = 0; k < rot; k++) {
        const tmp = nr;
        nr = nc;
        nc = n - 1 - tmp;
      }
      out[nr][nc] = lines[r][c] === '.';
    }
  }
  return out;
}

function buildMaskFromTemplate(
  difficulty: Difficulty,
  rng: SeededRng
): { rows: number; cols: number; isWhite: boolean[] } {
  const presets = INTERIOR_TEMPLATES[difficulty];
  const maxRunLen = difficulty === 1 ? 5 : 7;

  // Essayer d'abord les templates transformés + éventuellement une petite sculpture procédurale
  const orderedIndices = rng.shuffle(Array.from({ length: presets.length }, (_, i) => i));
  for (const tIdx of orderedIndices) {
    const sym = rng.int(0, 7);
    const interior = transformTemplate(presets[tIdx], sym);
    const n = interior.length;
    const rows = n + 1;
    const cols = n + 1;
    const isWhite = new Array<boolean>(rows * cols).fill(false);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        isWhite[(r + 1) * cols + (c + 1)] = interior[r][c];
      }
    }

    if (!validateKakuroMask(rows, cols, isWhite, maxRunLen, 12)) continue;

    // Petite variation procédurale optionnelle (ajout de 1 à 2 murs symétriques si valide)
    const minWhite = difficulty === 1 ? 14 : difficulty === 2 ? 26 : difficulty === 3 ? 42 : 72;
    const candidates = rng.shuffle(
      Array.from({ length: n * n }, (_, i) => ({ r: Math.floor(i / n) + 1, c: (i % n) + 1 }))
    );
    let carved = 0;
    for (const pt of candidates) {
      if (carved >= 2) break;
      const idx1 = pt.r * cols + pt.c;
      const r2 = rows - pt.r;
      const c2 = cols - pt.c;
      const idx2 = r2 * cols + c2;
      if (!isWhite[idx1] || !isWhite[idx2]) continue;

      isWhite[idx1] = false;
      isWhite[idx2] = false;
      if (validateKakuroMask(rows, cols, isWhite, maxRunLen, minWhite)) {
        carved++;
      } else {
        isWhite[idx1] = true;
        isWhite[idx2] = true;
      }
    }

    return { rows, cols, isWhite };
  }

  throw new Error('Aucun gabarit Kakuro valide trouvé');
}

function extractRuns(rows: number, cols: number, isWhite: readonly boolean[]): KakuroRun[] {
  const runs: KakuroRun[] = [];

  // Horizontaux
  for (let r = 1; r < rows; r++) {
    let c = 1;
    while (c < cols) {
      if (!isWhite[r * cols + c]) {
        c++;
        continue;
      }
      const clueCol = c - 1;
      const cells: number[] = [];
      while (c < cols && isWhite[r * cols + c]) {
        cells.push(r * cols + c);
        c++;
      }
      if (cells.length >= 2) {
        runs.push({
          id: `H-${r}-${clueCol}`,
          direction: 'H',
          clueRow: r,
          clueCol,
          sum: 0,
          cells,
        });
      }
    }
  }

  // Verticaux
  for (let c = 1; c < cols; c++) {
    let r = 1;
    while (r < rows) {
      if (!isWhite[r * cols + c]) {
        r++;
        continue;
      }
      const clueRow = r - 1;
      const cells: number[] = [];
      while (r < rows && isWhite[r * cols + c]) {
        cells.push(r * cols + c);
        r++;
      }
      if (cells.length >= 2) {
        runs.push({
          id: `V-${clueRow}-${c}`,
          direction: 'V',
          clueRow,
          clueCol: c,
          sum: 0,
          cells,
        });
      }
    }
  }

  return runs;
}

/**
 * Remplit aléatoirement les cases blanches avec des chiffres 1..9 sans doublon dans aucun bloc.
 */
function fillRandomDigits(
  rows: number,
  cols: number,
  isWhite: readonly boolean[],
  runs: readonly KakuroRun[],
  rng: SeededRng,
  difficulty: Difficulty
): number[] | null {
  const total = rows * cols;
  const whiteCells: number[] = [];
  for (let i = 0; i < total; i++) {
    if (isWhite[i]) whiteCells.push(i);
  }

  const cellHRun = new Int32Array(total).fill(-1);
  const cellVRun = new Int32Array(total).fill(-1);
  runs.forEach((run, rIdx) => {
    for (const ci of run.cells) {
      if (run.direction === 'H') cellHRun[ci] = rIdx;
      else cellVRun[ci] = rIdx;
    }
  });

  const runUsed = new Int32Array(runs.length);
  const values = new Array<number>(total).fill(0);
  const orderedWhite = rng.shuffle(whiteCells);
  // Polarité par bloc : certains blocs privilégient les petits chiffres (1,2,3), d'autres les grands (9,8,7)
  // afin de générer des sommes très contraignantes et d'éliminer les rectangles permutables.
  const runPreferLow = runs.map(() => rng.bool(0.5));
  const lowOrder = [1, 2, 3, 9, 8, 4, 7, 5, 6];
  const highOrder = [9, 8, 7, 1, 2, 6, 3, 5, 4];

  let steps = 0;
  const maxSteps = difficulty === 4 ? 12000 : 4000;
  function dfs(pos: number): boolean {
    if (pos === orderedWhite.length) return true;
    steps++;
    if (steps > maxSteps) return false;

    const ci = orderedWhite[pos];
    const hr = cellHRun[ci];
    const vr = cellVRun[ci];
    const used = (hr >= 0 ? runUsed[hr] : 0) | (vr >= 0 ? runUsed[vr] : 0);
    const avail = 0x1ff & ~used;
    if (avail === 0) return false;

    const preferLow = hr >= 0 ? runPreferLow[hr] : true;
    const base = preferLow ? lowOrder : highOrder;
    // Légère permutation déterministe des 3 premiers chiffres pour la variété
    const head = rng.shuffle(base.slice(0, 3));
    const tail = rng.shuffle(base.slice(3));
    const orderedDigits = [...head, ...tail];

    for (const d of orderedDigits) {
      const bit = 1 << (d - 1);
      if ((avail & bit) === 0) continue;
      values[ci] = d;
      if (hr >= 0) runUsed[hr] |= bit;
      if (vr >= 0) runUsed[vr] |= bit;
      if (dfs(pos + 1)) return true;
      values[ci] = 0;
      if (hr >= 0) runUsed[hr] ^= bit;
      if (vr >= 0) runUsed[vr] ^= bit;
    }
    return false;
  }

  return dfs(0) ? values : null;
}

/**
 * Trouve jusqu'à `limit` solutions d'une grille Kakuro (propagation exacte par 512 sous-ensembles + MRV).
 */
export function findKakuroSolutions(
  rows: number,
  cols: number,
  isWhite: readonly boolean[],
  runs: readonly KakuroRun[],
  limit = 2,
  maxNodes = 6000
): { solutions: number[][]; aborted: boolean } {
  const total = rows * cols;
  const whiteCells: number[] = [];
  for (let i = 0; i < total; i++) {
    if (isWhite[i]) whiteCells.push(i);
  }

  const cellHRun = new Int32Array(total).fill(-1);
  const cellVRun = new Int32Array(total).fill(-1);
  runs.forEach((run, rIdx) => {
    for (const ci of run.cells) {
      if (run.direction === 'H') cellHRun[ci] = rIdx;
      else cellVRun[ci] = rIdx;
    }
  });

  const runRemLen = new Int32Array(runs.length);
  const runRemSum = new Int32Array(runs.length);
  const runUsed = new Int32Array(runs.length);
  runs.forEach((run, idx) => {
    runRemLen[idx] = run.cells.length;
    runRemSum[idx] = run.sum;
    runUsed[idx] = 0;
  });

  const val = new Int8Array(total);
  const found: number[][] = [];
  let nodes = 0;
  let aborted = false;

  function assignCell(ci: number, d: number, trail: number[]): void {
    const bit = 1 << (d - 1);
    const hr = cellHRun[ci];
    const vr = cellVRun[ci];
    val[ci] = d;
    if (hr >= 0) {
      runRemLen[hr]--;
      runRemSum[hr] -= d;
      runUsed[hr] |= bit;
    }
    if (vr >= 0) {
      runRemLen[vr]--;
      runRemSum[vr] -= d;
      runUsed[vr] |= bit;
    }
    trail.push(ci);
  }

  function undoTrail(trail: number[]): void {
    for (let i = trail.length - 1; i >= 0; i--) {
      const ci = trail[i];
      const d = val[ci];
      const bit = 1 << (d - 1);
      const hr = cellHRun[ci];
      const vr = cellVRun[ci];
      val[ci] = 0;
      if (hr >= 0) {
        runRemLen[hr]++;
        runRemSum[hr] += d;
        runUsed[hr] ^= bit;
      }
      if (vr >= 0) {
        runRemLen[vr]++;
        runRemSum[vr] += d;
        runUsed[vr] ^= bit;
      }
    }
  }

  function dfs(remaining: number): void {
    if (found.length >= limit || aborted) return;
    if (remaining === 0) {
      found.push(Array.from(val));
      return;
    }
    nodes++;
    if (nodes > maxNodes) {
      aborted = true;
      return;
    }

    const trail: number[] = [];
    let rem = remaining;
    let bestCell = -1;
    let bestMask = 0;
    let bestCount = 10;

    // Propagation itérative des cases forcées (singles) avant tout branchement
    while (true) {
      const runAllowed = new Int32Array(runs.length);
      for (let i = 0; i < runs.length; i++) {
        if (runRemLen[i] === 0) {
          if (runRemSum[i] !== 0) {
            undoTrail(trail);
            return;
          }
          runAllowed[i] = 0;
        } else {
          const m = allowedDigitsForRun(runRemLen[i], runRemSum[i], runUsed[i]);
          if (m === 0) {
            undoTrail(trail);
            return;
          }
          runAllowed[i] = m;
        }
      }

      let forcedAny = false;
      bestCell = -1;
      bestMask = 0;
      bestCount = 10;

      for (let i = 0; i < whiteCells.length; i++) {
        const ci = whiteCells[i];
        if (val[ci] !== 0) continue;
        const hr = cellHRun[ci];
        const vr = cellVRun[ci];
        let mask = 0x1ff;
        if (hr >= 0) mask &= runAllowed[hr];
        if (vr >= 0) mask &= runAllowed[vr];
        if (mask === 0) {
          undoTrail(trail);
          return;
        }
        const cnt = popcount9(mask);
        if (cnt === 1) {
          const d = (31 - Math.clz32(mask)) + 1;
          assignCell(ci, d, trail);
          rem--;
          forcedAny = true;
          break;
        }
        if (cnt < bestCount) {
          bestCount = cnt;
          bestCell = ci;
          bestMask = mask;
        }
      }

      if (rem === 0) {
        // Vérifier toutes les sommes restantes à 0
        let allZero = true;
        for (let i = 0; i < runs.length; i++) {
          if (runRemSum[i] !== 0) {
            allZero = false;
            break;
          }
        }
        if (allZero) found.push(Array.from(val));
        undoTrail(trail);
        return;
      }
      if (!forcedAny) break;
    }

    if (bestCell === -1) {
      found.push(Array.from(val));
      undoTrail(trail);
      return;
    }

    let m = bestMask;
    while (m !== 0) {
      const bit = m & -m;
      m ^= bit;
      const d = (31 - Math.clz32(bit)) + 1;

      const branchTrail: number[] = [];
      assignCell(bestCell, d, branchTrail);
      dfs(rem - 1);
      undoTrail(branchTrail);

      if (found.length >= limit || aborted) break;
    }

    undoTrail(trail);
  }

  dfs(whiteCells.length);
  return { solutions: found, aborted };
}

export function countKakuroSolutions(
  rows: number,
  cols: number,
  isWhite: readonly boolean[],
  runs: readonly KakuroRun[],
  limit = 2,
  maxNodes = 6000
): number {
  const { solutions, aborted } = findKakuroSolutions(rows, cols, isWhite, runs, limit, maxNodes);
  return aborted ? limit : solutions.length;
}

/**
 * Génère une grille de Kakuro 100 % déterministe, connexe et à solution unique
 * (remplissage polarisé + réparation ciblée des ambiguïtés sol1 ≠ sol2).
 */
export function generateKakuro(rng: SeededRng, difficulty: Difficulty): KakuroInstance {
  const maxMaskTries = difficulty === 4 ? 18 : 12;
  const maxFillTries = difficulty === 4 ? 20 : 12;
  const maxRepairs = difficulty === 4 ? 48 : 24;
  const maxNodes = difficulty === 4 ? 30000 : 6000;
  const extremeOrder = [1, 9, 2, 8, 3, 7, 4, 6, 5];

  for (let mTry = 0; mTry < maxMaskTries; mTry++) {
    const maskRng = rng.fork(`mask:${mTry}`);
    const { rows, cols, isWhite } = buildMaskFromTemplate(difficulty, maskRng);
    const baseRuns = extractRuns(rows, cols, isWhite);

    const cellHRun = new Int32Array(rows * cols).fill(-1);
    const cellVRun = new Int32Array(rows * cols).fill(-1);
    baseRuns.forEach((run, rIdx) => {
      for (const ci of run.cells) {
        if (run.direction === 'H') cellHRun[ci] = rIdx;
        else cellVRun[ci] = rIdx;
      }
    });

    const buildRunsWithSums = (sol: readonly number[]): KakuroRun[] =>
      baseRuns.map((run) => ({
        ...run,
        sum: run.cells.reduce((acc, ci) => acc + sol[ci], 0),
      }));

    for (let fTry = 0; fTry < maxFillTries; fTry++) {
      const fillRng = maskRng.fork(`fill:${fTry}`);
      const solution = fillRandomDigits(rows, cols, isWhite, baseRuns, fillRng, difficulty);
      if (!solution) continue;

      // Réparations ciblées pour casser chaque ambiguïté (sol1 !== sol2)
      for (let repair = 0; repair < maxRepairs; repair++) {
        const runs = buildRunsWithSums(solution);
        const { solutions, aborted } = findKakuroSolutions(rows, cols, isWhite, runs, 2, maxNodes);
        if (!aborted && solutions.length === 1) {
          const cells: KakuroCell[] = Array.from({ length: rows * cols }, (_, i) => ({
            type: isWhite[i] ? 'white' : 'wall',
          }));
          for (const run of runs) {
            const clueIdx = run.clueRow * cols + run.clueCol;
            if (run.direction === 'H') cells[clueIdx].across = run.sum;
            else cells[clueIdx].down = run.sum;
          }
          return { rows, cols, cells, solution, runs, difficulty };
        }

        if (solutions.length < 2) break; // Trop ambigu (aborted), essayer un autre remplissage

        const [solA, solB] = solutions;
        const diffCells: number[] = [];
        for (let ci = 0; ci < solution.length; ci++) {
          if (isWhite[ci] && solA[ci] !== solB[ci]) diffCells.push(ci);
        }
        if (diffCells.length === 0) break;

        // Muter une case ambiguë vers un chiffre extrême disponible dans ses 2 blocs
        let mutated = false;
        for (const ci of fillRng.shuffle(diffCells)) {
          const hr = cellHRun[ci];
          const vr = cellVRun[ci];
          let used = 0;
          if (hr >= 0) {
            for (const o of baseRuns[hr].cells) {
              if (o !== ci) used |= 1 << (solution[o] - 1);
            }
          }
          if (vr >= 0) {
            for (const o of baseRuns[vr].cells) {
              if (o !== ci) used |= 1 << (solution[o] - 1);
            }
          }
          const cur = solution[ci];
          const choices = extremeOrder.filter((d) => d !== cur && (used & (1 << (d - 1))) === 0);
          if (choices.length > 0) {
            solution[ci] = choices[0];
            mutated = true;
            break;
          }
        }
        if (!mutated) break;
      }
    }
  }

  throw new Error('Impossible de générer une grille de Kakuro unique pour cette graine');
}

export function createInitialKakuroPlayState(instance: KakuroInstance): KakuroPlayState {
  const total = instance.rows * instance.cols;
  return {
    values: new Array<number>(total).fill(0),
    candidates: new Array<number>(total).fill(0),
    history: [],
  };
}

/**
 * Détecte les conflits en temps réel :
 * - Doublon de chiffre dans un même bloc horizontal ou vertical
 * - Somme partielle dépassant l'indice ou somme finale différente de l'indice
 */
export function getKakuroConflicts(
  instance: KakuroInstance,
  values: readonly number[]
): Set<number> {
  const conflicts = new Set<number>();

  for (const run of instance.runs) {
    const seen = new Map<number, number[]>();
    let sum = 0;
    let filled = 0;

    for (const ci of run.cells) {
      const v = values[ci] ?? 0;
      if (v >= 1 && v <= 9) {
        sum += v;
        filled++;
        const arr = seen.get(v) ?? [];
        arr.push(ci);
        seen.set(v, arr);
      }
    }

    // Doublons dans le bloc
    for (const arr of seen.values()) {
      if (arr.length > 1) arr.forEach((ci) => conflicts.add(ci));
    }

    // Dépassement de somme ou somme complète incorrecte
    if (sum > run.sum || (filled === run.cells.length && sum !== run.sum)) {
      for (const ci of run.cells) {
        if ((values[ci] ?? 0) > 0) conflicts.add(ci);
      }
    }
  }

  return conflicts;
}

export function isKakuroSolved(instance: KakuroInstance, playState: KakuroPlayState): boolean {
  if (!playState || playState.values.length !== instance.solution.length) return false;
  for (let i = 0; i < instance.cells.length; i++) {
    if (instance.cells[i].type === 'white') {
      const v = playState.values[i];
      if (v < 1 || v > 9) return false;
    }
  }
  return getKakuroConflicts(instance, playState.values).size === 0;
}
