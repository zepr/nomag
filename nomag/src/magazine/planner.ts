import {
  createSeededRng,
  maskToDifficulties,
  type Difficulty,
  type DifficultyMask,
  type MagazinePagePlan,
} from '@nomag/lib';
import type { RegisteredModule } from '../registry/moduleRegistry';
import type { MagazineConfig } from './configCodec';

export interface PlannedMagazine {
  pages: MagazinePagePlan[];
  moduleSummaries: { name: string; count: number; difficultyMask: DifficultyMask }[];
  allocationBySeqId: Record<number, number>;
}

/**
 * Répartit exactement `nbPages` entre les modules actifs selon leurs ratios
 * via la méthode au plus fort reste (Hamilton), de manière 100 % déterministe.
 */
export function allocatePagesByRatio(
  selections: { seqId: number; ratio: number }[],
  nbPages: number
): Record<number, number> {
  const totalWeight = selections.reduce((sum, s) => sum + s.ratio, 0);
  if (totalWeight <= 0) return {};

  const quotas = selections.map((s) => {
    const exact = (s.ratio / totalWeight) * nbPages;
    const floor = Math.floor(exact);
    return { seqId: s.seqId, floor, remainder: exact - floor };
  });

  let assigned = quotas.reduce((sum, q) => sum + q.floor, 0);
  const sortedByRem = [...quotas].sort(
    (a, b) => b.remainder - a.remainder || a.seqId - b.seqId
  );

  let idx = 0;
  while (assigned < nbPages && sortedByRem.length > 0) {
    sortedByRem[idx % sortedByRem.length].floor++;
    assigned++;
    idx++;
  }

  const map: Record<number, number> = {};
  for (const q of quotas) {
    map[q.seqId] = q.floor;
  }
  return map;
}

/**
 * Construit le plan complet et déterministe des pages d'un magazine NoMag.
 */
export function planMagazine(
  config: MagazineConfig,
  registry: readonly RegisteredModule[]
): PlannedMagazine {
  const bySeq = new Map<number, RegisteredModule>();
  for (const item of registry) {
    bySeq.set(item.seqId, item);
  }

  const active = config.selections.filter((s) => s.ratio > 0 && bySeq.has(s.seqId));
  if (active.length === 0) {
    throw new Error('Sélectionnez au moins un module avec un ratio positif.');
  }

  const allocationBySeqId = allocatePagesByRatio(active, config.nbPages);
  const layoutRng = createSeededRng(config.seed).fork('magazine-layout');

  const rawSlots: {
    reg: RegisteredModule;
    difficulty: Difficulty;
  }[] = [];

  const moduleSummaries: { name: string; count: number; difficultyMask: DifficultyMask }[] = [];

  for (const sel of active) {
    const reg = bySeq.get(sel.seqId)!;
    const count = allocationBySeqId[sel.seqId] ?? 0;
    if (count <= 0) continue;

    moduleSummaries.push({
      name: reg.module.name,
      count,
      difficultyMask: sel.difficultyMask,
    });

    const allowedDiffs = maskToDifficulties(sel.difficultyMask);
    const diffRng = layoutRng.fork(`diffs:${reg.hexId}`);
    const shuffledDiffs = diffRng.shuffle(allowedDiffs);

    for (let i = 0; i < count; i++) {
      const difficulty = shuffledDiffs[i % shuffledDiffs.length];
      rawSlots.push({ reg, difficulty });
    }
  }

  // Mélange déterministe des pages pour une variété agréable au fil du magazine
  const shuffledSlots = layoutRng.shuffle(rawSlots);

  const pages: MagazinePagePlan[] = shuffledSlots.map((slot, index) => ({
    pageNumber: index + 1,
    module: slot.reg.module,
    difficulty: slot.difficulty,
    seedSalt: `p${index + 1}:${slot.reg.module.id}:d${slot.difficulty}`,
  }));

  return { pages, moduleSummaries, allocationBySeqId };
}
