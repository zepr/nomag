import type { Difficulty, SeededRng } from '@nomag/lib';
import rawTemplates from '../../data/templates.json';
import type { MazeTemplate } from '../types/template';

export const LABYRINTHE_TEMPLATES: readonly MazeTemplate[] = rawTemplates as unknown as MazeTemplate[];

const TEMPLATE_BY_ID = new Map<string, MazeTemplate>(
  LABYRINTHE_TEMPLATES.map((tpl) => [tpl.id, tpl])
);

export function getTemplatesByDifficulty(difficulty: Difficulty): readonly MazeTemplate[] {
  return LABYRINTHE_TEMPLATES.filter((tpl) => tpl.difficulty === difficulty);
}

export function getTemplateById(id: string): MazeTemplate {
  const tpl = TEMPLATE_BY_ID.get(id);
  if (!tpl) {
    throw new Error(`Modèle de labyrinthe introuvable : ${id}`);
  }
  return tpl;
}

export interface LabyrintheInstance {
  difficulty: Difficulty;
  templateId: string;
  /** Indices (dans template.edges) des murs OUVERTS (passages praticables) */
  openEdgeIndices: number[];
  /** Chemin solution unique (suite d'identifiants de cellules de l'entrée à la sortie) */
  solutionPath: number[];
}

export interface LabyrinthePlayState {
  templateId: string;
  /** Chemin tracé par le joueur, commençant toujours à entryCell */
  path: number[];
}

export type CardinalDirection = 'up' | 'right' | 'down' | 'left';

export interface DirectionBinding {
  cellId: number;
  direction: CardinalDirection;
  arrow: '↑' | '→' | '↓' | '←';
  key: 'ArrowUp' | 'ArrowRight' | 'ArrowDown' | 'ArrowLeft';
  isBacktrack: boolean;
}

const DIRECTIONS: readonly {
  dir: CardinalDirection;
  arrow: '↑' | '→' | '↓' | '←';
  key: 'ArrowUp' | 'ArrowRight' | 'ArrowDown' | 'ArrowLeft';
  vx: number;
  vy: number;
}[] = [
  { dir: 'up', arrow: '↑', key: 'ArrowUp', vx: 0, vy: -1 },
  { dir: 'right', arrow: '→', key: 'ArrowRight', vx: 1, vy: 0 },
  { dir: 'down', arrow: '↓', key: 'ArrowDown', vx: 0, vy: 1 },
  { dir: 'left', arrow: '←', key: 'ArrowLeft', vx: -1, vy: 0 },
];

function buildAdjacency(template: MazeTemplate): { nb: number; edgeIdx: number }[][] {
  const adj: { nb: number; edgeIdx: number }[][] = Array.from(
    { length: template.cells.length },
    () => []
  );
  for (let i = 0; i < template.edges.length; i++) {
    const e = template.edges[i];
    adj[e.u].push({ nb: e.v, edgeIdx: i });
    adj[e.v].push({ nb: e.u, edgeIdx: i });
  }
  return adj;
}

/**
 * Creuse un labyrinthe parfait (arbre couvrant) sur le graphe prédécoupé du modèle,
 * en limitant de préférence le degré ouvert à 4 pour garantir un pilotage clavier
 * sans ambiguïté (4 flèches directionnelles) sur toutes les géométries non carrées.
 */
function carveSpanningTree(
  template: MazeTemplate,
  adj: { nb: number; edgeIdx: number }[][],
  rng: SeededRng,
  newestProb: number
): number[] {
  const n = template.cells.length;
  const visited = new Uint8Array(n);
  const openDegree = new Uint8Array(n);
  const openEdges: number[] = [];

  const start = rng.int(0, n - 1);
  visited[start] = 1;
  const active: number[] = [start];

  while (active.length > 0) {
    // Choisir une cellule active : privilégier la plus récente (couloirs sinueux)
    // tout en préférant les cellules de degré ouvert < 4
    let pickIdx: number;
    if (rng.bool(newestProb)) {
      pickIdx = active.length - 1;
    } else {
      pickIdx = rng.int(0, active.length - 1);
    }

    const u = active[pickIdx];
    const unvisitedNbs = adj[u].filter((item) => !visited[item.nb]);

    if (unvisitedNbs.length === 0) {
      active.splice(pickIdx, 1);
      continue;
    }

    // Si u a déjà 4 passages ouverts, chercher si une autre cellule active a degré < 4
    if (openDegree[u] >= 4) {
      const altIdx = active.findIndex(
        (c) => openDegree[c] < 4 && adj[c].some((item) => !visited[item.nb])
      );
      if (altIdx !== -1) {
        const altU = active[altIdx];
        const altNbs = adj[altU].filter((item) => !visited[item.nb]);
        const chosen = rng.pick(altNbs);
        visited[chosen.nb] = 1;
        openDegree[altU]++;
        openDegree[chosen.nb]++;
        openEdges.push(chosen.edgeIdx);
        active.push(chosen.nb);
        continue;
      }
    }

    const chosen = rng.pick(unvisitedNbs);
    visited[chosen.nb] = 1;
    openDegree[u]++;
    openDegree[chosen.nb]++;
    openEdges.push(chosen.edgeIdx);
    active.push(chosen.nb);
  }

  openEdges.sort((a, b) => a - b);
  return openEdges;
}

function findSolutionPath(
  template: MazeTemplate,
  openEdgeIndices: readonly number[]
): number[] {
  const n = template.cells.length;
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const idx of openEdgeIndices) {
    const e = template.edges[idx];
    adj[e.u].push(e.v);
    adj[e.v].push(e.u);
  }

  const parent = new Int32Array(n).fill(-1);
  const seen = new Uint8Array(n);
  const queue: number[] = [template.entryCell];
  seen[template.entryCell] = 1;

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === template.exitCell) break;
    for (const nb of adj[cur]) {
      if (!seen[nb]) {
        seen[nb] = 1;
        parent[nb] = cur;
        queue.push(nb);
      }
    }
  }

  if (!seen[template.exitCell]) return [];
  const path: number[] = [];
  let cur = template.exitCell;
  while (cur !== -1) {
    path.push(cur);
    cur = parent[cur];
  }
  path.reverse();
  return path;
}

function scoreMazeComplexity(
  template: MazeTemplate,
  openEdgeIndices: readonly number[],
  solutionPath: readonly number[]
): number {
  const n = template.cells.length;
  const deg = new Uint8Array(n);
  for (const idx of openEdgeIndices) {
    const e = template.edges[idx];
    deg[e.u]++;
    deg[e.v]++;
  }
  const solSet = new Set(solutionPath);
  let branchPointsOnSol = 0;
  let deadEnds = 0;
  for (let i = 0; i < n; i++) {
    if (deg[i] === 1 && i !== template.entryCell && i !== template.exitCell) deadEnds++;
    if (solSet.has(i) && deg[i] >= 3) branchPointsOnSol++;
  }
  // Favoriser un chemin solution très long jalonné de nombreux embranchements trompeurs
  return solutionPath.length * 3 + branchPointsOnSol * 2 + deadEnds * 0.5;
}

/**
 * Génère un labyrinthe déterministe uniquement en ouvrant/fermant les murs
 * pré-calculés du modèle choisi (aucune analyse d'image ni calcul géométrique).
 */
export function generateLabyrinthe(rng: SeededRng, difficulty: Difficulty): LabyrintheInstance {
  const pool = getTemplatesByDifficulty(difficulty);
  const template = rng.pick(pool);
  const adj = buildAdjacency(template);

  // Probabilité de couloirs longs (DFS) vs embranchements (Prim) selon la difficulté
  const newestProb =
    difficulty === 1 ? 0.72 : difficulty === 2 ? 0.84 : difficulty === 3 ? 0.92 : 0.95;
  const candidateTries = difficulty === 1 ? 2 : difficulty <= 3 ? 4 : 16;

  let bestOpen: number[] = [];
  let bestSolution: number[] = [];
  let bestScore = -1;

  for (let attempt = 0; attempt < candidateTries; attempt++) {
    const subRng = rng.fork(`carve-${attempt}`);
    const open = carveSpanningTree(template, adj, subRng, newestProb);
    const sol = findSolutionPath(template, open);
    const score =
      difficulty === 4 ? scoreMazeComplexity(template, open, sol) : sol.length;
    if (score > bestScore) {
      bestScore = score;
      bestOpen = open;
      bestSolution = sol;
    }
  }

  return {
    difficulty,
    templateId: template.id,
    openEdgeIndices: bestOpen,
    solutionPath: bestSolution,
  };
}

export function createInitialLabyrinthePlayState(instance: LabyrintheInstance): LabyrinthePlayState {
  const template = getTemplateById(instance.templateId);
  return {
    templateId: instance.templateId,
    path: [template.entryCell],
  };
}

export function buildOpenAdjacencyMap(instance: LabyrintheInstance): Map<number, number[]> {
  const template = getTemplateById(instance.templateId);
  const map = new Map<number, number[]>();
  for (const idx of instance.openEdgeIndices) {
    const e = template.edges[idx];
    let au = map.get(e.u);
    if (!au) {
      au = [];
      map.set(e.u, au);
    }
    au.push(e.v);
    let av = map.get(e.v);
    if (!av) {
      av = [];
      map.set(e.v, av);
    }
    av.push(e.u);
  }
  return map;
}

export function getOpenNeighbors(instance: LabyrintheInstance, cellId: number): number[] {
  const template = getTemplateById(instance.templateId);
  const res: number[] = [];
  for (const idx of instance.openEdgeIndices) {
    const e = template.edges[idx];
    if (e.u === cellId) res.push(e.v);
    else if (e.v === cellId) res.push(e.u);
  }
  return res;
}

export function normalizePlayState(
  instance: LabyrintheInstance,
  playState: LabyrinthePlayState | null | undefined
): LabyrinthePlayState {
  const template = getTemplateById(instance.templateId);
  if (!playState || playState.templateId !== instance.templateId || !Array.isArray(playState.path)) {
    return createInitialLabyrinthePlayState(instance);
  }
  if (playState.path.length === 0 || playState.path[0] !== template.entryCell) {
    return createInitialLabyrinthePlayState(instance);
  }

  const adj = buildOpenAdjacencyMap(instance);
  const clean: number[] = [template.entryCell];
  for (let i = 1; i < playState.path.length; i++) {
    const prev = clean[clean.length - 1];
    const next = playState.path[i];
    const nbs = adj.get(prev);
    if (nbs && nbs.includes(next)) {
      clean.push(next);
    } else {
      break;
    }
  }
  return { templateId: instance.templateId, path: clean };
}

export function advanceLabyrinthePath(
  instance: LabyrintheInstance,
  playState: LabyrinthePlayState,
  targetCell: number
): LabyrinthePlayState {
  const safe = normalizePlayState(instance, playState);
  const { path } = safe;
  const current = path[path.length - 1];

  // Cliquer sur la case courante efface la dernière case (sauf l'entrée)
  if (targetCell === current) {
    if (path.length <= 1) return safe;
    return { templateId: instance.templateId, path: path.slice(0, -1) };
  }

  // Cliquer sur une case déjà présente dans le parcours revient directement à cette case
  const existingIdx = path.indexOf(targetCell);
  if (existingIdx !== -1) {
    return { templateId: instance.templateId, path: path.slice(0, existingIdx + 1) };
  }

  // Avancer d'une case si le passage est ouvert
  const nbs = getOpenNeighbors(instance, current);
  if (nbs.includes(targetCell)) {
    return { templateId: instance.templateId, path: [...path, targetCell] };
  }

  return safe;
}

export function popLabyrintheStep(
  instance: LabyrintheInstance,
  playState: LabyrinthePlayState
): LabyrinthePlayState {
  const safe = normalizePlayState(instance, playState);
  if (safe.path.length <= 1) return safe;
  return { templateId: instance.templateId, path: safe.path.slice(0, -1) };
}

export function isLabyrintheSolved(
  instance: LabyrintheInstance,
  playState: LabyrinthePlayState
): boolean {
  const template = getTemplateById(instance.templateId);
  const safe = normalizePlayState(instance, playState);
  return (
    safe.path.length >= 2 &&
    safe.path[0] === template.entryCell &&
    safe.path[safe.path.length - 1] === template.exitCell
  );
}

/**
 * Associe chaque passage ouvert adjacent à la position actuelle à une flèche
 * directionnelle unique (↑, →, ↓, ←) par appariement angulaire optimal.
 * Permet de jouer au clavier de façon naturelle sur des cases triangulaires,
 * hexagonales, pentagonales, concentriques ou Voronoï.
 */
export function computeDirectionBindings(
  instance: LabyrintheInstance,
  playState: LabyrinthePlayState
): DirectionBinding[] {
  const template = getTemplateById(instance.templateId);
  const safe = normalizePlayState(instance, playState);
  const currentId = safe.path[safe.path.length - 1];
  const prevId = safe.path.length >= 2 ? safe.path[safe.path.length - 2] : null;
  const current = template.cells[currentId];
  if (!current) return [];

  const openNbs = getOpenNeighbors(instance, currentId);
  const forward = openNbs.filter((id) => id !== prevId);
  const candidates: { cellId: number; isBacktrack: boolean; vx: number; vy: number }[] = [];

  for (const id of forward) {
    const c = template.cells[id];
    const dx = c.cx - current.cx;
    const dy = c.cy - current.cy;
    const len = Math.hypot(dx, dy) || 1;
    candidates.push({ cellId: id, isBacktrack: false, vx: dx / len, vy: dy / len });
  }
  if (prevId !== null && openNbs.includes(prevId) && candidates.length < 4) {
    const c = template.cells[prevId];
    const dx = c.cx - current.cx;
    const dy = c.cy - current.cy;
    const len = Math.hypot(dx, dy) || 1;
    candidates.push({ cellId: prevId, isBacktrack: true, vx: dx / len, vy: dy / len });
  }

  // Au plus 4 candidats (les passages ouverts sont bornés à 4)
  const items = candidates.slice(0, 4);
  if (items.length === 0) return [];

  // Recherche exhaustive de l'injection optimale items -> 4 directions cardinales (<= 24 cas)
  let bestScore = -Infinity;
  let bestAssign: number[] = [];
  const used = [false, false, false, false];
  const currentAssign: number[] = [];

  const search = (idx: number, score: number) => {
    if (idx === items.length) {
      if (score > bestScore) {
        bestScore = score;
        bestAssign = [...currentAssign];
      }
      return;
    }
    const item = items[idx];
    for (let d = 0; d < 4; d++) {
      if (used[d]) continue;
      used[d] = true;
      currentAssign.push(d);
      const dot = item.vx * DIRECTIONS[d].vx + item.vy * DIRECTIONS[d].vy;
      search(idx + 1, score + dot);
      currentAssign.pop();
      used[d] = false;
    }
  };

  search(0, 0);

  return items.map((item, idx) => {
    const d = DIRECTIONS[bestAssign[idx]];
    return {
      cellId: item.cellId,
      direction: d.dir,
      arrow: d.arrow,
      key: d.key,
      isBacktrack: item.isBacktrack,
    };
  });
}
