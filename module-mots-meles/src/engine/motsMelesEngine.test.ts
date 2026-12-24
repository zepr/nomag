import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  computeNextKeyboardDirection,
  createInitialMotsMelesPlayState,
  findWordAlongRay,
  generateMotsMeles,
  getMotsMelesWordBankStats,
  isMotsMelesSolved,
  snapPointerDirection,
} from './motsMelesEngine';

describe('Mots mêlés engine', () => {
  it('provides a rich CC-BY-SA-4.0 French word bank', () => {
    const stats = getMotsMelesWordBankStats();
    expect(stats.count).toBeGreaterThanOrEqual(600);
    expect(stats.license).toBe('CC-BY-SA-4.0');
  });

  it('deterministically generates valid grids across all 4 difficulty levels', () => {
    const a = generateMotsMeles(createSeededRng('mm-det-1'), 2);
    const b = generateMotsMeles(createSeededRng('mm-det-1'), 2);
    expect(a).toEqual(b);

    const expectedSizes: Record<Difficulty, number> = { 1: 10, 2: 12, 3: 15, 4: 18 };
    for (const diff of [1, 2, 3, 4] as Difficulty[]) {
      const inst = generateMotsMeles(createSeededRng(`mm-diff-${diff}`), diff);
      expect(inst.rows).toBe(expectedSizes[diff]);
      expect(inst.cols).toBe(expectedSizes[diff]);
      expect(inst.grid).toHaveLength(inst.rows * inst.cols);
      expect(inst.words.length).toBeGreaterThanOrEqual(diff === 4 ? 20 : 8);

      // Vérifier que chaque mot correspond exactement aux lettres de la grille
      for (const w of inst.words) {
        let extracted = '';
        for (let k = 0; k < w.length; k++) {
          extracted += inst.grid[(w.row + w.dr * k) * inst.cols + (w.col + w.dc * k)];
        }
        expect(extracted).toBe(w.word);
        expect(findWordAlongRay(inst, [], w.row, w.col, w.dr, w.dc)?.id).toBe(w.id);
      }

      expect(isMotsMelesSolved(inst, createInitialMotsMelesPlayState())).toBe(false);
      expect(isMotsMelesSolved(inst, { foundIds: inst.words.map((w) => w.id) })).toBe(true);
    }
  });

  it('computes 8-way keyboard direction combinations (simultaneous & sequential) and pointer snapping', () => {
    // Accord simultané Bas + Droite -> diagonale descendante droite (1, 1)
    const chord = computeNextKeyboardDirection(
      { dr: 0, dc: 1 },
      false,
      'ArrowRight',
      new Set(['ArrowDown', 'ArrowRight'])
    );
    expect(chord.dir).toEqual({ dr: 1, dc: 1 });

    // Enchaînement séquentiel : Bas -> (1, 0), puis Droite -> diagonale (1, 1)
    const step1 = computeNextKeyboardDirection(
      { dr: 0, dc: 1 },
      false,
      'ArrowDown',
      new Set(['ArrowDown'])
    );
    expect(step1.dir).toEqual({ dr: 1, dc: 0 });
    const step2 = computeNextKeyboardDirection(
      step1.dir,
      step1.userPicked,
      'ArrowRight',
      new Set(['ArrowRight'])
    );
    expect(step2.dir).toEqual({ dr: 1, dc: 1 });

    // Snap souris vers diagonale descendante droite
    expect(snapPointerDirection(2, 2, 5, 5)).toEqual({ dr: 1, dc: 1 });
    expect(snapPointerDirection(2, 2, 2, 6)).toEqual({ dr: 0, dc: 1 });
    expect(snapPointerDirection(5, 5, 2, 2)).toEqual({ dr: -1, dc: -1 });
  });
});
