import type { Difficulty, SeededRng } from '@nomag/lib';

export interface HashiIsland {
  id: number;
  row: number;
  col: number;
  target: number;
}

export interface HashiPotentialEdge {
  id: string;
  a: number; // island id (a < b)
  b: number; // island id
  orientation: 'h' | 'v';
}

export interface HashiInstance {
  rows: number;
  cols: number;
  islands: HashiIsland[];
  potentialEdges: HashiPotentialEdge[];
  solution: Record<string, 1 | 2>;
  difficulty: Difficulty;
}

export interface HashiPlayState {
  bridges: Record<string, 0 | 1 | 2>;
}

export function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/**
 * Vérifie si deux segments orthogonaux (reliant deux paires d'îles) se croisent strictement.
 */
export function edgesCross(
  e1: HashiPotentialEdge,
  e2: HashiPotentialEdge,
  islands: readonly HashiIsland[]
): boolean {
  if (e1.orientation === e2.orientation) return false;
  const h = e1.orientation === 'h' ? e1 : e2;
  const v = e1.orientation === 'v' ? e1 : e2;

  const ha = islands[h.a];
  const hb = islands[h.b];
  const va = islands[v.a];
  const vb = islands[v.b];

  const hRow = ha.row;
  const hMinC = Math.min(ha.col, hb.col);
  const hMaxC = Math.max(ha.col, hb.col);

  const vCol = va.col;
  const vMinR = Math.min(va.row, vb.row);
  const vMaxR = Math.max(va.row, vb.row);

  return vCol > hMinC && vCol < hMaxC && hRow > vMinR && hRow < vMaxR;
}

/**
 * Calcule toutes les arêtes potentielles (paires d'îles directement visibles horizontalement ou verticalement).
 */
export function computePotentialEdges(
  rows: number,
  cols: number,
  islands: readonly HashiIsland[]
): HashiPotentialEdge[] {
  const grid: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(-1));
  for (const isl of islands) {
    grid[isl.row][isl.col] = isl.id;
  }

  const edges: HashiPotentialEdge[] = [];
  for (const isl of islands) {
    // Vers la droite
    for (let c = isl.col + 1; c < cols; c++) {
      const other = grid[isl.row][c];
      if (other !== -1) {
        const a = Math.min(isl.id, other);
        const b = Math.max(isl.id, other);
        edges.push({ id: edgeKey(a, b), a, b, orientation: 'h' });
        break;
      }
    }
    // Vers le bas
    for (let r = isl.row + 1; r < rows; r++) {
      const other = grid[r][isl.col];
      if (other !== -1) {
        const a = Math.min(isl.id, other);
        const b = Math.max(isl.id, other);
        edges.push({ id: edgeKey(a, b), a, b, orientation: 'v' });
        break;
      }
    }
  }
  return edges;
}

/**
 * Vérifie que toutes les îles forment un seul composant connexe via les ponts actifs.
 */
export function isHashiConnected(
  islands: readonly HashiIsland[],
  potentialEdges: readonly HashiPotentialEdge[],
  bridges: Record<string, number>
): boolean {
  if (islands.length <= 1) return true;
  const adj: number[][] = Array.from({ length: islands.length }, () => []);
  for (const e of potentialEdges) {
    if ((bridges[e.id] ?? 0) > 0) {
      adj[e.a].push(e.b);
      adj[e.b].push(e.a);
    }
  }
  const visited = new Uint8Array(islands.length);
  const queue: number[] = [0];
  visited[0] = 1;
  let count = 1;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj[cur]) {
      if (!visited[nxt]) {
        visited[nxt] = 1;
        count++;
        queue.push(nxt);
      }
    }
  }
  return count === islands.length;
}

/**
 * Analyse les solutions valides (exactitude des degrés, absence de croisement, connexité globale)
 * jusqu'à `limit` avec propagation de contraintes et backtracking borné.
 */
export function analyzeHashiSolutions(
  islands: readonly HashiIsland[],
  potentialEdges: readonly HashiPotentialEdge[],
  limit = 2,
  maxNodes = 4000
): { solutions: number; nodes: number; aborted: boolean } {
  const nIslands = islands.length;
  const nEdges = potentialEdges.length;

  const incident: number[][] = Array.from({ length: nIslands }, () => []);
  const crosses: number[][] = Array.from({ length: nEdges }, () => []);

  for (let i = 0; i < nEdges; i++) {
    incident[potentialEdges[i].a].push(i);
    incident[potentialEdges[i].b].push(i);
    for (let j = i + 1; j < nEdges; j++) {
      if (edgesCross(potentialEdges[i], potentialEdges[j], islands)) {
        crosses[i].push(j);
        crosses[j].push(i);
      }
    }
  }

  const targets = islands.map((isl) => isl.target);
  const assigned = new Int8Array(nEdges).fill(-1); // -1 = inconnu, 0, 1, 2
  const deg = new Int8Array(nIslands);
  let solutions = 0;
  let nodes = 0;
  let aborted = false;

  function checkConnected(): boolean {
    const visited = new Uint8Array(nIslands);
    const stack: number[] = [0];
    visited[0] = 1;
    let seen = 1;
    while (stack.length > 0) {
      const u = stack.pop()!;
      for (const eIdx of incident[u]) {
        if (assigned[eIdx] > 0) {
          const e = potentialEdges[eIdx];
          const v = e.a === u ? e.b : e.a;
          if (!visited[v]) {
            visited[v] = 1;
            seen++;
            stack.push(v);
          }
        }
      }
    }
    return seen === nIslands;
  }

  function setEdge(eIdx: number, val: number, trail: number[]): boolean {
    if (assigned[eIdx] !== -1) {
      return assigned[eIdx] === val;
    }
    const e = potentialEdges[eIdx];
    if (deg[e.a] + val > targets[e.a] || deg[e.b] + val > targets[e.b]) {
      return false;
    }
    if (val > 0) {
      for (const cIdx of crosses[eIdx]) {
        if (assigned[cIdx] > 0) return false;
      }
    }
    assigned[eIdx] = val;
    deg[e.a] += val;
    deg[e.b] += val;
    trail.push(eIdx);

    // Si val > 0, forcer tous les croisés à 0
    if (val > 0) {
      for (const cIdx of crosses[eIdx]) {
        if (assigned[cIdx] === -1) {
          if (!setEdge(cIdx, 0, trail)) return false;
        }
      }
    }
    return true;
  }

  function undo(trail: number[]): void {
    for (let i = trail.length - 1; i >= 0; i--) {
      const eIdx = trail[i];
      const val = assigned[eIdx];
      const e = potentialEdges[eIdx];
      deg[e.a] -= val;
      deg[e.b] -= val;
      assigned[eIdx] = -1;
    }
  }

  function propagate(trail: number[]): boolean {
    let changed = true;
    while (changed) {
      changed = false;
      for (let u = 0; u < nIslands; u++) {
        const rem = targets[u] - deg[u];
        if (rem < 0) return false;

        let maxCap = 0;
        const freeEdges: { eIdx: number; cap: number }[] = [];
        for (const eIdx of incident[u]) {
          if (assigned[eIdx] === -1) {
            const e = potentialEdges[eIdx];
            const other = e.a === u ? e.b : e.a;
            const otherRem = targets[other] - deg[other];
            const cap = Math.min(2, rem, otherRem);
            if (cap <= 0) {
              if (!setEdge(eIdx, 0, trail)) return false;
              changed = true;
            } else {
              freeEdges.push({ eIdx, cap });
              maxCap += cap;
            }
          }
        }

        if (rem > maxCap) return false;

        if (rem === 0 && freeEdges.length > 0) {
          for (const f of freeEdges) {
            if (!setEdge(f.eIdx, 0, trail)) return false;
          }
          changed = true;
        } else if (rem === maxCap && freeEdges.length > 0) {
          for (const f of freeEdges) {
            if (!setEdge(f.eIdx, f.cap, trail)) return false;
          }
          changed = true;
        } else if (freeEdges.length > 0) {
          for (const f of freeEdges) {
            const othersCap = maxCap - f.cap;
            const minNeeded = rem - othersCap;
            if (minNeeded >= 2 && f.cap === 2) {
              if (!setEdge(f.eIdx, 2, trail)) return false;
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

    // Choisir l'arête libre sur l'île la plus contrainte
    let pickEdge = -1;
    let bestScore = Infinity;
    for (let u = 0; u < nIslands; u++) {
      const rem = targets[u] - deg[u];
      if (rem === 0) continue;
      let freeCount = 0;
      let firstFree = -1;
      for (const eIdx of incident[u]) {
        if (assigned[eIdx] === -1) {
          freeCount++;
          if (firstFree === -1) firstFree = eIdx;
        }
      }
      if (freeCount > 0 && freeCount < bestScore) {
        bestScore = freeCount;
        pickEdge = firstFree;
      }
    }

    if (pickEdge === -1) {
      // Vérifier tous les degrés et la connexité globale
      let allOk = true;
      for (let u = 0; u < nIslands; u++) {
        if (deg[u] !== targets[u]) {
          allOk = false;
          break;
        }
      }
      if (allOk && checkConnected()) {
        solutions++;
      }
      undo(trail);
      return;
    }

    for (const val of [2, 1, 0]) {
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

export function countHashiSolutions(
  islands: readonly HashiIsland[],
  potentialEdges: readonly HashiPotentialEdge[],
  limit = 2,
  maxNodes = 4000
): number {
  return analyzeHashiSolutions(islands, potentialEdges, limit, maxNodes).solutions;
}

const HASHI_PRESETS: Record<
  Difficulty,
  { rows: number; cols: number; targetIslands: number; extraCycleProb: number }
> = {
  1: { rows: 7, cols: 7, targetIslands: 11, extraCycleProb: 0.15 },
  2: { rows: 9, cols: 9, targetIslands: 18, extraCycleProb: 0.35 },
  3: { rows: 11, cols: 11, targetIslands: 26, extraCycleProb: 0.5 },
  4: { rows: 15, cols: 15, targetIslands: 46, extraCycleProb: 0.62 },
};

const DIRS = [
  { dr: -1, dc: 0, o: 'v' as const },
  { dr: 1, dc: 0, o: 'v' as const },
  { dr: 0, dc: -1, o: 'h' as const },
  { dr: 0, dc: 1, o: 'h' as const },
];

function buildCandidateHashi(rng: SeededRng, difficulty: Difficulty): HashiInstance | null {
  const { rows, cols, targetIslands, extraCycleProb } = HASHI_PRESETS[difficulty];
  // 0 = vide, 1 = île, 2 = occupé par un pont
  const cellState: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  const islands: HashiIsland[] = [];
  const solution: Record<string, 1 | 2> = {};

  function hasOrthogonalIsland(r: number, c: number): boolean {
    for (const d of DIRS) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && cellState[nr][nc] === 1) {
        return true;
      }
    }
    return false;
  }

  const startR = rng.int(1, rows - 2);
  const startC = rng.int(1, cols - 2);
  cellState[startR][startC] = 1;
  islands.push({ id: 0, row: startR, col: startC, target: 0 });

  let guard = 0;
  const maxGuard = difficulty === 4 ? 1200 : 400;
  const preferredMaxSeg = difficulty === 4 ? 5 : 4;
  while (islands.length < targetIslands && guard < maxGuard) {
    guard++;
    const base = rng.pick(islands);
    const dirs = rng.shuffle(DIRS);

    for (const dir of dirs) {
      const maxSteps = Math.max(rows, cols);
      const validDists: number[] = [];

      for (let dist = 2; dist < maxSteps; dist++) {
        const nr = base.row + dir.dr * dist;
        const nc = base.col + dir.dc * dist;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;

        // Vérifier que la cellule précédente est libre (pas d'île ni de pont croisé)
        const prevR = base.row + dir.dr * (dist - 1);
        const prevC = base.col + dir.dc * (dist - 1);
        if (cellState[prevR][prevC] !== 0) break;

        if (cellState[nr][nc] !== 0) break;
        if (!hasOrthogonalIsland(nr, nc)) {
          validDists.push(dist);
        }
      }

      if (validDists.length > 0) {
        // Favorise des segments courts à moyens pour un graphe dense et lisible
        const capped = validDists.filter((d) => d <= preferredMaxSeg);
        const dist = rng.pick(capped.length > 0 ? capped : validDists);
        const nr = base.row + dir.dr * dist;
        const nc = base.col + dir.dc * dist;

        const newId = islands.length;
        cellState[nr][nc] = 1;
        for (let step = 1; step < dist; step++) {
          cellState[base.row + dir.dr * step][base.col + dir.dc * step] = 2;
        }
        islands.push({ id: newId, row: nr, col: nc, target: 0 });
        const count: 1 | 2 = rng.bool(0.45) ? 2 : 1;
        solution[edgeKey(base.id, newId)] = count;
        break;
      }
    }
  }

  if (islands.length < Math.max(6, Math.floor(targetIslands * 0.65))) {
    return null;
  }

  const potentialEdges = computePotentialEdges(rows, cols, islands);

  // Ajouter quelques cycles sans croisement
  const shuffledPotential = rng.shuffle(potentialEdges);
  for (const e of shuffledPotential) {
    if (solution[e.id]) continue;
    if (!rng.bool(extraCycleProb)) continue;

    // Vérifier absence de croisement avec les ponts déjà posés
    let blocked = false;
    for (const other of potentialEdges) {
      if (solution[other.id] && edgesCross(e, other, islands)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      solution[e.id] = rng.bool(0.4) ? 2 : 1;
    }
  }

  // Calcul des cibles par île
  for (const isl of islands) {
    isl.target = 0;
  }
  for (const e of potentialEdges) {
    const c = solution[e.id] ?? 0;
    if (c > 0) {
      islands[e.a].target += c;
      islands[e.b].target += c;
    }
  }

  if (islands.some((isl) => isl.target < 1 || isl.target > 8)) {
    return null;
  }

  return { rows, cols, islands, potentialEdges, solution, difficulty };
}

/**
 * Génère une grille de Hashiwokakero déterministe, connexe et à solution unique.
 */
export function generateHashi(rng: SeededRng, difficulty: Difficulty): HashiInstance {
  const maxAttempts = difficulty === 4 ? 180 : 80;
  const maxNodes = difficulty === 4 ? 25000 : 4000;
  let bestUnique: HashiInstance | null = null;
  let bestUniqueNodes = -1;
  let fallback: HashiInstance | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = buildCandidateHashi(rng.fork(`try:${attempt}`), difficulty);
    if (!candidate) continue;
    fallback = candidate;
    const { solutions, nodes, aborted } = analyzeHashiSolutions(
      candidate.islands,
      candidate.potentialEdges,
      2,
      maxNodes
    );
    if (!aborted && solutions === 1) {
      if (difficulty < 4) {
        return candidate;
      }
      // En niveau Diabolique, privilégier une grille exigeant un vrai raisonnement multi-étapes (nodes >= 3)
      if (nodes > bestUniqueNodes) {
        bestUnique = candidate;
        bestUniqueNodes = nodes;
      }
      if (nodes >= 5 && candidate.islands.length >= 42) {
        return candidate;
      }
    }
  }
  if (bestUnique) return bestUnique;
  if (!fallback) {
    throw new Error('Impossible de générer une grille Hashi valide');
  }
  return fallback;
}

export function createInitialHashiPlayState(instance: HashiInstance): HashiPlayState {
  const bridges: Record<string, 0 | 1 | 2> = {};
  for (const e of instance.potentialEdges) {
    bridges[e.id] = 0;
  }
  return { bridges };
}

export function computeIslandBridgeCounts(
  instance: HashiInstance,
  bridges: Record<string, 0 | 1 | 2>
): number[] {
  const counts = new Array<number>(instance.islands.length).fill(0);
  for (const e of instance.potentialEdges) {
    const c = bridges[e.id] ?? 0;
    if (c > 0) {
      counts[e.a] += c;
      counts[e.b] += c;
    }
  }
  return counts;
}

export function isEdgeBlockedByCrossing(
  edge: HashiPotentialEdge,
  instance: HashiInstance,
  bridges: Record<string, 0 | 1 | 2>
): boolean {
  for (const other of instance.potentialEdges) {
    if (other.id === edge.id) continue;
    if ((bridges[other.id] ?? 0) > 0 && edgesCross(edge, other, instance.islands)) {
      return true;
    }
  }
  return false;
}

export function isHashiSolved(instance: HashiInstance, playState: HashiPlayState): boolean {
  const counts = computeIslandBridgeCounts(instance, playState.bridges);
  for (let i = 0; i < instance.islands.length; i++) {
    if (counts[i] !== instance.islands[i].target) return false;
  }
  // Vérifier absence de croisement
  const activeEdges = instance.potentialEdges.filter((e) => (playState.bridges[e.id] ?? 0) > 0);
  for (let i = 0; i < activeEdges.length; i++) {
    for (let j = i + 1; j < activeEdges.length; j++) {
      if (edgesCross(activeEdges[i], activeEdges[j], instance.islands)) {
        return false;
      }
    }
  }
  return isHashiConnected(instance.islands, instance.potentialEdges, playState.bridges);
}
