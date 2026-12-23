import type { Difficulty, SeededRng } from '@nomag/lib';

/** -1 = marque croix (pas de barrière), 0 = vide, 1 = barrière active */
export type SlitherlinkEdgeState = -1 | 0 | 1;

export interface SlitherlinkInstance {
  rows: number;
  cols: number;
  /** rows * cols : -1 = case vide, 0..3 = indice numérique */
  clues: number[];
  /** Solution unique (0 ou 1) pour chaque arête : d'abord horizontales, puis verticales */
  solutionEdges: (0 | 1)[];
  difficulty: Difficulty;
}

export interface SlitherlinkPlayState {
  edges: SlitherlinkEdgeState[];
  history?: SlitherlinkEdgeState[][];
}

export function getHorizontalEdgeCount(rows: number, cols: number): number {
  return (rows + 1) * cols;
}

export function getTotalEdgeCount(rows: number, cols: number): number {
  return (rows + 1) * cols + rows * (cols + 1);
}

export function hEdgeIndex(r: number, c: number, cols: number): number {
  return r * cols + c;
}

export function vEdgeIndex(r: number, c: number, rows: number, cols: number): number {
  return (rows + 1) * cols + r * (cols + 1) + c;
}

export function getCellEdgeIndices(
  r: number,
  c: number,
  rows: number,
  cols: number
): { top: number; bottom: number; left: number; right: number } {
  return {
    top: hEdgeIndex(r, c, cols),
    bottom: hEdgeIndex(r + 1, c, cols),
    left: vEdgeIndex(r, c, rows, cols),
    right: vEdgeIndex(r, c + 1, rows, cols),
  };
}

// ============================================================================
// Précalcul topologique d'une grille (arêtes <-> sommets <-> cellules)
// ============================================================================

interface GridTopology {
  rows: number;
  cols: number;
  nCells: number;
  nVerts: number;
  nEdges: number;
  cellEdges: [number, number, number, number][];
  vertEdges: number[][];
  edgeVerts: [number, number][];
}

function buildTopology(rows: number, cols: number): GridTopology {
  const nCells = rows * cols;
  const nVerts = (rows + 1) * (cols + 1);
  const nEdges = getTotalEdgeCount(rows, cols);

  const cellEdges: [number, number, number, number][] = new Array(nCells);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const e = getCellEdgeIndices(r, c, rows, cols);
      cellEdges[r * cols + c] = [e.top, e.right, e.bottom, e.left];
    }
  }

  const vertEdges: number[][] = Array.from({ length: nVerts }, () => []);
  const edgeVerts: [number, number][] = new Array(nEdges);

  // Horizontales
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ei = hEdgeIndex(r, c, cols);
      const u = r * (cols + 1) + c;
      const v = r * (cols + 1) + (c + 1);
      edgeVerts[ei] = [u, v];
      vertEdges[u].push(ei);
      vertEdges[v].push(ei);
    }
  }

  // Verticales
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const ei = vEdgeIndex(r, c, rows, cols);
      const u = r * (cols + 1) + c;
      const v = (r + 1) * (cols + 1) + c;
      edgeVerts[ei] = [u, v];
      vertEdges[u].push(ei);
      vertEdges[v].push(ei);
    }
  }

  return { rows, cols, nCells, nVerts, nEdges, cellEdges, vertEdges, edgeVerts };
}

// ============================================================================
// Génération d'une boucle fermée simple sinueuse (région connexe sans trou ni pincement)
// ============================================================================

function generateSimpleLoop(
  rows: number,
  cols: number,
  rng: SeededRng
): { solutionEdges: (0 | 1)[]; fullClues: number[] } {
  const nCells = rows * cols;
  const inside = new Uint8Array(nCells);

  const isIn = (r: number, c: number): boolean =>
    r >= 0 && r < rows && c >= 0 && c < cols && inside[r * cols + c] === 1;

  // Vérifie qu'aucun carré 2×2 autour de (r, c) ne forme un damier (sommet degré 4)
  function createsPinchAt(r: number, c: number): boolean {
    for (let dr = -1; dr <= 0; dr++) {
      for (let dc = -1; dc <= 0; dc++) {
        const r0 = r + dr;
        const c0 = c + dc;
        const a = isIn(r0, c0);
        const b = isIn(r0, c0 + 1);
        const d = isIn(r0 + 1, c0);
        const e = isIn(r0 + 1, c0 + 1);
        if ((a && e && !b && !d) || (!a && !e && b && d)) {
          return true;
        }
      }
    }
    return false;
  }

  // Vérifie que toutes les cases extérieures (plus la bordure virtuelle) forment un seul bloc 4-connexe
  function outsideConnected(): boolean {
    const vis = new Uint8Array(nCells);
    const stack: number[] = [];
    let outsideTotal = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (!inside[idx]) {
          outsideTotal++;
          if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
            vis[idx] = 1;
            stack.push(idx);
          }
        }
      }
    }

    let seen = stack.length;
    while (stack.length > 0) {
      const u = stack.pop()!;
      const r = Math.floor(u / cols);
      const c = u % cols;
      if (r > 0) {
        const ni = (r - 1) * cols + c;
        if (!inside[ni] && !vis[ni]) {
          vis[ni] = 1;
          seen++;
          stack.push(ni);
        }
      }
      if (r + 1 < rows) {
        const ni = (r + 1) * cols + c;
        if (!inside[ni] && !vis[ni]) {
          vis[ni] = 1;
          seen++;
          stack.push(ni);
        }
      }
      if (c > 0) {
        const ni = r * cols + (c - 1);
        if (!inside[ni] && !vis[ni]) {
          vis[ni] = 1;
          seen++;
          stack.push(ni);
        }
      }
      if (c + 1 < cols) {
        const ni = r * cols + (c + 1);
        if (!inside[ni] && !vis[ni]) {
          vis[ni] = 1;
          seen++;
          stack.push(ni);
        }
      }
    }

    return seen === outsideTotal;
  }

  // Démarrer depuis une case centrale aléatoire et faire croître une forme sinueuse
  const seedR = rng.int(0, rows - 1);
  const seedC = rng.int(0, cols - 1);
  inside[seedR * cols + seedC] = 1;
  let insideCount = 1;

  const targetCount = Math.max(
    4,
    Math.round(nCells * (0.44 + rng.next() * 0.14))
  );

  for (let step = 0; step < nCells * 6 && insideCount < targetCount; step++) {
    // Collecter la frontière : privilégier les cases n'ayant qu'un voisin dans S (péninsules sinueuses)
    const thinFrontier: number[] = [];
    const thickFrontier: number[] = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (inside[idx]) continue;
        const nbs =
          (isIn(r - 1, c) ? 1 : 0) +
          (isIn(r + 1, c) ? 1 : 0) +
          (isIn(r, c - 1) ? 1 : 0) +
          (isIn(r, c + 1) ? 1 : 0);
        if (nbs === 1) thinFrontier.push(idx);
        else if (nbs >= 2) thickFrontier.push(idx);
      }
    }

    const pool =
      thinFrontier.length > 0 && (thickFrontier.length === 0 || rng.bool(0.76))
        ? thinFrontier
        : thickFrontier;
    if (pool.length === 0) break;

    let added = false;
    for (const idx of rng.shuffle(pool)) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      inside[idx] = 1;
      if (!createsPinchAt(r, c) && outsideConnected()) {
        insideCount++;
        added = true;
        break;
      }
      inside[idx] = 0;
    }
    if (!added) break;
  }

  // Extraire les arêtes frontières entre l'intérieur et l'extérieur
  const solutionEdges = new Array<0 | 1>(getTotalEdgeCount(rows, cols)).fill(0);

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c < cols; c++) {
      const up = isIn(r - 1, c);
      const dn = isIn(r, c);
      if (up !== dn) {
        solutionEdges[hEdgeIndex(r, c, cols)] = 1;
      }
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const lt = isIn(r, c - 1);
      const rt = isIn(r, c);
      if (lt !== rt) {
        solutionEdges[vEdgeIndex(r, c, rows, cols)] = 1;
      }
    }
  }

  const fullClues = new Array<number>(nCells);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const e = getCellEdgeIndices(r, c, rows, cols);
      fullClues[r * cols + c] =
        solutionEdges[e.top] +
        solutionEdges[e.bottom] +
        solutionEdges[e.left] +
        solutionEdges[e.right];
    }
  }

  return { solutionEdges, fullClues };
}

// ============================================================================
// Solveur exact par propagation de contraintes + détection de sous-boucles
// ============================================================================

export function analyzeSlitherlinkSolutions(
  rows: number,
  cols: number,
  clues: readonly number[],
  limit = 2,
  maxNodes = 6000
): { solutions: number; nodes: number; aborted: boolean } {
  const topo = buildTopology(rows, cols);
  const { nCells, nVerts, nEdges, cellEdges, vertEdges, edgeVerts } = topo;

  const state = new Int8Array(nEdges).fill(-1); // -1 = inconnu, 0 = OFF, 1 = ON
  const vertOn = new Int8Array(nVerts);
  const vertUnk = new Int8Array(nVerts);
  for (let v = 0; v < nVerts; v++) {
    vertUnk[v] = vertEdges[v].length;
  }

  const cellOn = new Int8Array(nCells);
  const cellUnk = new Int8Array(nCells).fill(4);

  // Carte arête -> cellules adjacentes (1 ou 2)
  const edgeCells: number[][] = Array.from({ length: nEdges }, () => []);
  for (let ci = 0; ci < nCells; ci++) {
    for (const ei of cellEdges[ci]) {
      edgeCells[ei].push(ci);
    }
  }

  let onTotal = 0;
  let solutions = 0;
  let nodes = 0;
  let aborted = false;

  // Vérifie si l'ensemble des arêtes ON forme une boucle fermée unique satisfaisant tous les indices
  function checkSingleValidLoop(): boolean {
    if (onTotal === 0) return false;
    for (let ci = 0; ci < nCells; ci++) {
      const cl = clues[ci];
      if (cl >= 0 && cellOn[ci] !== cl) return false;
    }
    let startV = -1;
    let activeVerts = 0;
    for (let v = 0; v < nVerts; v++) {
      if (vertOn[v] === 1 || vertOn[v] > 2) return false;
      if (vertOn[v] === 2) {
        activeVerts++;
        if (startV === -1) startV = v;
      }
    }
    if (startV === -1) return false;

    const vis = new Uint8Array(nVerts);
    const stack = [startV];
    vis[startV] = 1;
    let seen = 1;
    while (stack.length > 0) {
      const u = stack.pop()!;
      for (const ei of vertEdges[u]) {
        if (state[ei] === 1) {
          const [a, b] = edgeVerts[ei];
          const w = a === u ? b : a;
          if (!vis[w]) {
            vis[w] = 1;
            seen++;
            stack.push(w);
          }
        }
      }
    }
    return seen === activeVerts;
  }

  // Suit la chaîne d'arêtes ON depuis `start` pour voir si elle boucle sur `target`
  function chainReaches(start: number, target: number, skipEdge: number): { loopLen: number; closed: boolean } {
    let cur = start;
    let prevEdge = skipEdge;
    let steps = 0;
    while (true) {
      let nextEdge = -1;
      for (const ei of vertEdges[cur]) {
        if (ei !== prevEdge && state[ei] === 1) {
          nextEdge = ei;
          break;
        }
      }
      if (nextEdge === -1) return { loopLen: steps, closed: false };
      steps++;
      const [a, b] = edgeVerts[nextEdge];
      cur = a === cur ? b : a;
      prevEdge = nextEdge;
      if (cur === target) return { loopLen: steps, closed: true };
      if (steps > nEdges) return { loopLen: steps, closed: false };
    }
  }

  function setEdge(ei: number, val: 0 | 1, trail: number[]): boolean {
    if (state[ei] !== -1) {
      return state[ei] === val;
    }

    const [u, v] = edgeVerts[ei];
    if (val === 1) {
      if (vertOn[u] >= 2 || vertOn[v] >= 2) return false;
    }

    state[ei] = val;
    trail.push(ei);
    vertUnk[u]--;
    vertUnk[v]--;
    if (val === 1) {
      vertOn[u]++;
      vertOn[v]++;
      onTotal++;
    }

    for (const ci of edgeCells[ei]) {
      cellUnk[ci]--;
      if (val === 1) cellOn[ci]++;
      const cl = clues[ci];
      if (cl >= 0) {
        if (cellOn[ci] > cl || cellOn[ci] + cellUnk[ci] < cl) {
          return false;
        }
      }
    }

    // Détection immédiate d'une boucle fermée lors de l'ajout d'une barrière
    if (val === 1 && vertOn[u] === 2 && vertOn[v] === 2) {
      const { loopLen, closed } = chainReaches(u, v, ei);
      if (closed) {
        const cycleEdges = loopLen + 1;
        if (cycleEdges < onTotal) {
          // Sous-boucle prématurée alors qu'il existe déjà d'autres barrières ailleurs
          return false;
        }
        // Cette boucle doit être l'UNIQUE boucle : toutes les autres cases indices doivent déjà être satisfaites !
        for (let ci = 0; ci < nCells; ci++) {
          const cl = clues[ci];
          if (cl >= 0 && cellOn[ci] !== cl) return false;
        }
        // Aucun sommet de degré 1 ne peut subsister
        for (let vi = 0; vi < nVerts; vi++) {
          if (vertOn[vi] === 1) return false;
        }
        // Forcer toutes les arêtes inconnues restantes à 0
        for (let oe = 0; oe < nEdges; oe++) {
          if (state[oe] === -1) {
            if (!setEdge(oe, 0, trail)) return false;
          }
        }
      }
    }

    return true;
  }

  function undo(trail: number[]): void {
    for (let i = trail.length - 1; i >= 0; i--) {
      const ei = trail[i];
      const val = state[ei];
      state[ei] = -1;
      const [u, v] = edgeVerts[ei];
      vertUnk[u]++;
      vertUnk[v]++;
      if (val === 1) {
        vertOn[u]--;
        vertOn[v]--;
        onTotal--;
      }
      for (const ci of edgeCells[ei]) {
        cellUnk[ci]++;
        if (val === 1) cellOn[ci]--;
      }
    }
  }

  function propagate(trail: number[]): boolean {
    let changed = true;
    while (changed) {
      changed = false;

      // 1. Contraintes sur les cases indices
      for (let ci = 0; ci < nCells; ci++) {
        const cl = clues[ci];
        if (cl < 0) continue;
        const on = cellOn[ci];
        const unk = cellUnk[ci];
        if (on > cl || on + unk < cl) return false;
        if (unk === 0) continue;

        if (on === cl) {
          for (const ei of cellEdges[ci]) {
            if (state[ei] === -1) {
              if (!setEdge(ei, 0, trail)) return false;
              changed = true;
            }
          }
        } else if (on + unk === cl) {
          for (const ei of cellEdges[ci]) {
            if (state[ei] === -1) {
              if (!setEdge(ei, 1, trail)) return false;
              changed = true;
            }
          }
        }
      }

      // 2. Contraintes de degré sur les sommets (0 ou 2 uniquement)
      for (let v = 0; v < nVerts; v++) {
        const on = vertOn[v];
        const unk = vertUnk[v];
        if (on > 2) return false;
        if (on === 1 && unk === 0) return false;
        if (unk === 0) continue;

        if (on === 2) {
          for (const ei of vertEdges[v]) {
            if (state[ei] === -1) {
              if (!setEdge(ei, 0, trail)) return false;
              changed = true;
            }
          }
        } else if (on === 1 && unk === 1) {
          for (const ei of vertEdges[v]) {
            if (state[ei] === -1) {
              if (!setEdge(ei, 1, trail)) return false;
              changed = true;
            }
          }
        } else if (on === 0 && unk === 1) {
          for (const ei of vertEdges[v]) {
            if (state[ei] === -1) {
              if (!setEdge(ei, 0, trail)) return false;
              changed = true;
            }
          }
        }
      }
    }
    return true;
  }

  function dfs(): void {
    if (solutions >= limit || aborted) return;
    nodes++;
    if (nodes > maxNodes) {
      aborted = true;
      return;
    }

    const trail: number[] = [];
    if (!propagate(trail)) {
      undo(trail);
      return;
    }

    // Heuristique de branchement : prolonger d'abord un sommet de degré 1 (chaîne ouverte)
    let pickEdge = -1;
    let bestScore = Infinity;

    for (let v = 0; v < nVerts; v++) {
      if (vertOn[v] === 1 && vertUnk[v] > 0) {
        if (vertUnk[v] < bestScore) {
          bestScore = vertUnk[v];
          for (const ei of vertEdges[v]) {
            if (state[ei] === -1) {
              pickEdge = ei;
              break;
            }
          }
          if (bestScore === 2) break;
        }
      }
    }

    // Sinon choisir l'arête inconnue d'une case indice la plus contrainte
    if (pickEdge === -1) {
      let bestCellScore = Infinity;
      for (let ci = 0; ci < nCells; ci++) {
        const cl = clues[ci];
        if (cl < 0 || cellUnk[ci] === 0) continue;
        const sc = cellUnk[ci] * 4 + (3 - cl);
        if (sc < bestCellScore) {
          bestCellScore = sc;
          for (const ei of cellEdges[ci]) {
            if (state[ei] === -1) {
              pickEdge = ei;
              break;
            }
          }
        }
      }
    }

    // Sinon première arête inconnue restante
    if (pickEdge === -1) {
      for (let ei = 0; ei < nEdges; ei++) {
        if (state[ei] === -1) {
          pickEdge = ei;
          break;
        }
      }
    }

    if (pickEdge === -1) {
      if (checkSingleValidLoop()) {
        solutions++;
      }
      undo(trail);
      return;
    }

    for (const val of [1, 0] as const) {
      const branchTrail: number[] = [];
      if (setEdge(pickEdge, val, branchTrail)) {
        dfs();
      }
      undo(branchTrail);
      if (solutions >= limit || aborted) break;
    }

    undo(trail);
  }

  dfs();
  return { solutions: aborted ? limit : solutions, nodes, aborted };
}

export function countSlitherlinkSolutions(
  rows: number,
  cols: number,
  clues: readonly number[],
  limit = 2,
  maxNodes = 6000
): number {
  return analyzeSlitherlinkSolutions(rows, cols, clues, limit, maxNodes).solutions;
}

// ============================================================================
// Génération déterministe calibrée sur les 4 niveaux de difficulté
// ============================================================================

const PRESETS: Record<
  Difficulty,
  {
    rows: number;
    cols: number;
    targetClueRatio: number;
    probeMaxNodes: number;
    candidates: number;
  }
> = {
  1: { rows: 5, cols: 5, targetClueRatio: 0.56, probeMaxNodes: 800, candidates: 1 },
  2: { rows: 7, cols: 7, targetClueRatio: 0.45, probeMaxNodes: 1200, candidates: 2 },
  3: { rows: 10, cols: 10, targetClueRatio: 0.35, probeMaxNodes: 1800, candidates: 2 },
  4: { rows: 12, cols: 12, targetClueRatio: 0.25, probeMaxNodes: 2600, candidates: 2 },
};

/**
 * Génère une grille de Slitherlink 100 % déterministe, avec boucle fermée simple
 * et solution mathématiquement unique vérifiée par solveur exact.
 */
export function generateSlitherlink(rng: SeededRng, difficulty: Difficulty): SlitherlinkInstance {
  const { rows, cols, targetClueRatio, probeMaxNodes, candidates } = PRESETS[difficulty];
  const nCells = rows * cols;
  const targetMinClues = Math.max(4, Math.floor(nCells * targetClueRatio));

  let bestInstance: SlitherlinkInstance | null = null;
  let bestScore = -Infinity;

  for (let attempt = 0; attempt < candidates; attempt++) {
    const subRng = rng.fork(`loop:${attempt}`);
    const { solutionEdges, fullClues } = generateSimpleLoop(rows, cols, subRng);

    // Vérification que la grille complète possède déjà une solution unique
    const initialCheck = analyzeSlitherlinkSolutions(rows, cols, fullClues, 2, probeMaxNodes);
    if (initialCheck.aborted || initialCheck.solutions !== 1) {
      continue;
    }

    const clues = [...fullClues];
    let remainingClues = nCells;

    // Ordre de retrait : en Facile, conserver de bons repères 0 et 3 ;
    // en Difficile / Diabolique, retirer aussi les 0 et 3 en priorité pour corser la déduction.
    const indices = subRng.shuffle(Array.from({ length: nCells }, (_, i) => i));
    if (difficulty === 1) {
      indices.sort((a, b) => {
        const scoreA = clues[a] === 0 || clues[a] === 3 ? 1 : 0;
        const scoreB = clues[b] === 0 || clues[b] === 3 ? 1 : 0;
        return scoreA - scoreB;
      });
    } else if (difficulty >= 3) {
      indices.sort((a, b) => {
        const scoreA = clues[a] === 0 || clues[a] === 3 ? 0 : 1;
        const scoreB = clues[b] === 0 || clues[b] === 3 ? 0 : 1;
        return scoreA - scoreB;
      });
    }

    let lastSolverNodes = initialCheck.nodes;

    for (const idx of indices) {
      if (remainingClues <= targetMinClues) break;
      const saved = clues[idx];
      clues[idx] = -1;
      const res = analyzeSlitherlinkSolutions(rows, cols, clues, 2, probeMaxNodes);
      if (!res.aborted && res.solutions === 1) {
        remainingClues--;
        lastSolverNodes = res.nodes;
      } else {
        clues[idx] = saved;
      }
    }

    const clueDensityScore = (nCells - remainingClues) * 2;
    const logicScore = difficulty >= 3 ? Math.min(lastSolverNodes, 60) * 3 : 0;
    const totalScore = clueDensityScore + logicScore;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestInstance = {
        rows,
        cols,
        clues,
        solutionEdges,
        difficulty,
      };
    }

    // Sortie anticipée dès qu'on obtient un excellent candidat
    if (difficulty <= 2 && remainingClues <= targetMinClues + 2) break;
    if (difficulty === 3 && remainingClues <= Math.floor(nCells * 0.45) && lastSolverNodes >= 3) break;
    if (difficulty === 4 && remainingClues <= Math.floor(nCells * 0.42) && lastSolverNodes >= 6) break;
  }

  if (!bestInstance) {
    const { solutionEdges, fullClues } = generateSimpleLoop(rows, cols, rng.fork('fallback'));
    return { rows, cols, clues: fullClues, solutionEdges, difficulty };
  }

  return bestInstance;
}

// ============================================================================
// État joueur, évaluation temps réel & détection de victoire
// ============================================================================

export function createInitialSlitherlinkPlayState(
  instance: SlitherlinkInstance
): SlitherlinkPlayState {
  return {
    edges: new Array<SlitherlinkEdgeState>(getTotalEdgeCount(instance.rows, instance.cols)).fill(0),
    history: [],
  };
}

export function normalizeSlitherlinkPlayState(
  instance: SlitherlinkInstance,
  playState: SlitherlinkPlayState | null | undefined
): SlitherlinkPlayState {
  const expectedLen = getTotalEdgeCount(instance.rows, instance.cols);
  if (!playState || !Array.isArray(playState.edges) || playState.edges.length !== expectedLen) {
    return createInitialSlitherlinkPlayState(instance);
  }
  return playState;
}

export interface SlitherlinkEvaluation {
  cellCounts: number[];
  overfilledCells: Set<number>;
  satisfiedCells: Set<number>;
  badVertices: Set<number>;
  hasOpenEnds: boolean;
  loopCount: number;
  allCluesSatisfied: boolean;
  isSolved: boolean;
}

export function evaluateSlitherlink(
  instance: SlitherlinkInstance,
  edges: readonly SlitherlinkEdgeState[]
): SlitherlinkEvaluation {
  const topo = buildTopology(instance.rows, instance.cols);
  const { nCells, nVerts, cellEdges, vertEdges, edgeVerts } = topo;

  const cellCounts = new Array<number>(nCells).fill(0);
  const overfilledCells = new Set<number>();
  const satisfiedCells = new Set<number>();
  let allCluesSatisfied = true;

  for (let ci = 0; ci < nCells; ci++) {
    let cnt = 0;
    for (const ei of cellEdges[ci]) {
      if (edges[ei] === 1) cnt++;
    }
    cellCounts[ci] = cnt;
    const cl = instance.clues[ci];
    if (cl >= 0) {
      if (cnt > cl) {
        overfilledCells.add(ci);
        allCluesSatisfied = false;
      } else if (cnt === cl) {
        satisfiedCells.add(ci);
      } else {
        allCluesSatisfied = false;
      }
    }
  }

  const badVertices = new Set<number>();
  const vertDeg = new Int8Array(nVerts);
  let hasOpenEnds = false;
  let activeEdgesCount = 0;

  for (let v = 0; v < nVerts; v++) {
    let d = 0;
    for (const ei of vertEdges[v]) {
      if (edges[ei] === 1) d++;
    }
    vertDeg[v] = d;
    if (d > 2) badVertices.add(v);
    if (d === 1) hasOpenEnds = true;
    activeEdgesCount += d;
  }
  activeEdgesCount = Math.floor(activeEdgesCount / 2);

  // Compter le nombre de composantes connexes actives (boucles si aucun sommet degré != 2)
  let loopCount = 0;
  if (activeEdgesCount > 0 && badVertices.size === 0 && !hasOpenEnds) {
    const vis = new Uint8Array(nVerts);
    for (let v = 0; v < nVerts; v++) {
      if (vertDeg[v] === 2 && !vis[v]) {
        loopCount++;
        const stack = [v];
        vis[v] = 1;
        while (stack.length > 0) {
          const u = stack.pop()!;
          for (const ei of vertEdges[u]) {
            if (edges[ei] === 1) {
              const [a, b] = edgeVerts[ei];
              const w = a === u ? b : a;
              if (!vis[w]) {
                vis[w] = 1;
                stack.push(w);
              }
            }
          }
        }
      }
    }
  }

  const isSolved =
    allCluesSatisfied &&
    badVertices.size === 0 &&
    !hasOpenEnds &&
    loopCount === 1;

  return {
    cellCounts,
    overfilledCells,
    satisfiedCells,
    badVertices,
    hasOpenEnds,
    loopCount,
    allCluesSatisfied,
    isSolved,
  };
}

export function isSlitherlinkSolved(
  instance: SlitherlinkInstance,
  playState: SlitherlinkPlayState
): boolean {
  const safe = normalizeSlitherlinkPlayState(instance, playState);
  return evaluateSlitherlink(instance, safe.edges).isSolved;
}
