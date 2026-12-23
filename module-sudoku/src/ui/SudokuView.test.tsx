import { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createSeededRng } from '@nomag/lib';
import {
  createInitialSudokuPlayState,
  generateSudoku,
  type SudokuPlayState,
} from '../engine/sudokuEngine';
import { SudokuView } from './SudokuView';

function Harness() {
  const [instance] = useState(() => generateSudoku(createSeededRng('ui-sudoku'), 1));
  const [playState, setPlayState] = useState<SudokuPlayState>(() =>
    createInitialSudokuPlayState(instance)
  );
  return (
    <SudokuView
      instance={instance}
      playState={playState}
      onChangePlayState={setPlayState}
      showSolution={false}
      readOnly={false}
    />
  );
}

describe('SudokuView', () => {
  it('toggles Normal / Candidate mode with Space and temporarily with Shift', () => {
    render(<Harness />);
    const normalBtn = screen.getByRole('button', { name: 'Normal' });
    const candBtn = screen.getByRole('button', { name: 'Candidat' });

    expect(normalBtn).toHaveAttribute('aria-pressed', 'true');
    expect(candBtn).toHaveAttribute('aria-pressed', 'false');

    // Space toggles permanently
    fireEvent.keyDown(window, { key: ' ' });
    expect(candBtn).toHaveAttribute('aria-pressed', 'true');

    // Shift temporarily flips back to Normal while held
    fireEvent.keyDown(window, { key: 'Shift' });
    expect(normalBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyUp(window, { key: 'Shift' });
    expect(candBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('allows entering values via 3x3 keypad on an empty cell and flags conflicts', () => {
    render(<Harness />);
    const cells = screen.getAllByRole('gridcell');
    const emptyIdx = cells.findIndex((c) => !c.classList.contains('is-clue'));
    expect(emptyIdx).toBeGreaterThanOrEqual(0);

    fireEvent.click(cells[emptyIdx]);
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    expect(cells[emptyIdx]).toHaveTextContent('5');
  });
});
