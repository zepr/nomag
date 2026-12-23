import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  cellKey,
  countLogigrammeSolutions,
  createInitialLogigrammePlayState,
  generateLogigramme,
  getLogigrammeScenarioStats,
  getStaircaseAxes,
  isLogigrammeSolved,
  type CellMark,
} from './logigrammeEngine';

describe('Logigramme engine', () => {
  it('provides 200 distinct French scenarios', () => {
    const stats = getLogigrammeScenarioStats();
    expect(stats.count).toBe(200);
    expect(stats.license).toBe('Apache-2.0');
  });

  it('generates strictly deterministic, uniquely solvable puzzles with minimal clues across all 4 difficulties', () => {
    const a = generateLogigramme(createSeededRng('logi-det'), 2);
    const b = generateLogigramme(createSeededRng('logi-det'), 2);
    expect(a).toEqual(b);

    const difficulties: Difficulty[] = [1, 2, 3, 4];
    for (const diff of difficulties) {
      const count = diff === 4 ? 2 : 4;
      const maxNodes = diff === 4 ? 25000 : 6000;
      for (let i = 0; i < count; i++) {
        const inst = generateLogigramme(createSeededRng(`logi-${diff}-${i}`), diff);
        if (diff === 4) {
          expect(inst.categories.length).toBe(5);
          expect(inst.size).toBe(6);
        }
        expect(inst.clues.length).toBeGreaterThanOrEqual(4);

        const constraints = inst.clues.map((c) => c.constraint);
        // Solution mathématiquement unique
        expect(countLogigrammeSolutions(inst.categories.length, inst.size, constraints, 2, maxNodes)).toBe(1);

        // Vérifier que les indices sont minimaux (en retirer un seul brise l'unicité)
        for (let drop = 0; drop < constraints.length; drop++) {
          const reduced = constraints.filter((_, idx) => idx !== drop);
          expect(countLogigrammeSolutions(inst.categories.length, inst.size, reduced, 2, maxNodes)).toBeGreaterThan(1);
        }

        // Vérifier isLogigrammeSolved
        const empty = createInitialLogigrammePlayState();
        expect(isLogigrammeSolved(inst, empty)).toBe(false);

        const marks: Record<string, CellMark> = {};
        const { rowCats, colCats } = getStaircaseAxes(inst.categories.length);
        const blocks = inst.categories.length - 1;
        for (let rb = 0; rb < blocks; rb++) {
          for (let cb = 0; cb < blocks - rb; cb++) {
            for (let r = 0; r < inst.size; r++) {
              for (let c = 0; c < inst.size; c++) {
                if (inst.solutionPos[rowCats[rb]][r] === inst.solutionPos[colCats[cb]][c]) {
                  marks[cellKey(rb, cb, r, c)] = 1;
                }
              }
            }
          }
        }
        expect(isLogigrammeSolved(inst, { marks, crossedClues: [] })).toBe(true);
      }
    }
  });

  it('detects victory via transitive subgrids and rejects any wrong true mark', () => {
    const inst = generateLogigramme(createSeededRng('logi-trans'), 1);
    const { rowCats, colCats } = getStaircaseAxes(inst.categories.length);
    const marks: Record<string, CellMark> = {};

    // Remplir uniquement (rb=0, cb=0) et (rb=1, cb=0) -> relie toutes les catégories via cat 1
    for (const [rb, cb] of [
      [0, 0],
      [1, 0],
    ] as const) {
      for (let r = 0; r < inst.size; r++) {
        for (let c = 0; c < inst.size; c++) {
          if (inst.solutionPos[rowCats[rb]][r] === inst.solutionPos[colCats[cb]][c]) {
            marks[cellKey(rb, cb, r, c)] = 1;
          }
        }
      }
    }
    expect(isLogigrammeSolved(inst, { marks, crossedClues: [] })).toBe(true);

    // Ajouter une seule marque Vrai erronée dans (rb=0, cb=1) doit invalider la victoire
    const wrongMarks: Record<string, CellMark> = { ...marks };
    for (let c = 0; c < inst.size; c++) {
      if (inst.solutionPos[rowCats[0]][0] !== inst.solutionPos[colCats[1]][c]) {
        wrongMarks[cellKey(0, 1, 0, c)] = 1;
        break;
      }
    }
    expect(isLogigrammeSolved(inst, { marks: wrongMarks, crossedClues: [] })).toBe(false);
  });
});
