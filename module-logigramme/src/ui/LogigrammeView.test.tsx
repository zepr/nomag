import { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ModulePlayer, createSeededRng } from '@nomag/lib';
import {
  createInitialLogigrammePlayState,
  generateLogigramme,
  getStaircaseAxes,
  type LogigrammePlayState,
} from '../engine/logigrammeEngine';
import { logigrammeModule } from '../index';
import { LogigrammeView } from './LogigrammeView';

function Harness() {
  const [instance] = useState(() => generateLogigramme(createSeededRng('ui-logi'), 1));
  const [playState, setPlayState] = useState<LogigrammePlayState>(() =>
    createInitialLogigrammePlayState()
  );
  return (
    <LogigrammeView
      instance={instance}
      playState={playState}
      onChangePlayState={setPlayState}
      showSolution={false}
      readOnly={false}
    />
  );
}

describe('LogigrammeView', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('supports keyboard V/O (true), F/N (false), Delete clear, ignores Space, and supports 3-value side palette', () => {
    render(<Harness />);
    const cells = screen.getAllByRole('gridcell');
    expect(cells.length).toBeGreaterThan(0);

    // Espace ne modifie plus la cellule
    fireEvent.keyDown(window, { key: ' ' });
    expect(cells[0]).toHaveTextContent('');

    // V / O -> ✓ (Vrai), F / N -> ✕ (Faux), Suppr -> Vide
    fireEvent.keyDown(window, { key: 'v' });
    expect(cells[0]).toHaveTextContent('✓');

    fireEvent.keyDown(window, { key: 'f' });
    expect(cells[0]).toHaveTextContent('✕');

    fireEvent.keyDown(window, { key: 'O' });
    expect(cells[0]).toHaveTextContent('✓');

    fireEvent.keyDown(window, { key: 'N' });
    expect(cells[0]).toHaveTextContent('✕');

    fireEvent.keyDown(window, { key: 'Delete' });
    expect(cells[0]).toHaveTextContent('');

    // Ctrl+Z annule le dernier coup
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(cells[0]).toHaveTextContent('✕');

    // À la souris via le petit tableau latéral à 3 valeurs
    fireEvent.click(cells[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Faux' }));
    expect(cells[1]).toHaveTextContent('✕');

    fireEvent.click(screen.getByRole('button', { name: 'Vrai' }));
    expect(cells[1]).toHaveTextContent('✓');

    fireEvent.click(screen.getByRole('button', { name: 'Vide' }));
    expect(cells[1]).toHaveTextContent('');
  });

  it('detects victory in standalone ModulePlayer once all categories are correctly linked', () => {
    const seed = 'logi-win-test';
    const expectedInstance = generateLogigramme(
      createSeededRng(seed).fork(logigrammeModule.id).fork('d1').fork('idx:0'),
      1
    );
    const { rowCats, colCats } = getStaircaseAxes(expectedInstance.categories.length);

    render(<ModulePlayer module={logigrammeModule} initialSeed={seed} initialDifficulty={1} standalone />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Compléter uniquement les sous-grilles (rb=0, cb=0) et (rb=1, cb=0) — transitivité complète sans remplir (rb=0, cb=1)
    for (const [rb, cb] of [
      [0, 0],
      [1, 0],
    ] as const) {
      const rCat = rowCats[rb];
      const cCat = colCats[cb];
      for (let r = 0; r < expectedInstance.size; r++) {
        for (let c = 0; c < expectedInstance.size; c++) {
          if (expectedInstance.solutionPos[rCat][r] === expectedInstance.solutionPos[cCat][c]) {
            const rowItem = expectedInstance.categories[rCat].items[r];
            const colItem = expectedInstance.categories[cCat].items[c];
            const cellBtn = screen.getByRole('gridcell', {
              name: new RegExp(`^${rowItem} × ${colItem},`),
            });
            fireEvent.click(cellBtn);
            fireEvent.keyDown(window, { key: 'v' });
          }
        }
      }
    }

    expect(screen.getByRole('status')).toHaveTextContent(/Bravo ! Grille résolue sans erreur/);
  });

  it('embeds the selected-cell palette in the bottom-right corner of the staircase in Diabolique mode', () => {
    const { container } = render(
      <ModulePlayer module={logigrammeModule} initialSeed="diab-layout" initialDifficulty={4} standalone />
    );
    const stage = container.querySelector('.logi-grid-stage')!;
    const palette = stage.querySelector('.logi-palette.is-embedded-corner');
    expect(palette).toBeInTheDocument();
  });
});
