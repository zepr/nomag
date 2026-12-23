import React from 'react';
import '@testing-library/jest-dom/vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createSeededRng } from '@nomag/lib';
import {
  createInitialSlitherlinkPlayState,
  generateSlitherlink,
  type SlitherlinkPlayState,
} from '../engine/slitherlinkEngine';
import { SlitherlinkView } from './SlitherlinkView';

describe('SlitherlinkView', () => {
  it('supports arrow navigation, hold Space + arrow fence toggle (add & remove), and mouse edge click', () => {
    const instance = generateSlitherlink(createSeededRng('ui-slither-1'), 1);

    function Harness() {
      const [state, setState] = React.useState<SlitherlinkPlayState>(() =>
        createInitialSlitherlinkPlayState(instance)
      );
      return (
        <SlitherlinkView
          instance={instance}
          playState={state}
          onChangePlayState={setState}
          showSolution={false}
          readOnly={false}
        />
      );
    }

    render(<Harness />);

    // 1. Déplacer la sélection vers la cellule (0, 1) avec Flèche Droite
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByTestId('sl-cell-0-1')).toHaveClass('is-selected');

    // 2. Maintenir Espace et appuyer sur Flèche Gauche -> active la barrière gauche de (0, 1) = v(0, 1)
    const leftEdge = screen.getByTestId('sl-edge-v-0-1');
    expect(leftEdge).toHaveAttribute('data-edge-state', '0');

    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(leftEdge).toHaveAttribute('data-edge-state', '1');

    // 3. En gardant Espace maintenu, appuyer à nouveau sur Flèche Gauche -> retire la barrière !
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(leftEdge).toHaveAttribute('data-edge-state', '0');

    // Relâcher Espace -> Flèche Bas déplace la sélection vers (1, 1)
    fireEvent.keyUp(window, { key: ' ', code: 'Space' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByTestId('sl-cell-1-1')).toHaveClass('is-selected');

    // 4. À la souris : clic direct sur une barrière horizontale pour l'ajouter puis l'enlever
    const topEdge = screen.getByTestId('sl-edge-h-0-0');
    expect(topEdge).toHaveAttribute('data-edge-state', '0');
    fireEvent.click(topEdge);
    expect(topEdge).toHaveAttribute('data-edge-state', '1');
    fireEvent.click(topEdge);
    expect(topEdge).toHaveAttribute('data-edge-state', '0');
  });
});
