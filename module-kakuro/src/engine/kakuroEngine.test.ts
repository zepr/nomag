import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  countKakuroSolutions,
  createInitialKakuroPlayState,
  generateKakuro,
  getKakuroConflicts,
  isKakuroSolved,
} from './kakuroEngine';

describe('Kakuro engine', () => {
  it('is strictly deterministic for identical seed and difficulty', () => {
    const a = generateKakuro(createSeededRng('kakuro-det-1'), 2);
    const b = generateKakuro(createSeededRng('kakuro-det-1'), 2);
    expect(a).toEqual(b);
  });

  it('generates valid, uniquely solvable grids across all 4 difficulty levels', () => {
    const difficulties: Difficulty[] = [1, 2, 3, 4];
    for (const diff of difficulties) {
      const count = diff === 4 ? 2 : 4;
      const maxNodes = diff === 4 ? 30000 : 6000;
      for (let i = 0; i < count; i++) {
        const inst = generateKakuro(createSeededRng(`kakuro-${diff}-${i}`), diff);
        if (diff === 4) {
          expect(inst.rows).toBe(13);
          expect(inst.cols).toBe(13);
        }
        const isWhite = inst.cells.map((c) => c.type === 'white');
        expect(isWhite.filter(Boolean).length).toBeGreaterThanOrEqual(diff === 4 ? 72 : 14);
        expect(countKakuroSolutions(inst.rows, inst.cols, isWhite, inst.runs, 2, maxNodes)).toBe(1);

        // Vérifier que chaque bloc respecte sa somme et l'unicité des chiffres
        for (const run of inst.runs) {
          const vals = run.cells.map((ci) => inst.solution[ci]);
          expect(new Set(vals).size).toBe(vals.length);
          expect(vals.reduce((s, x) => s + x, 0)).toBe(run.sum);
        }

        expect(isKakuroSolved(inst, createInitialKakuroPlayState(inst))).toBe(false);
        expect(isKakuroSolved(inst, { values: [...inst.solution], candidates: [] })).toBe(true);
        expect(getKakuroConflicts(inst, inst.solution).size).toBe(0);
      }
    }
  }, 30000);
});
