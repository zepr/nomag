import type { Difficulty, SeededRng } from '@nomag/lib';
import rawScenarios from '../../data/scenarios.json';

export interface ScenarioCategory {
  name: string;
  phraseName: string;
  ordered?: boolean;
  beforeVerb?: string;
  adjBeforeVerb?: string;
  items: string[];
}

export interface LogigrammeScenario {
  id: string;
  theme: string;
  title: string;
  story: string;
  entityNoun: string;
  categories: ScenarioCategory[];
}

export interface ItemRef {
  cat: number;
  val: number;
}

export type ClueConstraint =
  | { type: 'direct_pos'; a: ItemRef; b: ItemRef }
  | { type: 'direct_neg'; a: ItemRef; b: ItemRef }
  | { type: 'order_before'; a: ItemRef; b: ItemRef }
  | { type: 'order_adj_before'; a: ItemRef; b: ItemRef }
  | { type: 'order_neighbor'; a: ItemRef; b: ItemRef }
  | { type: 'not_neighbor'; a: ItemRef; b: ItemRef }
  | { type: 'either_or'; a: ItemRef; b: ItemRef; c: ItemRef; d: ItemRef };

export interface LogigrammeClue {
  id: number;
  text: string;
  constraint: ClueConstraint;
}

export interface LogigrammeInstance {
  scenarioId: string;
  theme: string;
  title: string;
  story: string;
  entityNoun: string;
  difficulty: Difficulty;
  /** Nombre d'éléments par catégorie (4 ou 5) */
  size: number;
  /** Catégories retenues (3 en Facile, 4 en Intermédiaire/Difficile) */
  categories: ScenarioCategory[];
  /**
   * solutionPos[cat][val] = index (0..size-1) dans la catégorie 0 (ordonnée).
   * Deux éléments (c1, v1) et (c2, v2) sont associés ssi solutionPos[c1][v1] === solutionPos[c2][v2].
   */
  solutionPos: number[][];
  /**
   * Tableau récapitulatif ordonné par catégorie 0 :
   * solutionRows[pos][cat] = valIdx
   */
  solutionRows: number[][];
  /** Liste minimale d'indices garantissant une solution unique */
  clues: LogigrammeClue[];
}

export type CellMark = -1 | 0 | 1; // -1 = Faux (croix), 0 = Vide, 1 = Vrai (check)

export interface LogigrammePlayState {
  /** Clé `${rb}:${cb}:${r}:${c}` -> -1 | 0 | 1 */
  marks: Record<string, CellMark>;
  /** Indices cochés comme traités par le joueur */
  crossedClues: number[];
  history?: Record<string, CellMark>[];
}

const SCENARIOS = rawScenarios.scenarios as LogigrammeScenario[];

export function getLogigrammeScenarioStats(): { count: number; license: string } {
  return { count: SCENARIOS.length, license: rawScenarios.license };
}

/**
 * Ordre des catégories sur les lignes et colonnes de la grille en escalier :
 * - Colonnes (gauche -> droite) : [1, 2, ..., numCats - 1]
 * - Lignes (haut -> bas)        : [0, numCats - 1, numCats - 2, ..., 2]
 * Une sous-grille (rb, cb) existe ssi cb < (numCats - 1) - rb.
 */
export function getStaircaseAxes(numCats: number): {
  rowCats: number[];
  colCats: number[];
} {
  const colCats: number[] = [];
  for (let c = 1; c < numCats; c++) colCats.push(c);

  const rowCats: number[] = [0];
  for (let c = numCats - 1; c >= 2; c--) rowCats.push(c);

  return { rowCats, colCats };
}

export function cellKey(rb: number, cb: number, r: number, c: number): string {
  return `${rb}:${cb}:${r}:${c}`;
}

export function isSubgridValid(numCats: number, rb: number, cb: number): boolean {
  const blocks = numCats - 1;
  return rb >= 0 && rb < blocks && cb >= 0 && cb < blocks - rb;
}

// ============================================================================
// Solveur CSP exact par masques de bits (unicité & élagage minimal)
// ============================================================================

function lowestBitIndex(mask: number): number {
  return 31 - Math.clz32(mask & -mask);
}

function highestBitIndex(mask: number): number {
  return 31 - Math.clz32(mask);
}

function popcount(mask: number): number {
  let m = mask;
  let c = 0;
  while (m !== 0) {
    m &= m - 1;
    c++;
  }
  return c;
}

export function countLogigrammeSolutions(
  numCats: number,
  size: number,
  constraints: readonly ClueConstraint[],
  limit = 2,
  maxNodes = 6000
): number {
  const fullMask = (1 << size) - 1;
  const initDomains: number[][] = Array.from({ length: numCats }, (_, c) =>
    Array.from({ length: size }, (_, v) => (c === 0 ? 1 << v : fullMask))
  );

  let solutions = 0;
  let nodes = 0;
  let aborted = false;

  function propagate(dom: number[][]): boolean {
    let changed = true;
    while (changed) {
      changed = false;

      // 1. All-different dans chaque catégorie >= 1
      for (let c = 1; c < numCats; c++) {
        for (let v = 0; v < size; v++) {
          const m = dom[c][v];
          if (m === 0) return false;
          if ((m & (m - 1)) === 0) {
            for (let ov = 0; ov < size; ov++) {
              if (ov !== v && (dom[c][ov] & m) !== 0) {
                dom[c][ov] &= ~m;
                if (dom[c][ov] === 0) return false;
                changed = true;
              }
            }
          }
        }
        // Hidden single par position p
        for (let p = 0; p < size; p++) {
          const bit = 1 << p;
          let count = 0;
          let lastV = -1;
          for (let v = 0; v < size; v++) {
            if ((dom[c][v] & bit) !== 0) {
              count++;
              lastV = v;
            }
          }
          if (count === 0) return false;
          if (count === 1 && dom[c][lastV] !== bit) {
            dom[c][lastV] = bit;
            changed = true;
          }
        }
      }

      // 2. Contraintes des indices
      for (const cl of constraints) {
        switch (cl.type) {
          case 'direct_pos': {
            const inter = dom[cl.a.cat][cl.a.val] & dom[cl.b.cat][cl.b.val];
            if (inter === 0) return false;
            if (dom[cl.a.cat][cl.a.val] !== inter) {
              dom[cl.a.cat][cl.a.val] = inter;
              changed = true;
            }
            if (dom[cl.b.cat][cl.b.val] !== inter) {
              dom[cl.b.cat][cl.b.val] = inter;
              changed = true;
            }
            break;
          }
          case 'direct_neg': {
            const ma = dom[cl.a.cat][cl.a.val];
            const mb = dom[cl.b.cat][cl.b.val];
            if ((ma & (ma - 1)) === 0 && (mb & ma) !== 0) {
              dom[cl.b.cat][cl.b.val] &= ~ma;
              if (dom[cl.b.cat][cl.b.val] === 0) return false;
              changed = true;
            }
            const mb2 = dom[cl.b.cat][cl.b.val];
            if ((mb2 & (mb2 - 1)) === 0 && (dom[cl.a.cat][cl.a.val] & mb2) !== 0) {
              dom[cl.a.cat][cl.a.val] &= ~mb2;
              if (dom[cl.a.cat][cl.a.val] === 0) return false;
              changed = true;
            }
            break;
          }
          case 'order_before': {
            const ma = dom[cl.a.cat][cl.a.val];
            const mb = dom[cl.b.cat][cl.b.val];
            const maxB = highestBitIndex(mb);
            const minA = lowestBitIndex(ma);
            const allowedA = maxB > 0 ? (1 << maxB) - 1 : 0;
            const allowedB = fullMask & ~((1 << (minA + 1)) - 1);
            const newA = ma & allowedA;
            const newB = mb & allowedB;
            if (newA === 0 || newB === 0) return false;
            if (newA !== ma) {
              dom[cl.a.cat][cl.a.val] = newA;
              changed = true;
            }
            if (newB !== mb) {
              dom[cl.b.cat][cl.b.val] = newB;
              changed = true;
            }
            break;
          }
          case 'order_adj_before': {
            const ma = dom[cl.a.cat][cl.a.val];
            const mb = dom[cl.b.cat][cl.b.val];
            const newA = ma & (mb >>> 1);
            const newB = mb & ((ma << 1) & fullMask);
            if (newA === 0 || newB === 0) return false;
            if (newA !== ma) {
              dom[cl.a.cat][cl.a.val] = newA;
              changed = true;
            }
            if (newB !== mb) {
              dom[cl.b.cat][cl.b.val] = newB;
              changed = true;
            }
            break;
          }
          case 'order_neighbor': {
            const ma = dom[cl.a.cat][cl.a.val];
            const mb = dom[cl.b.cat][cl.b.val];
            const neighB = ((mb << 1) & fullMask) | (mb >>> 1);
            const neighA = ((ma << 1) & fullMask) | (ma >>> 1);
            const newA = ma & neighB;
            const newB = mb & neighA;
            if (newA === 0 || newB === 0) return false;
            if (newA !== ma) {
              dom[cl.a.cat][cl.a.val] = newA;
              changed = true;
            }
            if (newB !== mb) {
              dom[cl.b.cat][cl.b.val] = newB;
              changed = true;
            }
            break;
          }
          case 'not_neighbor': {
            // |pos(a) - pos(b)| >= 2 (ni identiques ni consécutifs)
            const ma = dom[cl.a.cat][cl.a.val];
            const mb = dom[cl.b.cat][cl.b.val];
            if ((ma & (ma - 1)) === 0) {
              const forbid = ma | ((ma << 1) & fullMask) | (ma >>> 1);
              if ((mb & forbid) !== 0) {
                dom[cl.b.cat][cl.b.val] &= ~forbid;
                if (dom[cl.b.cat][cl.b.val] === 0) return false;
                changed = true;
              }
            }
            const mb2 = dom[cl.b.cat][cl.b.val];
            if ((mb2 & (mb2 - 1)) === 0) {
              const forbid = mb2 | ((mb2 << 1) & fullMask) | (mb2 >>> 1);
              if ((dom[cl.a.cat][cl.a.val] & forbid) !== 0) {
                dom[cl.a.cat][cl.a.val] &= ~forbid;
                if (dom[cl.a.cat][cl.a.val] === 0) return false;
                changed = true;
              }
            }
            break;
          }
          case 'either_or': {
            const ma = dom[cl.a.cat][cl.a.val];
            const mb = dom[cl.b.cat][cl.b.val];
            const mc = dom[cl.c.cat][cl.c.val];
            const md = dom[cl.d.cat][cl.d.val];
            // Option 1: a==b et c==d (et a!=c)
            const opt1 = (ma & mb) !== 0 && (mc & md) !== 0 && !((ma & mb) === (mc & md) && popcount(ma & mb) === 1);
            // Option 2: a==d et c==b (et a!=c)
            const opt2 = (ma & md) !== 0 && (mc & mb) !== 0 && !((ma & md) === (mc & mb) && popcount(ma & md) === 1);
            if (!opt1 && !opt2) return false;
            if (opt1 && !opt2) {
              const i1 = ma & mb;
              const i2 = mc & md;
              if (i1 === 0 || i2 === 0) return false;
              if (dom[cl.a.cat][cl.a.val] !== i1) { dom[cl.a.cat][cl.a.val] = i1; changed = true; }
              if (dom[cl.b.cat][cl.b.val] !== i1) { dom[cl.b.cat][cl.b.val] = i1; changed = true; }
              if (dom[cl.c.cat][cl.c.val] !== i2) { dom[cl.c.cat][cl.c.val] = i2; changed = true; }
              if (dom[cl.d.cat][cl.d.val] !== i2) { dom[cl.d.cat][cl.d.val] = i2; changed = true; }
            } else if (!opt1 && opt2) {
              const i1 = ma & md;
              const i2 = mc & mb;
              if (i1 === 0 || i2 === 0) return false;
              if (dom[cl.a.cat][cl.a.val] !== i1) { dom[cl.a.cat][cl.a.val] = i1; changed = true; }
              if (dom[cl.d.cat][cl.d.val] !== i1) { dom[cl.d.cat][cl.d.val] = i1; changed = true; }
              if (dom[cl.c.cat][cl.c.val] !== i2) { dom[cl.c.cat][cl.c.val] = i2; changed = true; }
              if (dom[cl.b.cat][cl.b.val] !== i2) { dom[cl.b.cat][cl.b.val] = i2; changed = true; }
            } else {
              const newA = ma & (mb | md);
              const newC = mc & (mb | md);
              const newB = mb & (ma | mc);
              const newD = md & (ma | mc);
              if (newA === 0 || newB === 0 || newC === 0 || newD === 0) return false;
              if (newA !== ma) { dom[cl.a.cat][cl.a.val] = newA; changed = true; }
              if (newB !== mb) { dom[cl.b.cat][cl.b.val] = newB; changed = true; }
              if (newC !== mc) { dom[cl.c.cat][cl.c.val] = newC; changed = true; }
              if (newD !== md) { dom[cl.d.cat][cl.d.val] = newD; changed = true; }
            }
            break;
          }
        }
      }
    }
    return true;
  }

  function dfs(dom: number[][]): void {
    if (solutions >= limit || aborted) return;
    nodes++;
    if (nodes > maxNodes) {
      aborted = true;
      return;
    }

    if (!propagate(dom)) return;

    // Choisir la variable (c, v) non fixée avec le plus petit domaine (MRV)
    let bestC = -1;
    let bestV = -1;
    let bestSize = Infinity;
    for (let c = 1; c < numCats; c++) {
      for (let v = 0; v < size; v++) {
        const cnt = popcount(dom[c][v]);
        if (cnt > 1 && cnt < bestSize) {
          bestSize = cnt;
          bestC = c;
          bestV = v;
        }
      }
    }

    if (bestC === -1) {
      solutions++;
      return;
    }

    let m = dom[bestC][bestV];
    while (m !== 0) {
      const bit = m & -m;
      m ^= bit;
      const copy = dom.map((row) => [...row]);
      copy[bestC][bestV] = bit;
      dfs(copy);
      if (solutions >= limit || aborted) return;
    }
  }

  dfs(initDomains);
  return aborted ? limit : solutions;
}

// ============================================================================
// Formulation naturelle des indices en français
// ============================================================================

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatSubject(ref: ItemRef, scenario: LogigrammeScenario, cats: ScenarioCategory[]): string {
  const cat = cats[ref.cat];
  const label = cat.items[ref.val];
  if (ref.cat === 1) {
    // Catégorie Prénom : utilisé directement comme sujet ("Camille")
    return label;
  }
  return `${scenario.entityNoun} ayant pour ${cat.phraseName} « ${label} »`;
}

function formatClueText(
  constraint: ClueConstraint,
  scenario: LogigrammeScenario,
  cats: ScenarioCategory[]
): string {
  const orderedCat = cats[0];
  const beforeVerb = orderedCat.beforeVerb ?? 'précède';
  const adjBeforeVerb = orderedCat.adjBeforeVerb ?? 'précède juste';

  switch (constraint.type) {
    case 'direct_pos': {
      // Préférer le prénom en sujet s'il fait partie de la paire
      const [sub, obj] = constraint.b.cat === 1 ? [constraint.b, constraint.a] : [constraint.a, constraint.b];
      const subject = capitalize(formatSubject(sub, scenario, cats));
      const objCat = cats[obj.cat];
      return `${subject} a pour ${objCat.phraseName} « ${objCat.items[obj.val]} ».`;
    }
    case 'direct_neg': {
      const [sub, obj] = constraint.b.cat === 1 ? [constraint.b, constraint.a] : [constraint.a, constraint.b];
      const subject = capitalize(formatSubject(sub, scenario, cats));
      const objCat = cats[obj.cat];
      return `${subject} n’a pas pour ${objCat.phraseName} « ${objCat.items[obj.val]} ».`;
    }
    case 'order_before': {
      const left = capitalize(formatSubject(constraint.a, scenario, cats));
      const right = formatSubject(constraint.b, scenario, cats);
      return `${left} ${beforeVerb} ${right}.`;
    }
    case 'order_adj_before': {
      const left = capitalize(formatSubject(constraint.a, scenario, cats));
      const right = formatSubject(constraint.b, scenario, cats);
      return `${left} ${adjBeforeVerb} ${right}.`;
    }
    case 'order_neighbor': {
      const left = capitalize(formatSubject(constraint.a, scenario, cats));
      const right = formatSubject(constraint.b, scenario, cats);
      return `${left} et ${right} occupent deux positions consécutives (${orderedCat.name}).`;
    }
    case 'not_neighbor': {
      const left = capitalize(formatSubject(constraint.a, scenario, cats));
      const right = formatSubject(constraint.b, scenario, cats);
      return `${left} et ${right} ne sont ni à la même position ni voisins (${orderedCat.name}).`;
    }
    case 'either_or': {
      const sA = formatSubject(constraint.a, scenario, cats);
      const sC = formatSubject(constraint.c, scenario, cats);
      const catB = cats[constraint.b.cat];
      const catD = cats[constraint.d.cat];
      return `Entre ${sA} et ${sC}, l’un a pour ${catB.phraseName} « ${catB.items[constraint.b.val]} » et l’autre a pour ${catD.phraseName} « ${catD.items[constraint.d.val]} ».`;
    }
  }
}

const DIFF_CONFIG: Record<Difficulty, { numCats: number; size: number; maxDirectPos: number }> = {
  1: { numCats: 3, size: 4, maxDirectPos: 3 },
  2: { numCats: 4, size: 4, maxDirectPos: 2 },
  3: { numCats: 4, size: 5, maxDirectPos: 1 },
  4: { numCats: 5, size: 6, maxDirectPos: 0 },
};

/**
 * Génère un Logigramme 100 % déterministe à partir des 200 scénarios,
 * avec une solution mathématiquement unique et un jeu d'indices minimal.
 */
export function generateLogigramme(rng: SeededRng, difficulty: Difficulty): LogigrammeInstance {
  const { numCats, size, maxDirectPos } = DIFF_CONFIG[difficulty];
  const scenario = rng.pick(SCENARIOS);

  // Sélectionner `numCats` catégories et `size` éléments par catégorie
  const categories: ScenarioCategory[] = scenario.categories.slice(0, numCats).map((cat, cIdx) => ({
    ...cat,
    // Conserver l'ordre naturel pour la catégorie 0 (ordonnée), piocher les autres de façon déterministe
    items: cIdx === 0 ? cat.items.slice(0, size) : rng.shuffle(cat.items).slice(0, size),
  }));

  // Construire la solution cachée (bijections aléatoires vers la catégorie 0)
  const solutionPos: number[][] = [];
  const solutionRows: number[][] = Array.from({ length: size }, () => new Array<number>(numCats).fill(0));

  for (let c = 0; c < numCats; c++) {
    const positions = c === 0 ? Array.from({ length: size }, (_, i) => i) : rng.shuffle(Array.from({ length: size }, (_, i) => i));
    solutionPos.push(positions);
    for (let v = 0; v < size; v++) {
      solutionRows[positions[v]][c] = v;
    }
  }

  // Générer un pool riche d'indices vrais
  const directPosPool: ClueConstraint[] = [];
  const directNegPool: ClueConstraint[] = [];
  const adjPool: ClueConstraint[] = [];
  const beforePool: ClueConstraint[] = [];
  const neighborPool: ClueConstraint[] = [];
  const notNeighborPool: ClueConstraint[] = [];
  const eitherOrPool: ClueConstraint[] = [];

  for (let c1 = 0; c1 < numCats; c1++) {
    for (let c2 = c1 + 1; c2 < numCats; c2++) {
      for (let v1 = 0; v1 < size; v1++) {
        for (let v2 = 0; v2 < size; v2++) {
          const p1 = solutionPos[c1][v1];
          const p2 = solutionPos[c2][v2];
          if (p1 === p2) {
            directPosPool.push({ type: 'direct_pos', a: { cat: c1, val: v1 }, b: { cat: c2, val: v2 } });
          } else {
            directNegPool.push({ type: 'direct_neg', a: { cat: c1, val: v1 }, b: { cat: c2, val: v2 } });
          }
        }
      }
    }
  }

  // Indices d'ordre (uniquement sur des items de catégories >= 1)
  const nonOrderedRefs: ItemRef[] = [];
  for (let c = 1; c < numCats; c++) {
    for (let v = 0; v < size; v++) {
      nonOrderedRefs.push({ cat: c, val: v });
    }
  }

  for (let i = 0; i < nonOrderedRefs.length; i++) {
    for (let j = i + 1; j < nonOrderedRefs.length; j++) {
      const r1 = nonOrderedRefs[i];
      const r2 = nonOrderedRefs[j];
      const p1 = solutionPos[r1.cat][r1.val];
      const p2 = solutionPos[r2.cat][r2.val];
      if (p1 === p2) continue;
      const first = p1 < p2 ? r1 : r2;
      const second = p1 < p2 ? r2 : r1;
      const diff = Math.abs(p1 - p2);
      if (diff === 1) {
        adjPool.push({ type: 'order_adj_before', a: first, b: second });
        neighborPool.push({ type: 'order_neighbor', a: first, b: second });
      } else {
        beforePool.push({ type: 'order_before', a: first, b: second });
        if (difficulty === 4) {
          notNeighborPool.push({ type: 'not_neighbor', a: first, b: second });
        }
      }
    }
  }

  // Indices disjonctifs « Entre X et Y, l'un... et l'autre... » (Intermédiaire / Difficile / Diabolique)
  const eitherLimit = difficulty === 4 ? 40 : 25;
  if (difficulty >= 2) {
    const sampleRefs = rng.shuffle(nonOrderedRefs);
    for (let i = 0; i < Math.min(24, sampleRefs.length); i++) {
      const a = sampleRefs[i];
      const pA = solutionPos[a.cat][a.val];
      for (let j = i + 1; j < Math.min(24, sampleRefs.length); j++) {
        const c = sampleRefs[j];
        if (c.cat !== a.cat) continue;
        const pC = solutionPos[c.cat][c.val];
        if (pA === pC) continue;
        // Choisir deux attributs dans d'autres catégories
        const otherCats = Array.from({ length: numCats }, (_, k) => k).filter((k) => k !== a.cat);
        const catB = rng.pick(otherCats);
        const catD = rng.pick(otherCats);
        const b: ItemRef = { cat: catB, val: solutionRows[pA][catB] };
        const d: ItemRef = { cat: catD, val: solutionRows[pC][catD] };
        eitherOrPool.push({ type: 'either_or', a, b, c, d });
        if (eitherOrPool.length >= eitherLimit) break;
      }
      if (eitherOrPool.length >= eitherLimit) break;
    }
  }

  // Composer l'ordre de priorité du pool selon la difficulté
  const sAdj = rng.shuffle(adjPool);
  const sBefore = rng.shuffle(beforePool);
  const sNeg = rng.shuffle(directNegPool);
  const sPos = rng.shuffle(directPosPool);
  const sNeigh = rng.shuffle(neighborPool);
  const sNotNeigh = rng.shuffle(notNeighborPool);
  const sEither = rng.shuffle(eitherOrPool);

  // Alterner les types d'indices en round-robin pour des énoncés variés et naturels
  function interleave(buckets: ClueConstraint[][]): ClueConstraint[] {
    const out: ClueConstraint[] = [];
    const maxLen = Math.max(0, ...buckets.map((b) => b.length));
    for (let i = 0; i < maxLen; i++) {
      for (const b of buckets) {
        if (i < b.length) out.push(b[i]);
      }
    }
    return out;
  }

  let orderedCandidates: ClueConstraint[];
  if (difficulty === 1) {
    orderedCandidates = [
      ...interleave([sPos.slice(0, maxDirectPos), sAdj.slice(0, 4), sNeg.slice(0, 8), sBefore.slice(0, 6)]),
      ...sPos.slice(maxDirectPos),
      ...sNeg.slice(8),
    ];
  } else if (difficulty === 2) {
    orderedCandidates = [
      ...interleave([
        sNeg.slice(0, 10),
        sAdj.slice(0, 5),
        sBefore.slice(0, 8),
        sEither.slice(0, 3),
        sNeigh.slice(0, 4),
        sPos.slice(0, maxDirectPos),
      ]),
      ...sAdj.slice(5),
      ...sNeg.slice(10),
      ...sPos.slice(maxDirectPos),
    ];
  } else if (difficulty === 3) {
    orderedCandidates = [
      ...interleave([
        sNeg.slice(0, 14),
        sBefore.slice(0, 10),
        sEither.slice(0, 3),
        sNeigh.slice(0, 6),
        sAdj.slice(0, 6),
        sPos.slice(0, maxDirectPos),
      ]),
      ...sAdj.slice(6),
      ...sBefore.slice(10),
      ...sNeg.slice(14),
      ...sPos.slice(maxDirectPos),
    ];
  } else {
    // Diabolique (5x6) : zéro indice direct positif en priorité, majorité d'indices indirects et disjonctifs
    orderedCandidates = [
      ...interleave([
        sEither.slice(0, 8),
        sBefore.slice(0, 18),
        sNotNeigh.slice(0, 10),
        sNeg.slice(0, 22),
        sNeigh.slice(0, 10),
        sAdj.slice(0, 10),
      ]),
      ...sAdj.slice(10),
      ...sBefore.slice(18),
      ...sNeg.slice(22),
      ...sEither.slice(8),
      ...sPos,
    ];
  }

  // Construction incrémentale jusqu'à unicité stricte
  const maxNodes = difficulty === 4 ? 25000 : 6000;
  const selected: ClueConstraint[] = [];
  let prevSolCount = countLogigrammeSolutions(numCats, size, selected, 25, maxNodes);

  for (const cand of orderedCandidates) {
    if (prevSolCount === 1) break;
    selected.push(cand);
    const nextSolCount = countLogigrammeSolutions(numCats, size, selected, 25, maxNodes);
    if (nextSolCount === 1) {
      prevSolCount = 1;
      break;
    }
    // Si on est encore >= 25 solutions, accepter les premiers indices qui apportent de l'information
    if (nextSolCount < prevSolCount || (prevSolCount >= 25 && selected.length < size * numCats)) {
      prevSolCount = nextSolCount;
    } else {
      selected.pop();
    }
  }

  // Sécurité : si toujours > 1 solution (cas très rare), compléter avec direct_pos
  if (countLogigrammeSolutions(numCats, size, selected, 2, maxNodes) !== 1) {
    for (const cand of sPos) {
      selected.push(cand);
      if (countLogigrammeSolutions(numCats, size, selected, 2, maxNodes) === 1) break;
    }
  }

  // Passe d'élagage minimal : supprimer tout indice redondant
  const pruneOrder = rng.shuffle(Array.from({ length: selected.length }, (_, i) => i));
  const kept = new Array<boolean>(selected.length).fill(true);

  for (const idx of pruneOrder) {
    kept[idx] = false;
    const trial = selected.filter((_, i) => kept[i]);
    if (countLogigrammeSolutions(numCats, size, trial, 2, maxNodes) !== 1) {
      kept[idx] = true;
    }
  }

  const finalConstraints = rng.shuffle(selected.filter((_, i) => kept[i]));
  const clues: LogigrammeClue[] = finalConstraints.map((constraint, idx) => ({
    id: idx + 1,
    text: formatClueText(constraint, scenario, categories),
    constraint,
  }));

  return {
    scenarioId: scenario.id,
    theme: scenario.theme,
    title: scenario.title,
    story: scenario.story,
    entityNoun: scenario.entityNoun,
    difficulty,
    size,
    categories,
    solutionPos,
    solutionRows,
    clues,
  };
}

export function createInitialLogigrammePlayState(): LogigrammePlayState {
  return {
    marks: {},
    crossedClues: [],
    history: [],
  };
}

/**
 * Détecte les conflits dans la grille : plus d'un « Vrai » sur une même ligne ou colonne d'une sous-grille.
 */
export function getLogigrammeConflicts(
  instance: LogigrammeInstance,
  marks: Record<string, CellMark>
): Set<string> {
  const conflicts = new Set<string>();
  const numCats = instance.categories.length;
  const blocks = numCats - 1;

  for (let rb = 0; rb < blocks; rb++) {
    for (let cb = 0; cb < blocks - rb; cb++) {
      // Par ligne de sous-grille
      for (let r = 0; r < instance.size; r++) {
        const trues: string[] = [];
        for (let c = 0; c < instance.size; c++) {
          const k = cellKey(rb, cb, r, c);
          if (marks[k] === 1) trues.push(k);
        }
        if (trues.length > 1) trues.forEach((k) => conflicts.add(k));
      }
      // Par colonne de sous-grille
      for (let c = 0; c < instance.size; c++) {
        const trues: string[] = [];
        for (let r = 0; r < instance.size; r++) {
          const k = cellKey(rb, cb, r, c);
          if (marks[k] === 1) trues.push(k);
        }
        if (trues.length > 1) trues.forEach((k) => conflicts.add(k));
      }
    }
  }
  return conflicts;
}

/**
 * Une partie est résolue dès qu'aucune marque « Vrai » ne contredit la solution
 * et que, pour chaque entité, toutes les catégories sont reliées entre elles
 * par des marques « Vrai » exactes (directement ou par transitivité entre sous-grilles).
 */
export function isLogigrammeSolved(
  instance: LogigrammeInstance,
  playState: LogigrammePlayState
): boolean {
  if (!playState || !playState.marks) return false;
  const numCats = instance.categories.length;
  const { rowCats, colCats } = getStaircaseAxes(numCats);
  const blocks = numCats - 1;

  const adj: number[][][] = Array.from({ length: instance.size }, () =>
    Array.from({ length: numCats }, () => [])
  );

  for (let rb = 0; rb < blocks; rb++) {
    const rCat = rowCats[rb];
    for (let cb = 0; cb < blocks - rb; cb++) {
      const cCat = colCats[cb];
      for (let r = 0; r < instance.size; r++) {
        for (let c = 0; c < instance.size; c++) {
          const mark = playState.marks[cellKey(rb, cb, r, c)] ?? 0;
          if (mark !== 1) continue;
          const posR = instance.solutionPos[rCat][r];
          const posC = instance.solutionPos[cCat][c];
          if (posR !== posC) return false;
          adj[posR][rCat].push(cCat);
          adj[posR][cCat].push(rCat);
        }
      }
    }
  }

  for (let p = 0; p < instance.size; p++) {
    const visited = new Uint8Array(numCats);
    const stack = [0];
    visited[0] = 1;
    let count = 1;
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const next of adj[p][cur]) {
        if (!visited[next]) {
          visited[next] = 1;
          count++;
          stack.push(next);
        }
      }
    }
    if (count < numCats) return false;
  }

  return true;
}
