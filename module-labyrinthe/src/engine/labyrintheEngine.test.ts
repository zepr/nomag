import { describe, expect, it } from 'vitest';
import { createSeededRng, type Difficulty } from '@nomag/lib';
import {
  LABYRINTHE_TEMPLATES,
  advanceLabyrinthePath,
  computeDirectionBindings,
  createInitialLabyrinthePlayState,
  generateLabyrinthe,
  getTemplateById,
  getTemplatesByDifficulty,
  isLabyrintheSolved,
  popLabyrintheStep,
} from './labyrintheEngine';

describe('labyrintheEngine', () => {
  it('provides 48 pre-cut non-square templates (12 per difficulty) with valid geometry', () => {
    expect(LABYRINTHE_TEMPLATES.length).toBe(48);
    for (const diff of [1, 2, 3, 4] as Difficulty[]) {
      const pool = getTemplatesByDifficulty(diff);
      expect(pool.length).toBe(12);
      const families = new Set(pool.map((t) => t.family));
      expect(families.size).toBeGreaterThanOrEqual(6);
      for (const tpl of pool) {
        expect(tpl.cells.length).toBeGreaterThanOrEqual(diff === 4 ? 240 : 35);
        expect(tpl.edges.length).toBeGreaterThanOrEqual(tpl.cells.length - 1);
        expect(tpl.entryCell).not.toBe(tpl.exitCell);
      }
    }
  });

  it('deterministically carves perfect spanning-tree mazes across all 4 difficulties', () => {
    for (const diff of [1, 2, 3, 4] as Difficulty[]) {
      const a = generateLabyrinthe(createSeededRng(`laby-seed-${diff}`), diff);
      const b = generateLabyrinthe(createSeededRng(`laby-seed-${diff}`), diff);
      expect(a).toEqual(b);

      const tpl = getTemplateById(a.templateId);
      // Un arbre couvrant possède exactement (N - 1) passages ouverts
      expect(a.openEdgeIndices.length).toBe(tpl.cells.length - 1);
      expect(a.solutionPath[0]).toBe(tpl.entryCell);
      expect(a.solutionPath[a.solutionPath.length - 1]).toBe(tpl.exitCell);
      expect(a.solutionPath.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('supports step-by-step path building, erasing last cell, unique arrow bindings, and victory detection', () => {
    const inst = generateLabyrinthe(createSeededRng('play-test-42'), 1);
    let state = createInitialLabyrinthePlayState(inst);
    expect(isLabyrintheSolved(inst, state)).toBe(false);

    // Direction bindings must assign unique arrow keys to reachable neighbors
    const initialBindings = computeDirectionBindings(inst, state);
    expect(initialBindings.length).toBeGreaterThanOrEqual(1);
    const keys = new Set(initialBindings.map((b) => b.key));
    expect(keys.size).toBe(initialBindings.length);

    // Follow solution step-by-step
    for (let i = 1; i < inst.solutionPath.length; i++) {
      state = advanceLabyrinthePath(inst, state, inst.solutionPath[i]);
      expect(state.path[state.path.length - 1]).toBe(inst.solutionPath[i]);
    }
    expect(isLabyrintheSolved(inst, state)).toBe(true);

    // Popping last step un-solves the maze cleanly
    state = popLabyrintheStep(inst, state);
    expect(isLabyrintheSolved(inst, state)).toBe(false);
    expect(state.path.length).toBe(inst.solutionPath.length - 1);
  });
});
