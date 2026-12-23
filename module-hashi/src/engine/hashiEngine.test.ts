import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  computeIslandBridgeCounts,
  countHashiSolutions,
  createInitialHashiPlayState,
  generateHashi,
  isHashiConnected,
  isHashiSolved,
} from './hashiEngine';

describe('Hashi engine', () => {
  it('generates deterministically for identical seed and difficulty', () => {
    const a = generateHashi(createSeededRng('hashi-det'), 2);
    const b = generateHashi(createSeededRng('hashi-det'), 2);
    expect(a).toEqual(b);
  });

  it('produces valid, connected, uniquely solvable puzzles across all 4 difficulties', () => {
    const difficulties: Difficulty[] = [1, 2, 3, 4];
    for (const diff of difficulties) {
      const count = diff === 4 ? 2 : 4;
      for (let i = 0; i < count; i++) {
        const inst = generateHashi(createSeededRng(`hashi-${diff}-${i}`), diff);
        expect(inst.islands.length).toBeGreaterThanOrEqual(diff === 4 ? 32 : 6);
        if (diff === 4) {
          expect(inst.rows).toBe(15);
          expect(inst.cols).toBe(15);
        }

        const solBridges: Record<string, 0 | 1 | 2> = {};
        for (const e of inst.potentialEdges) {
          solBridges[e.id] = inst.solution[e.id] ?? 0;
        }
        const counts = computeIslandBridgeCounts(inst, solBridges);
        for (let k = 0; k < inst.islands.length; k++) {
          expect(counts[k]).toBe(inst.islands[k].target);
        }
        expect(isHashiConnected(inst.islands, inst.potentialEdges, solBridges)).toBe(true);
        expect(isHashiSolved(inst, { bridges: solBridges })).toBe(true);
        expect(isHashiSolved(inst, createInitialHashiPlayState(inst))).toBe(false);
        expect(
          countHashiSolutions(inst.islands, inst.potentialEdges, 2, diff === 4 ? 25000 : 4000)
        ).toBe(1);
      }
    }
  });
});
