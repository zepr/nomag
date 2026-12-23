import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  countSlitherlinkSolutions,
  createInitialSlitherlinkPlayState,
  evaluateSlitherlink,
  generateSlitherlink,
  isSlitherlinkSolved,
} from './slitherlinkEngine';

describe('Slitherlink engine', () => {
  it('is strictly deterministic for identical seed and difficulty', () => {
    const a = generateSlitherlink(createSeededRng('slither-det-1'), 2);
    const b = generateSlitherlink(createSeededRng('slither-det-1'), 2);
    expect(a).toEqual(b);
  });

  it('generates valid, single-loop, uniquely solvable grids across all 4 difficulty levels', () => {
    const difficulties: Difficulty[] = [1, 2, 3, 4];
    for (const diff of difficulties) {
      const count = diff === 4 ? 2 : 3;
      const maxNodes = diff === 4 ? 22000 : 10000;
      for (let i = 0; i < count; i++) {
        const inst = generateSlitherlink(createSeededRng(`slither-${diff}-${i}`), diff);
        if (diff === 1) expect(inst.rows).toBe(5);
        if (diff === 2) expect(inst.rows).toBe(7);
        if (diff === 3) expect(inst.rows).toBe(10);
        if (diff === 4) expect(inst.rows).toBe(12);

        // Solution valide formant exactement 1 boucle fermée unique
        const evalSol = evaluateSlitherlink(inst, inst.solutionEdges);
        expect(evalSol.isSolved).toBe(true);
        expect(evalSol.loopCount).toBe(1);
        expect(evalSol.badVertices.size).toBe(0);
        expect(evalSol.hasOpenEnds).toBe(false);

        // Unicité mathématique prouvée
        expect(countSlitherlinkSolutions(inst.rows, inst.cols, inst.clues, 2, maxNodes)).toBe(1);

        // État vide non résolu, état solution résolu
        expect(isSlitherlinkSolved(inst, createInitialSlitherlinkPlayState(inst))).toBe(false);
        expect(isSlitherlinkSolved(inst, { edges: [...inst.solutionEdges] })).toBe(true);
      }
    }
  }, 45000);
});
