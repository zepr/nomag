import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  countSudokuSolutions,
  createInitialSudokuPlayState,
  generateSudoku,
  getSudokuConflicts,
  isSudokuSolved,
} from './sudokuEngine';

describe('Sudoku engine', () => {
  it('is strictly deterministic for identical seed and difficulty', () => {
    const a = generateSudoku(createSeededRng('sudoku-det-1'), 2);
    const b = generateSudoku(createSeededRng('sudoku-det-1'), 2);
    expect(a).toEqual(b);
  });

  it('generates valid, uniquely solvable grids across all 4 difficulty levels', () => {
    const difficulties: Difficulty[] = [1, 2, 3, 4];
    for (const diff of difficulties) {
      const count = diff === 4 ? 2 : 4;
      for (let i = 0; i < count; i++) {
        const inst = generateSudoku(createSeededRng(`batch-${diff}-${i}`), diff);
        expect(inst.clues).toHaveLength(81);
        expect(inst.solution).toHaveLength(81);
        expect(getSudokuConflicts(inst.solution).size).toBe(0);
        expect(countSudokuSolutions(inst.clues, 2)).toBe(1);
        if (diff === 4) {
          expect(inst.clueCount).toBeLessThanOrEqual(24);
        }
        for (let k = 0; k < 81; k++) {
          if (inst.clues[k] !== 0) {
            expect(inst.clues[k]).toBe(inst.solution[k]);
          }
        }
      }
    }
  });

  it('detects rule conflicts and completion accurately', () => {
    const inst = generateSudoku(createSeededRng('conflict-test'), 1);
    const state = createInitialSudokuPlayState(inst);
    expect(isSudokuSolved(inst, state)).toBe(false);

    // Solve completely
    const solvedState = { ...state, values: [...inst.solution] };
    expect(isSudokuSolved(inst, solvedState)).toBe(true);
    expect(getSudokuConflicts(solvedState.values).size).toBe(0);

    // Introduce duplicate in row 0
    const broken = [...inst.solution];
    broken[0] = broken[1];
    expect(getSudokuConflicts(broken).has(0)).toBe(true);
    expect(getSudokuConflicts(broken).has(1)).toBe(true);
  });
});
