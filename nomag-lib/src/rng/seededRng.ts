import type { SeededRng } from '../types/module';

/**
 * Hachage déterministe 128 bits d'une chaîne Unicode arbitraire (cyrb128).
 */
export function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/**
 * PRNG sfc32 (Small Fast Counter) 100 % déterministe.
 */
function sfc32(a: number, b: number, c: number, d: number): () => number {
  let sA = a >>> 0;
  let sB = b >>> 0;
  let sC = c >>> 0;
  let sD = d >>> 0;
  return () => {
    const t = (sA + sB + sD) | 0;
    sD = (sD + 1) | 0;
    sA = sB ^ (sB >>> 9);
    sB = (sC + (sC << 3)) | 0;
    sC = (sC << 21) | (sC >>> 11);
    sC = (sC + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

/**
 * Crée un générateur pseudo-aléatoire déterministe à partir d'une chaîne seed.
 */
export function createSeededRng(seed: string): SeededRng {
  const normalizedSeed = String(seed);
  const [a, b, c, d] = cyrb128(normalizedSeed);
  const rawNext = sfc32(a, b, c, d);
  // Warm-up 12 rounds pour une diffusion optimale sur des graines très proches
  for (let i = 0; i < 12; i++) {
    rawNext();
  }

  const rng: SeededRng = {
    next: () => rawNext(),

    int: (min: number, max: number) => {
      if (max < min) {
        throw new Error(`Invalid int range: [${min}, ${max}]`);
      }
      const span = max - min + 1;
      return min + Math.floor(rawNext() * span);
    },

    bool: (probability = 0.5) => rawNext() < probability,

    pick: <T>(items: readonly T[]): T => {
      if (items.length === 0) {
        throw new Error('Cannot pick from an empty array');
      }
      return items[Math.floor(rawNext() * items.length)];
    },

    shuffle: <T>(items: readonly T[]): T[] => {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rawNext() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },

    weightedPick: <T>(entries: readonly { item: T; weight: number }[]): T => {
      if (entries.length === 0) {
        throw new Error('Cannot weightedPick from an empty array');
      }
      let total = 0;
      for (const e of entries) {
        if (e.weight > 0) total += e.weight;
      }
      if (total <= 0) {
        return entries[0].item;
      }
      let threshold = rawNext() * total;
      for (const e of entries) {
        if (e.weight <= 0) continue;
        threshold -= e.weight;
        if (threshold < 0) return e.item;
      }
      return entries[entries.length - 1].item;
    },

    fork: (salt: string | number) => createSeededRng(`${normalizedSeed}::${String(salt)}`),
  };

  return rng;
}

const SEED_WORDS = [
  'soleil',
  'plume',
  'encre',
  'papier',
  'nuage',
  'etoile',
  'foret',
  'rivage',
  'phare',
  'vague',
  'colline',
  'jardin',
  'boussole',
  'atelier',
  'carnet',
  'horizon',
  'galet',
  'brise',
  'aurore',
  'zephyr',
];

/**
 * Génère une chaîne seed lisible et compacte (sans tiret afin de rester ultra-propre dans le QR code).
 */
export function generateRandomSeed(): string {
  const word = SEED_WORDS[Math.floor(Math.random() * SEED_WORDS.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${word}${num}`;
}

/**
 * Retourne la seed du « Challenge du jour » basée sur la date locale au format DDMMYYYY.
 */
export function getDailyChallengeSeed(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${dd}${mm}${yyyy}`;
}
