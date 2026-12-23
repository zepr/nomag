import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '@nomag/lib';
import {
  computeDirectionBindings,
  createInitialLabyrinthePlayState,
  generateLabyrinthe,
  isLabyrintheSolved,
  type LabyrinthePlayState,
} from '../engine/labyrintheEngine';
import { LabyrintheView } from './LabyrintheView';

describe('LabyrintheView', () => {
  it('renders directional arrows on next cells and supports both mouse clicking and keyboard arrow/backspace navigation', () => {
    const instance = generateLabyrinthe(createSeededRng('ui-laby-2026'), 1);

    function Harness() {
      const [state, setState] = React.useState<LabyrinthePlayState>(() =>
        createInitialLabyrinthePlayState(instance)
      );
      return (
        <div>
          <span data-testid="path-len">{state.path.length}</span>
          <span data-testid="solved">{isLabyrintheSolved(instance, state) ? 'yes' : 'no'}</span>
          <LabyrintheView
            instance={instance}
            playState={state}
            onChangePlayState={setState}
            showSolution={false}
            readOnly={false}
          />
        </div>
      );
    }

    render(<Harness />);

    expect(screen.getByTestId('path-len').textContent).toBe('1');

    // 1. Avancer en cliquant sur la première flèche directionnelle affichée sur la case suivante
    const initBindings = computeDirectionBindings(
      instance,
      createInitialLabyrinthePlayState(instance)
    );
    const firstForward = initBindings.find((b) => !b.isBacktrack);
    expect(firstForward).toBeDefined();

    const firstMarker = screen.getByTestId(`dir-marker-${firstForward!.direction}`);
    fireEvent.click(firstMarker);
    expect(screen.getByTestId('path-len').textContent).toBe('2');

    // 2. Effacer la dernière case avec Backspace au clavier
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(screen.getByTestId('path-len').textContent).toBe('1');

    // 3. Avancer au clavier avec la touche fléchée correspondante
    fireEvent.keyDown(window, { key: firstForward!.key });
    expect(screen.getByTestId('path-len').textContent).toBe('2');

    // 4. Effacer la dernière case via le bouton dédié
    fireEvent.click(screen.getByRole('button', { name: 'Effacer la dernière case' }));
    expect(screen.getByTestId('path-len').textContent).toBe('1');
  });
});
