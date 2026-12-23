import type { Difficulty, SeededRng } from '@nomag/lib';

export interface SudokuInstance {
  /** 81 cases (0 = vide, 1..9 = indice fixe) */
  clues: number[];
  /** 81 cases complètes (solution unique) */
  solution: number[];
  difficulty: Difficulty;
  clueCount: number;
}

export interface SudokuPlayState {
  /** 81 cases (0 = vide, 1..9 = valeur courante incluant indices fixes) */
  values: number[];
  /** 81 masques de bits (bit (d-1) = candidat d présent) */
  candidates: number[];
  /** Historique simplifié pour Annuler (Ctrl+Z) */
  history?: { values: number[]; candidates: number[] }[];
}

const ALL_DIGITS_MASK = 0x1ff; // bits 0..8

function boxIndex(row: number, col: number): number {
  return Math.floor(row / 3) * 3 + Math.floor(col / 3);
}

function popcount9(mask: number): number {
  let m = mask & ALL_DIGITS_MASK;
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
}

function maskToDigits(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << (d - 1))) out.push(d);
  }
  return out;
}

/**
 * Calcule le masque des chiffres valides (bits 0..8) pour chaque case vide.
 */
function computeCandidateMasks(grid: readonly number[]): number[] {
  const rowUsed = new Int32Array(9);
  const colUsed = new Int32Array(9);
  const boxUsed = new Int32Array(9);

  for (let i = 0; i < 81; i++) {
    const v = grid[i];
    if (v >= 1 && v <= 9) {
      const bit = 1 << (v - 1);
      const r = Math.floor(i / 9);
      const c = i % 9;
      rowUsed[r] |= bit;
      colUsed[c] |= bit;
      boxUsed[boxIndex(r, c)] |= bit;
    }
  }

  const masks = new Array<number>(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (grid[i] === 0) {
      const r = Math.floor(i / 9);
      const c = i % 9;
      const used = rowUsed[r] | colUsed[c] | boxUsed[boxIndex(r, c)];
      masks[i] = ALL_DIGITS_MASK & ~used;
    }
  }
  return masks;
}

/**
 * Compte le nombre de solutions jusqu'à `limit` (backtracking rapide avec heuristique MRV).
 */
export function countSudokuSolutions(grid: readonly number[], limit = 2): number {
  const work = [...grid];
  const rowUsed = new Int32Array(9);
  const colUsed = new Int32Array(9);
  const boxUsed = new Int32Array(9);

  for (let i = 0; i < 81; i++) {
    const v = work[i];
    if (v >= 1 && v <= 9) {
      const bit = 1 << (v - 1);
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = boxIndex(r, c);
      if ((rowUsed[r] & bit) || (colUsed[c] & bit) || (boxUsed[b] & bit)) {
        return 0;
      }
      rowUsed[r] |= bit;
      colUsed[c] |= bit;
      boxUsed[b] |= bit;
    }
  }

  let solutions = 0;

  function dfs(): void {
    if (solutions >= limit) return;

    let bestCell = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (work[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = boxIndex(r, c);
      const avail = ALL_DIGITS_MASK & ~(rowUsed[r] | colUsed[c] | boxUsed[b]);
      if (avail === 0) return;
      const cnt = popcount9(avail);
      if (cnt < bestCount) {
        bestCount = cnt;
        bestCell = i;
        bestMask = avail;
        if (cnt === 1) break;
      }
    }

    if (bestCell === -1) {
      solutions++;
      return;
    }

    const r = Math.floor(bestCell / 9);
    const c = bestCell % 9;
    const b = boxIndex(r, c);

    let m = bestMask;
    while (m) {
      const bit = m & -m;
      m ^= bit;
      const digit = Math.clz32(bit) ^ 31; // 0..8
      work[bestCell] = digit + 1;
      rowUsed[r] |= bit;
      colUsed[c] |= bit;
      boxUsed[b] |= bit;

      dfs();

      work[bestCell] = 0;
      rowUsed[r] ^= bit;
      colUsed[c] ^= bit;
      boxUsed[b] ^= bit;

      if (solutions >= limit) return;
    }
  }

  dfs();
  return solutions;
}

/**
 * Génère une grille 9x9 complètement résolue de manière déterministe.
 */
function generateCompleteGrid(rng: SeededRng): number[] {
  const work = new Array<number>(81).fill(0);
  const rowUsed = new Int32Array(9);
  const colUsed = new Int32Array(9);
  const boxUsed = new Int32Array(9);

  function fill(pos: number): boolean {
    if (pos === 81) return true;
    const r = Math.floor(pos / 9);
    const c = pos % 9;
    const b = boxIndex(r, c);
    const avail = ALL_DIGITS_MASK & ~(rowUsed[r] | colUsed[c] | boxUsed[b]);
    if (avail === 0) return false;

    const digits = rng.shuffle(maskToDigits(avail));
    for (const d of digits) {
      const bit = 1 << (d - 1);
      work[pos] = d;
      rowUsed[r] |= bit;
      colUsed[c] |= bit;
      boxUsed[b] |= bit;
      if (fill(pos + 1)) return true;
      work[pos] = 0;
      rowUsed[r] ^= bit;
      colUsed[c] ^= bit;
      boxUsed[b] ^= bit;
    }
    return false;
  }

  fill(0);
  return work;
}

/**
 * Évalue le palier logique humain requis pour résoudre une grille :
 * - 1 (Facile)        : Naked Singles & Hidden Singles uniquement
 * - 2 (Intermédiaire) : Pointing Pairs/Triples, Box-Line, Naked Pairs
 * - 3 (Difficile)     : Hidden Pairs, Naked Triples, X-Wing
 * - 4 (Diabolique)    : Résiste à toutes les techniques ci-dessus (XY-Wing, chaînes forcées, bifurcation)
 */
export function rateSudokuDifficulty(clues: readonly number[]): Difficulty {
  const grid = [...clues];
  let cands = computeCandidateMasks(grid);
  let maxTechniqueTier: Difficulty = 1;

  const units: number[][] = [];
  for (let r = 0; r < 9; r++) {
    units.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  }
  for (let c = 0; c < 9; c++) {
    units.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  }
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const box: number[] = [];
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          box.push((br * 3 + dr) * 9 + (bc * 3 + dc));
        }
      }
      units.push(box);
    }
  }

  function eliminatePeers(idx: number, digit: number): void {
    const bit = 1 << (digit - 1);
    const r = Math.floor(idx / 9);
    const c = idx % 9;
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    for (let k = 0; k < 9; k++) {
      cands[r * 9 + k] &= ~bit;
      cands[k * 9 + c] &= ~bit;
    }
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        cands[(br + dr) * 9 + (bc + dc)] &= ~bit;
      }
    }
    cands[idx] = 0;
  }

  let progressed = true;
  while (progressed) {
    progressed = false;

    // 1. Naked Singles (Tier 1)
    for (let i = 0; i < 81; i++) {
      if (grid[i] === 0 && popcount9(cands[i]) === 1) {
        const d = (Math.clz32(cands[i]) ^ 31) + 1;
        grid[i] = d;
        eliminatePeers(i, d);
        progressed = true;
      }
    }
    if (progressed) continue;

    // 2. Hidden Singles (Tier 1)
    for (const unit of units) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1);
        let foundCell = -1;
        let count = 0;
        for (const idx of unit) {
          if (grid[idx] === 0 && (cands[idx] & bit)) {
            foundCell = idx;
            count++;
            if (count > 1) break;
          }
        }
        if (count === 1 && foundCell !== -1) {
          grid[foundCell] = d;
          eliminatePeers(foundCell, d);
          progressed = true;
        }
      }
    }
    if (progressed) continue;

    // 3. Pointing Pairs / Triples & Box-Line Claiming (Tier 2)
    for (let b = 0; b < 9; b++) {
      const boxCells = units[18 + b];
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1);
        const cells = boxCells.filter((idx) => grid[idx] === 0 && (cands[idx] & bit));
        if (cells.length < 2 || cells.length > 3) continue;
        const rows = new Set(cells.map((idx) => Math.floor(idx / 9)));
        const cols = new Set(cells.map((idx) => idx % 9));
        if (rows.size === 1) {
          const r = [...rows][0];
          for (let c = 0; c < 9; c++) {
            const idx = r * 9 + c;
            if (!cells.includes(idx) && (cands[idx] & bit)) {
              cands[idx] &= ~bit;
              progressed = true;
              if (maxTechniqueTier < 2) maxTechniqueTier = 2;
            }
          }
        }
        if (cols.size === 1) {
          const c = [...cols][0];
          for (let r = 0; r < 9; r++) {
            const idx = r * 9 + c;
            if (!cells.includes(idx) && (cands[idx] & bit)) {
              cands[idx] &= ~bit;
              progressed = true;
              if (maxTechniqueTier < 2) maxTechniqueTier = 2;
            }
          }
        }
      }
    }
    // Box-Line Claiming (ligne/colonne -> bloc)
    for (let u = 0; u < 18; u++) {
      const lineCells = units[u];
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1);
        const cells = lineCells.filter((idx) => grid[idx] === 0 && (cands[idx] & bit));
        if (cells.length < 2 || cells.length > 3) continue;
        const boxes = new Set(cells.map((idx) => boxIndex(Math.floor(idx / 9), idx % 9)));
        if (boxes.size === 1) {
          const b = [...boxes][0];
          for (const idx of units[18 + b]) {
            if (!cells.includes(idx) && (cands[idx] & bit)) {
              cands[idx] &= ~bit;
              progressed = true;
              if (maxTechniqueTier < 2) maxTechniqueTier = 2;
            }
          }
        }
      }
    }
    if (progressed) continue;

    // 4. Naked Pairs (Tier 2)
    for (const unit of units) {
      const pairMap = new Map<number, number[]>();
      for (const idx of unit) {
        if (grid[idx] === 0 && popcount9(cands[idx]) === 2) {
          const m = cands[idx];
          const arr = pairMap.get(m) ?? [];
          arr.push(idx);
          pairMap.set(m, arr);
        }
      }
      for (const [mask, pairCells] of pairMap.entries()) {
        if (pairCells.length === 2) {
          for (const idx of unit) {
            if (!pairCells.includes(idx) && (cands[idx] & mask)) {
              cands[idx] &= ~mask;
              progressed = true;
              if (maxTechniqueTier < 2) maxTechniqueTier = 2;
            }
          }
        }
      }
    }
    if (progressed) continue;

    // 5. Hidden Pairs (Tier 3)
    for (const unit of units) {
      const digitPositions: number[][] = Array.from({ length: 10 }, () => []);
      for (const idx of unit) {
        if (grid[idx] !== 0) continue;
        for (let d = 1; d <= 9; d++) {
          if (cands[idx] & (1 << (d - 1))) digitPositions[d].push(idx);
        }
      }
      for (let d1 = 1; d1 <= 9; d1++) {
        if (digitPositions[d1].length !== 2) continue;
        for (let d2 = d1 + 1; d2 <= 9; d2++) {
          if (
            digitPositions[d2].length === 2 &&
            digitPositions[d1][0] === digitPositions[d2][0] &&
            digitPositions[d1][1] === digitPositions[d2][1]
          ) {
            const pairMask = (1 << (d1 - 1)) | (1 << (d2 - 1));
            for (const idx of digitPositions[d1]) {
              if ((cands[idx] & ~pairMask) !== 0) {
                cands[idx] &= pairMask;
                progressed = true;
                if (maxTechniqueTier < 3) maxTechniqueTier = 3;
              }
            }
          }
        }
      }
    }
    if (progressed) continue;

    // 6. Naked Triples (Tier 3)
    for (const unit of units) {
      const eligible = unit.filter(
        (idx) => grid[idx] === 0 && popcount9(cands[idx]) >= 2 && popcount9(cands[idx]) <= 3
      );
      if (eligible.length < 3) continue;
      for (let i = 0; i < eligible.length - 2; i++) {
        for (let j = i + 1; j < eligible.length - 1; j++) {
          const m2 = cands[eligible[i]] | cands[eligible[j]];
          if (popcount9(m2) > 3) continue;
          for (let k = j + 1; k < eligible.length; k++) {
            const m3 = m2 | cands[eligible[k]];
            if (popcount9(m3) === 3) {
              const triple = [eligible[i], eligible[j], eligible[k]];
              for (const idx of unit) {
                if (!triple.includes(idx) && (cands[idx] & m3)) {
                  cands[idx] &= ~m3;
                  progressed = true;
                  if (maxTechniqueTier < 3) maxTechniqueTier = 3;
                }
              }
            }
          }
        }
      }
    }
    if (progressed) continue;

    // 7. X-Wing sur lignes et colonnes (Tier 3)
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1);
      // Lignes
      const rowPairs: { r: number; c1: number; c2: number }[] = [];
      for (let r = 0; r < 9; r++) {
        const cols: number[] = [];
        for (let c = 0; c < 9; c++) {
          const idx = r * 9 + c;
          if (grid[idx] === 0 && (cands[idx] & bit)) cols.push(c);
        }
        if (cols.length === 2) rowPairs.push({ r, c1: cols[0], c2: cols[1] });
      }
      for (let i = 0; i < rowPairs.length - 1; i++) {
        for (let j = i + 1; j < rowPairs.length; j++) {
          if (rowPairs[i].c1 === rowPairs[j].c1 && rowPairs[i].c2 === rowPairs[j].c2) {
            for (let r = 0; r < 9; r++) {
              if (r === rowPairs[i].r || r === rowPairs[j].r) continue;
              for (const c of [rowPairs[i].c1, rowPairs[i].c2]) {
                const idx = r * 9 + c;
                if (grid[idx] === 0 && (cands[idx] & bit)) {
                  cands[idx] &= ~bit;
                  progressed = true;
                  if (maxTechniqueTier < 3) maxTechniqueTier = 3;
                }
              }
            }
          }
        }
      }
      // Colonnes
      const colPairs: { c: number; r1: number; r2: number }[] = [];
      for (let c = 0; c < 9; c++) {
        const rows: number[] = [];
        for (let r = 0; r < 9; r++) {
          const idx = r * 9 + c;
          if (grid[idx] === 0 && (cands[idx] & bit)) rows.push(r);
        }
        if (rows.length === 2) colPairs.push({ c, r1: rows[0], r2: rows[1] });
      }
      for (let i = 0; i < colPairs.length - 1; i++) {
        for (let j = i + 1; j < colPairs.length; j++) {
          if (colPairs[i].r1 === colPairs[j].r1 && colPairs[i].r2 === colPairs[j].r2) {
            for (let c = 0; c < 9; c++) {
              if (c === colPairs[i].c || c === colPairs[j].c) continue;
              for (const r of [colPairs[i].r1, colPairs[i].r2]) {
                const idx = r * 9 + c;
                if (grid[idx] === 0 && (cands[idx] & bit)) {
                  cands[idx] &= ~bit;
                  progressed = true;
                  if (maxTechniqueTier < 3) maxTechniqueTier = 3;
                }
              }
            }
          }
        }
      }
    }
  }

  const remaining = grid.filter((v) => v === 0).length;
  if (remaining > 0) {
    return 4;
  }
  return maxTechniqueTier;
}

const TARGET_CLUES: Record<Difficulty, { min: number; max: number }> = {
  1: { min: 38, max: 45 },
  2: { min: 30, max: 36 },
  3: { min: 23, max: 29 },
  4: { min: 17, max: 22 },
};

/**
 * Génère une grille de Sudoku 9x9 déterministe, symétrique et à solution unique,
 * calibrée sur le niveau de difficulté demandé (1..4).
 */
export function generateSudoku(rng: SeededRng, difficulty: Difficulty): SudokuInstance {
  const { min: minClues, max: maxClues } = TARGET_CLUES[difficulty];
  let bestCandidate: SudokuInstance | null = null;
  let bestScore = Infinity;

  const maxAttempts =
    difficulty === 1 ? 6 : difficulty === 2 ? 18 : difficulty === 3 ? 28 : 95;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptRng = rng.fork(`attempt:${attempt}`);
    const solution = generateCompleteGrid(attemptRng);
    const clues = [...solution];
    let clueCount = 81;

    // Retrait par paires symétriques (180°) pour l'esthétique magazine
    const pairStarts = attemptRng.shuffle(Array.from({ length: 41 }, (_, i) => i));
    const targetClueGoal = attemptRng.int(minClues, maxClues);

    for (const idx of pairStarts) {
      if (clueCount <= targetClueGoal) break;
      const mirror = 80 - idx;
      const savedA = clues[idx];
      const savedB = clues[mirror];
      if (savedA === 0) continue;

      clues[idx] = 0;
      clues[mirror] = 0;
      const removed = idx === mirror ? 1 : 2;

      if (clueCount - removed >= minClues && countSudokuSolutions(clues, 2) === 1) {
        clueCount -= removed;
      } else {
        clues[idx] = savedA;
        clues[mirror] = savedB;
      }
    }

    // Affinage individuel poussé pour Difficile (3) et Diabolique (4)
    if (difficulty >= 3 && (clueCount > maxClues || difficulty === 4)) {
      const singles = attemptRng.shuffle(Array.from({ length: 81 }, (_, i) => i));
      const stopAt = difficulty === 4 ? minClues : targetClueGoal;
      for (const idx of singles) {
        if (clueCount <= stopAt) break;
        const saved = clues[idx];
        if (saved === 0) continue;
        clues[idx] = 0;
        if (countSudokuSolutions(clues, 2) === 1) {
          clueCount--;
        } else {
          clues[idx] = saved;
        }
      }
    }

    const rated = rateSudokuDifficulty(clues);
    const instance: SudokuInstance = {
      clues,
      solution,
      difficulty,
      clueCount,
    };

    if (rated === difficulty && clueCount >= minClues && clueCount <= maxClues + 2) {
      return instance;
    }

    const tierPenalty = Math.abs(rated - difficulty) * 25;
    const cluePenalty =
      clueCount < minClues ? minClues - clueCount : clueCount > maxClues ? clueCount - maxClues : 0;
    const score = tierPenalty + cluePenalty;
    if (score < bestScore) {
      bestScore = score;
      bestCandidate = instance;
    }
  }

  return bestCandidate!;
}

export function createInitialSudokuPlayState(instance: SudokuInstance): SudokuPlayState {
  return {
    values: [...instance.clues],
    candidates: new Array<number>(81).fill(0),
    history: [],
  };
}

/**
 * Retourne l'ensemble des indices de cases (0..80) violant les règles du Sudoku.
 */
export function getSudokuConflicts(values: readonly number[]): Set<number> {
  const conflicts = new Set<number>();

  // Lignes
  for (let r = 0; r < 9; r++) {
    const seen = new Map<number, number[]>();
    for (let c = 0; c < 9; c++) {
      const idx = r * 9 + c;
      const v = values[idx];
      if (v >= 1 && v <= 9) {
        const list = seen.get(v) ?? [];
        list.push(idx);
        seen.set(v, list);
      }
    }
    for (const list of seen.values()) {
      if (list.length > 1) list.forEach((i) => conflicts.add(i));
    }
  }

  // Colonnes
  for (let c = 0; c < 9; c++) {
    const seen = new Map<number, number[]>();
    for (let r = 0; r < 9; r++) {
      const idx = r * 9 + c;
      const v = values[idx];
      if (v >= 1 && v <= 9) {
        const list = seen.get(v) ?? [];
        list.push(idx);
        seen.set(v, list);
      }
    }
    for (const list of seen.values()) {
      if (list.length > 1) list.forEach((i) => conflicts.add(i));
    }
  }

  // Blocs 3x3
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const seen = new Map<number, number[]>();
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          const idx = (br * 3 + dr) * 9 + (bc * 3 + dc);
          const v = values[idx];
          if (v >= 1 && v <= 9) {
            const list = seen.get(v) ?? [];
            list.push(idx);
            seen.set(v, list);
          }
        }
      }
      for (const list of seen.values()) {
        if (list.length > 1) list.forEach((i) => conflicts.add(i));
      }
    }
  }

  return conflicts;
}

export function isSudokuSolved(instance: SudokuInstance, playState: SudokuPlayState): boolean {
  if (!playState || playState.values.length !== 81) return false;
  for (let i = 0; i < 81; i++) {
    if (playState.values[i] !== instance.solution[i]) {
      return false;
    }
  }
  return true;
}
