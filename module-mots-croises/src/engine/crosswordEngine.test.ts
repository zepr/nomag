import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  createInitialCrosswordPlayState,
  generateCrossword,
  isCrosswordSolved,
  normalizeFrenchLetter,
  toRoman,
} from './crosswordEngine';

function has2x2BlackBlock(rows: number, cols: number, solution: readonly string[]): boolean {
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (
        solution[r * cols + c] === '#' &&
        solution[r * cols + (c + 1)] === '#' &&
        solution[(r + 1) * cols + c] === '#' &&
        solution[(r + 1) * cols + (c + 1)] === '#'
      ) {
        return true;
      }
    }
  }
  return false;
}

describe('Crossword engine', () => {
  it('converts row numbers to traditional Roman numerals and normalizes French letters', () => {
    expect(toRoman(1)).toBe('I');
    expect(toRoman(4)).toBe('IV');
    expect(toRoman(9)).toBe('IX');
    expect(toRoman(11)).toBe('XI');
    expect(normalizeFrenchLetter('é')).toBe('E');
    expect(normalizeFrenchLetter('ç')).toBe('C');
    expect(normalizeFrenchLetter('à')).toBe('A');
    expect(normalizeFrenchLetter('5')).toBeNull();
  });

  it('generates strictly deterministic sparse grids without 2x2 black blocks or black corners', () => {
    const a = generateCrossword(createSeededRng('cw-det'), 2);
    const b = generateCrossword(createSeededRng('cw-det'), 2);
    expect(a).toEqual(b);

    const difficulties: Difficulty[] = [1, 2, 3, 4];
    for (const diff of difficulties) {
      const count = diff === 4 ? 2 : 6;
      for (let i = 0; i < count; i++) {
        const inst = generateCrossword(createSeededRng(`cw-${diff}-${i}`), diff);
        if (diff === 4) {
          expect(inst.rows).toBe(15);
          expect(inst.cols).toBe(15);
        }
        expect(inst.words.length).toBeGreaterThanOrEqual(diff === 4 ? 40 : 10);
        expect(inst.horizontalGroups.length).toBeGreaterThan(0);
        expect(inst.verticalGroups.length).toBeGreaterThan(0);

        // Pas de bloc noir 2x2
        expect(has2x2BlackBlock(inst.rows, inst.cols, inst.solution)).toBe(false);

        // Aucun coin noir
        expect(inst.solution[0]).not.toBe('#');
        expect(inst.solution[inst.cols - 1]).not.toBe('#');
        expect(inst.solution[(inst.rows - 1) * inst.cols]).not.toBe('#');
        expect(inst.solution[inst.rows * inst.cols - 1]).not.toBe('#');

        // Taux de cases noires maîtrisé (<= 30 %)
        const blackRatio = inst.solution.filter((ch) => ch === '#').length / inst.solution.length;
        expect(blackRatio).toBeLessThanOrEqual(0.3);

        // Vérifier que chaque mot correspond exactement aux lettres de la solution et sans doublons
        const seenAnswers = new Set<string>();
        for (const w of inst.words) {
          expect(w.clue.length).toBeGreaterThan(3);
          expect(seenAnswers.has(w.answer)).toBe(false);
          seenAnswers.add(w.answer);
          for (let k = 0; k < w.length; k++) {
            const r = w.direction === 'V' ? w.row + k : w.row;
            const c = w.direction === 'H' ? w.col + k : w.col;
            expect(inst.solution[r * inst.cols + c]).toBe(w.answer[k]);
          }
        }

        expect(isCrosswordSolved(inst, createInitialCrosswordPlayState(inst))).toBe(false);
        expect(isCrosswordSolved(inst, { letters: [...inst.solution] })).toBe(true);
      }
    }
  }, 30000);
});
