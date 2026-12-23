import type { Difficulty, SeededRng } from '@nomag/lib';
import rawDictionary from '../../data/dictionary.json';

export interface DictionaryEntry {
  w: string;
  d: string;
  t: 1 | 2 | 3;
}

export type CrosswordDirection = 'H' | 'V';

export interface CrosswordWord {
  id: string;
  direction: CrosswordDirection;
  row: number;
  col: number;
  length: number;
  answer: string;
  clue: string;
  /** Étiquette traditionnelle : "I", "II", ... en horizontal ; "1", "2", ... en vertical */
  axisLabel: string;
  /** Index 0-based dans la ligne/colonne (s'il y a plusieurs mots séparés par une case noire) */
  orderInAxis: number;
}

export interface CrosswordClueGroup {
  axisIndex: number;
  label: string;
  words: CrosswordWord[];
}

export interface CrosswordInstance {
  rows: number;
  cols: number;
  /** '#' pour une case noire, 'A'..'Z' pour une case lettre */
  solution: string[];
  words: CrosswordWord[];
  horizontalGroups: CrosswordClueGroup[];
  verticalGroups: CrosswordClueGroup[];
  difficulty: Difficulty;
}

export interface CrosswordPlayState {
  /** '' pour vide, 'A'..'Z' pour lettre saisie par le joueur (jamais '#') */
  letters: string[];
  /** Empreinte du masque de cases noires pour invalider une sauvegarde obsolète */
  layoutKey?: string;
}

export function getCrosswordLayoutKey(instance: CrosswordInstance): string {
  return `${instance.rows}x${instance.cols}:${instance.solution
    .map((ch) => (ch === '#' ? '#' : '.'))
    .join('')}`;
}

const ROMAN_NUMERALS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
];

export function toRoman(n: number): string {
  return ROMAN_NUMERALS[n - 1] ?? String(n);
}

/**
 * Normalise un caractère français saisi en majuscule A-Z (ex: 'é' -> 'E', 'ç' -> 'C').
 */
export function normalizeFrenchLetter(input: string): string | null {
  if (!input) return null;
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const match = cleaned.match(/[A-Z]/);
  return match ? match[0] : null;
}

const ALL_ENTRIES: DictionaryEntry[] = (rawDictionary.entries as DictionaryEntry[]).filter(
  (e) => /^[A-Z]{2,11}$/.test(e.w)
);

const ENTRY_MAP = new Map<string, DictionaryEntry>();
for (const entry of ALL_ENTRIES) {
  ENTRY_MAP.set(entry.w, entry);
}

const PRESETS: Record<
  Difficulty,
  { size: number; maxTier: 1 | 2 | 3; blackRatio: number; maxSlotLen: number }
> = {
  1: { size: 7, maxTier: 1, blackRatio: 0.2, maxSlotLen: 7 },
  2: { size: 9, maxTier: 2, blackRatio: 0.2, maxSlotLen: 7 },
  3: { size: 11, maxTier: 3, blackRatio: 0.21, maxSlotLen: 7 },
  4: { size: 15, maxTier: 3, blackRatio: 0.21, maxSlotLen: 7 },
};

interface Slot {
  id: number;
  dir: CrosswordDirection;
  r: number;
  c: number;
  len: number;
  cells: number[];
}

/**
 * Génère un masque de cases noires clairsemé, connexe et esthétique :
 * - Aucun bloc noir 2×2
 * - Aucun coin noir ni regroupement noir en périphérie
 * - Cases noires isolées (strictlyIsolated = true) et symétrie centrale 180° privilégiée
 * - Aucune case blanche orpheline ; toutes les cases blanches forment un seul bloc connexe
 * - Tous les emplacements de mots respectent une longueur <= maxSlotLen
 */
function buildSparseMask(
  size: number,
  targetBlackRatio: number,
  maxSlotLen: number,
  rng: SeededRng,
  strictlyIsolated: boolean
): boolean[] | null {
  const black = new Array<boolean>(size * size).fill(false);
  const isB = (r: number, c: number) =>
    r < 0 || c < 0 || r >= size || c >= size ? true : black[r * size + c];

  function hasOrthBlack(r: number, c: number): boolean {
    return (
      (r > 0 && black[(r - 1) * size + c]) ||
      (r < size - 1 && black[(r + 1) * size + c]) ||
      (c > 0 && black[r * size + (c - 1)]) ||
      (c < size - 1 && black[r * size + (c + 1)])
    );
  }

  function wouldCreate2x2(r: number, c: number): boolean {
    for (let dr = -1; dr <= 0; dr++) {
      for (let dc = -1; dc <= 0; dc++) {
        const r0 = r + dr;
        const c0 = c + dc;
        if (r0 < 0 || c0 < 0 || r0 + 1 >= size || c0 + 1 >= size) continue;
        let cnt = 0;
        for (let rr = r0; rr <= r0 + 1; rr++) {
          for (let cc = c0; cc <= c0 + 1; cc++) {
            if ((rr === r && cc === c) || black[rr * size + cc]) cnt++;
          }
        }
        if (cnt === 4) return true;
      }
    }
    return false;
  }

  function violates(r: number, c: number): boolean {
    if (black[r * size + c]) return true;
    if (wouldCreate2x2(r, c)) return true;
    // Jamais de coin noir
    if ((r === 0 || r === size - 1) && (c === 0 || c === size - 1)) return true;
    // Sur le périmètre, jamais deux cases noires adjacentes
    const onBorder = r === 0 || r === size - 1 || c === 0 || c === size - 1;
    if (onBorder && hasOrthBlack(r, c)) return true;
    if (strictlyIsolated && hasOrthBlack(r, c)) return true;
    // Jamais 3 cases noires consécutives en ligne ou colonne
    const hRun =
      1 +
      (c > 0 && black[r * size + (c - 1)] ? 1 + (c > 1 && black[r * size + (c - 2)] ? 1 : 0) : 0) +
      (c < size - 1 && black[r * size + (c + 1)]
        ? 1 + (c < size - 2 && black[r * size + (c + 2)] ? 1 : 0)
        : 0);
    if (hRun >= 3) return true;
    const vRun =
      1 +
      (r > 0 && black[(r - 1) * size + c] ? 1 + (r > 1 && black[(r - 2) * size + c] ? 1 : 0) : 0) +
      (r < size - 1 && black[(r + 1) * size + c]
        ? 1 + (r < size - 2 && black[(r + 2) * size + c] ? 1 : 0)
        : 0);
    if (vRun >= 3) return true;
    return false;
  }

  function isWhiteConnected(): boolean {
    const first = black.findIndex((b) => !b);
    if (first === -1) return false;
    const totalWhite = black.filter((b) => !b).length;
    const vis = new Uint8Array(size * size);
    const stack = [first];
    vis[first] = 1;
    let seen = 1;
    while (stack.length > 0) {
      const u = stack.pop()!;
      const r = Math.floor(u / size);
      const c = u % size;
      const neighbors: [number, number][] = [
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
      ];
      for (const [nr, nc] of neighbors) {
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          const idx = nr * size + nc;
          if (!black[idx] && !vis[idx]) {
            vis[idx] = 1;
            seen++;
            stack.push(idx);
          }
        }
      }
    }
    return seen === totalWhite;
  }

  function hasOrphanWhiteCell(): boolean {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (black[r * size + c]) continue;
        const hasH = !isB(r, c - 1) || !isB(r, c + 1);
        const hasV = !isB(r - 1, c) || !isB(r + 1, c);
        if (!hasH && !hasV) return true;
      }
    }
    return false;
  }

  function tryPlaceBlack(r: number, c: number, symmetric: boolean): boolean {
    const r2 = size - 1 - r;
    const c2 = size - 1 - c;
    if (violates(r, c)) return false;
    black[r * size + c] = true;
    const same = r === r2 && c === c2;
    if (symmetric && !same) {
      if (violates(r2, c2)) {
        black[r * size + c] = false;
        return false;
      }
      black[r2 * size + c2] = true;
    }
    if (hasOrphanWhiteCell() || !isWhiteConnected()) {
      black[r * size + c] = false;
      if (symmetric && !same) black[r2 * size + c2] = false;
      return false;
    }
    return true;
  }

  // Étape 1 : découper tout segment > maxSlotLen en privilégiant des mots de 3+ lettres
  for (let pass = 0; pass < 35; pass++) {
    let brokeAny = false;

    for (let r = 0; r < size; r++) {
      let c = 0;
      while (c < size) {
        if (black[r * size + c]) {
          c++;
          continue;
        }
        const start = c;
        while (c < size && !black[r * size + c]) c++;
        if (c - start > maxSlotLen) {
          const tier1: number[] = [];
          const rest: number[] = [];
          for (let k = start + 1; k < c - 1; k++) {
            if (k - start >= 3 && c - 1 - k >= 3) tier1.push(k);
            else rest.push(k);
          }
          const ordered = [...rng.shuffle(tier1), ...rng.shuffle(rest)];
          for (const cut of ordered) {
            if (tryPlaceBlack(r, cut, true) || tryPlaceBlack(r, cut, false)) {
              brokeAny = true;
              break;
            }
          }
        }
      }
    }

    for (let c = 0; c < size; c++) {
      let r = 0;
      while (r < size) {
        if (black[r * size + c]) {
          r++;
          continue;
        }
        const start = r;
        while (r < size && !black[r * size + c]) r++;
        if (r - start > maxSlotLen) {
          const tier1: number[] = [];
          const rest: number[] = [];
          for (let k = start + 1; k < r - 1; k++) {
            if (k - start >= 3 && r - 1 - k >= 3) tier1.push(k);
            else rest.push(k);
          }
          const ordered = [...rng.shuffle(tier1), ...rng.shuffle(rest)];
          for (const cut of ordered) {
            if (tryPlaceBlack(cut, c, true) || tryPlaceBlack(cut, c, false)) {
              brokeAny = true;
              break;
            }
          }
        }
      }
    }

    if (!brokeAny) break;
  }

  // Étape 2 : compléter jusqu'au taux cible avec des cases noires isolées symétriques
  const targetBlacks = Math.floor(size * size * targetBlackRatio);
  let curBlacks = black.filter(Boolean).length;
  const coords = rng.shuffle(Array.from({ length: size * size }, (_, i) => i));

  for (const idx of coords) {
    if (curBlacks >= targetBlacks) break;
    const r = Math.floor(idx / size);
    const c = idx % size;
    if (tryPlaceBlack(r, c, true)) {
      curBlacks = black.filter(Boolean).length;
    }
  }

  // Vérification finale : aucun segment > maxSlotLen
  for (let r = 0; r < size; r++) {
    let run = 0;
    for (let c = 0; c < size; c++) {
      run = black[r * size + c] ? 0 : run + 1;
      if (run > maxSlotLen) return null;
    }
  }
  for (let c = 0; c < size; c++) {
    let run = 0;
    for (let r = 0; r < size; r++) {
      run = black[r * size + c] ? 0 : run + 1;
      if (run > maxSlotLen) return null;
    }
  }

  return black;
}

function extractSlotsFromMask(size: number, black: readonly boolean[]): Slot[] {
  const slots: Slot[] = [];
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (black[r * size + c]) {
        c++;
        continue;
      }
      const start = c;
      const cells: number[] = [];
      while (c < size && !black[r * size + c]) {
        cells.push(r * size + c);
        c++;
      }
      if (cells.length >= 2) {
        slots.push({ id: slots.length, dir: 'H', r, c: start, len: cells.length, cells });
      }
    }
  }
  for (let c = 0; c < size; c++) {
    let r = 0;
    while (r < size) {
      if (black[r * size + c]) {
        r++;
        continue;
      }
      const start = r;
      const cells: number[] = [];
      while (r < size && !black[r * size + c]) {
        cells.push(r * size + c);
        r++;
      }
      if (cells.length >= 2) {
        slots.push({ id: slots.length, dir: 'V', r: start, c, len: cells.length, cells });
      }
    }
  }
  return slots;
}

/**
 * Remplit un masque de mots-croisés par solveur CSP (index bitset + MRV + Forward Checking)
 * de manière 100 % déterministe, sans aucun mot dupliqué.
 */
function solveCrosswordMask(
  size: number,
  black: readonly boolean[],
  pool: readonly string[],
  rng: SeededRng,
  maxNodes = 3500,
  preferHardVocabulary = false
): string[] | null {
  const slots = extractSlotsFromMask(size, black);
  if (slots.length < 4) return null;

  const byLen = new Map<number, string[]>();
  for (const w of pool) {
    const arr = byLen.get(w.length) ?? [];
    arr.push(w);
    byLen.set(w.length, arr);
  }

  const wordsByLen = new Map<number, string[]>();
  const bitsets = new Map<number, Uint32Array[][]>();

  for (const [len, rawWords] of byLen.entries()) {
    let words: string[];
    if (preferHardVocabulary) {
      // En niveau Diabolique, prioriser les mots soutenus (tier 3 puis tier 2 puis tier 1)
      const t3: string[] = [];
      const t2: string[] = [];
      const t1: string[] = [];
      for (const w of rawWords) {
        const tier = ENTRY_MAP.get(w)?.t ?? 1;
        if (tier === 3) t3.push(w);
        else if (tier === 2) t2.push(w);
        else t1.push(w);
      }
      words = [...rng.shuffle(t3), ...rng.shuffle(t2), ...rng.shuffle(t1)];
    } else {
      words = rng.shuffle(rawWords);
    }
    wordsByLen.set(len, words);
    const num32 = Math.ceil(words.length / 32);
    const posArr: Uint32Array[][] = [];
    for (let p = 0; p < len; p++) {
      const letterArr: Uint32Array[] = Array.from({ length: 26 }, () => new Uint32Array(num32));
      for (let wi = 0; wi < words.length; wi++) {
        const ch = words[wi].charCodeAt(p) - 65;
        letterArr[ch][wi >>> 5] |= 1 << (wi & 31);
      }
      posArr.push(letterArr);
    }
    bitsets.set(len, posArr);
  }

  // Vérifier que chaque longueur de slot existe dans le dictionnaire
  for (const s of slots) {
    if (!wordsByLen.has(s.len)) return null;
  }

  const cellSlots: { slotId: number; pos: number }[][] = Array.from(
    { length: size * size },
    () => []
  );
  for (const s of slots) {
    for (let p = 0; p < s.len; p++) {
      cellSlots[s.cells[p]].push({ slotId: s.id, pos: p });
    }
  }

  const grid = new Array<string>(size * size).fill('');
  for (let i = 0; i < size * size; i++) {
    if (black[i]) grid[i] = '#';
  }

  const assigned = new Array<string | null>(slots.length).fill(null);
  const used = new Set<string>();
  let nodes = 0;

  function computeMask(slot: Slot): Uint32Array | null | 'EMPTY' {
    const words = wordsByLen.get(slot.len);
    if (!words || words.length === 0) return 'EMPTY';
    const posBitsets = bitsets.get(slot.len)!;
    const num32 = Math.ceil(words.length / 32);
    let mask: Uint32Array | null = null;

    for (let p = 0; p < slot.len; p++) {
      const ch = grid[slot.cells[p]];
      if (ch !== '') {
        const b = posBitsets[p][ch.charCodeAt(0) - 65];
        if (!mask) {
          mask = new Uint32Array(b);
        } else {
          let any = 0;
          for (let k = 0; k < num32; k++) {
            mask[k] &= b[k];
            any |= mask[k];
          }
          if (any === 0) return 'EMPTY';
        }
      }
    }
    return mask;
  }

  function countCandidates(slot: Slot): number {
    const words = wordsByLen.get(slot.len);
    if (!words) return 0;
    const mask = computeMask(slot);
    if (mask === 'EMPTY') return 0;
    if (mask === null) return Math.max(0, words.length - used.size);
    let cnt = 0;
    for (let k = 0; k < mask.length; k++) {
      let m = mask[k];
      while (m !== 0) {
        m &= m - 1;
        cnt++;
      }
    }
    return cnt;
  }

  function getCandidates(slot: Slot): string[] {
    const words = wordsByLen.get(slot.len);
    if (!words) return [];
    const mask = computeMask(slot);
    if (mask === 'EMPTY') return [];
    const out: string[] = [];
    if (mask === null) {
      for (let i = 0; i < words.length; i++) {
        if (!used.has(words[i])) out.push(words[i]);
      }
      return out;
    }
    for (let k = 0; k < mask.length; k++) {
      let m = mask[k];
      while (m !== 0) {
        const lsb = m & -m;
        const wi = (k << 5) + (31 - Math.clz32(lsb));
        const w = words[wi];
        if (!used.has(w)) out.push(w);
        m ^= lsb;
      }
    }
    return out;
  }

  function dfs(remaining: number): boolean {
    if (remaining === 0) return true;
    nodes++;
    if (nodes > maxNodes) return false;

    // Heuristique MRV : choisir l'emplacement libre ayant le moins de candidats
    let bestSlot: Slot | null = null;
    let bestCount = Infinity;
    for (const s of slots) {
      if (assigned[s.id] !== null) continue;
      const cnt = countCandidates(s);
      if (cnt === 0) return false;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestSlot = s;
        if (cnt === 1) break;
      }
    }
    if (!bestSlot) return true;

    const cands = getCandidates(bestSlot);
    if (cands.length === 0) return false;

    const saved: { cell: number; prev: string }[] = [];
    const maxTry = Math.min(cands.length, 64);

    for (let ci = 0; ci < maxTry; ci++) {
      const w = cands[ci];
      saved.length = 0;
      for (let p = 0; p < bestSlot.len; p++) {
        const cell = bestSlot.cells[p];
        if (grid[cell] === '') {
          saved.push({ cell, prev: '' });
          grid[cell] = w[p];
        }
      }
      assigned[bestSlot.id] = w;
      used.add(w);

      // Forward checking sur les mots perpendiculaires nouvellement contraints
      let ok = true;
      for (const sCell of saved) {
        for (const ref of cellSlots[sCell.cell]) {
          if (assigned[ref.slotId] === null && countCandidates(slots[ref.slotId]) === 0) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
      }

      if (ok && dfs(remaining - 1)) {
        return true;
      }

      used.delete(w);
      assigned[bestSlot.id] = null;
      for (const sCell of saved) {
        grid[sCell.cell] = sCell.prev;
      }
      if (nodes > maxNodes) return false;
    }

    return false;
  }

  return dfs(slots.length) ? grid : null;
}

/**
 * Extrait tous les mots horizontaux et verticaux (>= 2 lettres) de la grille
 * et construit les groupes de définitions selon la numérotation traditionnelle française
 * (I, II, III... en horizontal et 1, 2, 3... en vertical).
 */
export function extractCrosswordWords(
  rows: number,
  cols: number,
  solution: readonly string[]
): {
  words: CrosswordWord[];
  horizontalGroups: CrosswordClueGroup[];
  verticalGroups: CrosswordClueGroup[];
} {
  const words: CrosswordWord[] = [];
  const horizontalGroups: CrosswordClueGroup[] = [];
  const verticalGroups: CrosswordClueGroup[] = [];

  // Horizontalement : lignes I, II, III...
  for (let r = 0; r < rows; r++) {
    const label = toRoman(r + 1);
    const rowWords: CrosswordWord[] = [];
    let c = 0;
    while (c < cols) {
      if (solution[r * cols + c] === '#') {
        c++;
        continue;
      }
      const startC = c;
      let answer = '';
      while (c < cols && solution[r * cols + c] !== '#') {
        answer += solution[r * cols + c];
        c++;
      }
      if (answer.length >= 2) {
        const entry = ENTRY_MAP.get(answer);
        const wordObj: CrosswordWord = {
          id: `H-${r}-${startC}`,
          direction: 'H',
          row: r,
          col: startC,
          length: answer.length,
          answer,
          clue: entry?.d ?? `Mot français de ${answer.length} lettres`,
          axisLabel: label,
          orderInAxis: rowWords.length,
        };
        rowWords.push(wordObj);
        words.push(wordObj);
      }
    }
    if (rowWords.length > 0) {
      horizontalGroups.push({ axisIndex: r, label, words: rowWords });
    }
  }

  // Verticalement : colonnes 1, 2, 3...
  for (let c = 0; c < cols; c++) {
    const label = String(c + 1);
    const colWords: CrosswordWord[] = [];
    let r = 0;
    while (r < rows) {
      if (solution[r * cols + c] === '#') {
        r++;
        continue;
      }
      const startR = r;
      let answer = '';
      while (r < rows && solution[r * cols + c] !== '#') {
        answer += solution[r * cols + c];
        r++;
      }
      if (answer.length >= 2) {
        const entry = ENTRY_MAP.get(answer);
        const wordObj: CrosswordWord = {
          id: `V-${startR}-${c}`,
          direction: 'V',
          row: startR,
          col: c,
          length: answer.length,
          answer,
          clue: entry?.d ?? `Mot français de ${answer.length} lettres`,
          axisLabel: label,
          orderInAxis: colWords.length,
        };
        colWords.push(wordObj);
        words.push(wordObj);
      }
    }
    if (colWords.length > 0) {
      verticalGroups.push({ axisIndex: c, label, words: colWords });
    }
  }

  return { words, horizontalGroups, verticalGroups };
}

/**
 * Génère une grille de mots-croisés français 100 % déterministe sans blocs noirs massifs,
 * avec numérotation traditionnelle (I, II, III... / 1, 2, 3...).
 */
export function generateCrossword(rng: SeededRng, difficulty: Difficulty): CrosswordInstance {
  const { size, maxTier, blackRatio, maxSlotLen } = PRESETS[difficulty];
  const tierPool = ALL_ENTRIES.filter((e) => e.t <= maxTier && e.w.length <= size).map((e) => e.w);
  const fullPool = ALL_ENTRIES.filter((e) => e.w.length <= size).map((e) => e.w);

  const isDiabolique = difficulty === 4;
  const phases: {
    attempts: number;
    ratio: number;
    maxSlot: number;
    isolated: boolean;
    pool: string[];
    maxNodes: number;
  }[] = isDiabolique
    ? [
        { attempts: 18, ratio: blackRatio, maxSlot: maxSlotLen, isolated: true, pool: fullPool, maxNodes: 6000 },
        { attempts: 18, ratio: blackRatio + 0.03, maxSlot: 6, isolated: true, pool: fullPool, maxNodes: 8000 },
        { attempts: 24, ratio: blackRatio + 0.04, maxSlot: 6, isolated: false, pool: fullPool, maxNodes: 10000 },
      ]
    : [
        { attempts: 24, ratio: blackRatio, maxSlot: maxSlotLen, isolated: true, pool: tierPool, maxNodes: 3500 },
        { attempts: 20, ratio: blackRatio + 0.05, maxSlot: 6, isolated: true, pool: tierPool, maxNodes: 4000 },
        { attempts: 20, ratio: blackRatio + 0.05, maxSlot: 6, isolated: false, pool: fullPool, maxNodes: 5000 },
      ];

  let solution: string[] | null = null;
  let tryCounter = 0;

  for (const phase of phases) {
    for (let i = 0; i < phase.attempts; i++) {
      const attemptRng = rng.fork(`csp:${tryCounter++}`);
      const mask = buildSparseMask(size, phase.ratio, phase.maxSlot, attemptRng, phase.isolated);
      if (!mask) continue;
      const solved = solveCrosswordMask(
        size,
        mask,
        phase.pool,
        attemptRng,
        phase.maxNodes,
        isDiabolique
      );
      if (solved) {
        solution = solved;
        break;
      }
    }
    if (solution) break;
  }

  if (!solution) {
    throw new Error('Impossible de générer une grille de mots-croisés pour cette graine');
  }

  const { words, horizontalGroups, verticalGroups } = extractCrosswordWords(size, size, solution);

  return {
    rows: size,
    cols: size,
    solution,
    words,
    horizontalGroups,
    verticalGroups,
    difficulty,
  };
}

export function createInitialCrosswordPlayState(instance: CrosswordInstance): CrosswordPlayState {
  return {
    letters: new Array<string>(instance.solution.length).fill(''),
    layoutKey: getCrosswordLayoutKey(instance),
  };
}

export function sanitizeCrosswordLetters(
  instance: CrosswordInstance,
  playState: CrosswordPlayState
): string[] {
  const expectedKey = getCrosswordLayoutKey(instance);
  if (
    !playState ||
    !Array.isArray(playState.letters) ||
    playState.letters.length !== instance.solution.length ||
    (playState.layoutKey && playState.layoutKey !== expectedKey)
  ) {
    return new Array<string>(instance.solution.length).fill('');
  }
  // Si ancienne sauvegarde sans layoutKey contenant des '#' aux mauvaises cases, réinitialiser proprement
  if (!playState.layoutKey) {
    for (let i = 0; i < instance.solution.length; i++) {
      if (playState.letters[i] === '#' && instance.solution[i] !== '#') {
        return new Array<string>(instance.solution.length).fill('');
      }
    }
  }
  return playState.letters.map((ch, idx) => {
    if (instance.solution[idx] === '#') return '';
    return /^[A-Z]$/.test(ch) ? ch : '';
  });
}

export function isCrosswordSolved(
  instance: CrosswordInstance,
  playState: CrosswordPlayState
): boolean {
  const letters = sanitizeCrosswordLetters(instance, playState);
  for (let i = 0; i < instance.solution.length; i++) {
    if (instance.solution[i] === '#') continue;
    if (letters[i] !== instance.solution[i]) return false;
  }
  return true;
}

export function getCrosswordDictionaryStats(): { total: number; license: string; sources: string[] } {
  return {
    total: ALL_ENTRIES.length,
    license: rawDictionary.license,
    sources: rawDictionary.sources,
  };
}
