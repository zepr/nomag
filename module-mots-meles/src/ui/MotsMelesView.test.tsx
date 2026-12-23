import React, { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  createInitialMotsMelesPlayState,
  type MotsMelesInstance,
  type MotsMelesPlayState,
} from '../engine/motsMelesEngine';
import { MotsMelesView } from './MotsMelesView';

/**
 * Petite grille déterministe 5×5 contenant :
 * - "ARBRE" en diagonale bas-droite depuis (0, 0) : A(0,0) R(1,1) B(2,2) R(3,3) E(4,4)
 * - "LUNE"  en horizontal droite depuis (2, 1) : L(2,1) U(2,2) ... -> plaçons-la sur ligne 0 :
 *   Ligne 0: A L U N E
 *   Ligne 1: X R X X X
 *   Ligne 2: X X B X X
 *   Ligne 3: X X X R X
 *   Ligne 4: X X X X E
 */
function makeTestInstance(): MotsMelesInstance {
  const rows = 5;
  const cols = 5;
  const grid = [
    'A', 'L', 'U', 'N', 'E',
    'X', 'R', 'X', 'X', 'X',
    'X', 'X', 'B', 'X', 'X',
    'X', 'X', 'X', 'R', 'X',
    'X', 'X', 'X', 'X', 'E',
  ];
  return {
    rows,
    cols,
    grid,
    themeLabel: 'Test',
    difficulty: 1,
    words: [
      {
        id: 'w-arbre',
        word: 'ARBRE',
        display: 'ARBRE',
        row: 0,
        col: 0,
        dr: 1,
        dc: 1,
        length: 5,
        colorIndex: 0,
      },
      {
        id: 'w-lune',
        word: 'LUNE',
        display: 'LUNE',
        row: 0,
        col: 1,
        dr: 0,
        dc: 1,
        length: 4,
        colorIndex: 1,
      },
    ],
  };
}

const Harness: React.FC<{ instance: MotsMelesInstance }> = ({ instance }) => {
  const [state, setState] = useState<MotsMelesPlayState>(createInitialMotsMelesPlayState);
  return (
    <MotsMelesView
      instance={instance}
      playState={state}
      onChangePlayState={setState}
      readOnly={false}
      showSolution={false}
    />
  );
};

describe('MotsMelesView', () => {
  it('supports keyboard flow: Space default horizontal ray, Down+Right diagonal, Space validates and circles/strikes word', () => {
    const inst = makeTestInstance();
    const { container } = render(<Harness instance={inst} />);

    // Le curseur démarre sur (0,0) = 'A'. Appuyer sur Espace met en valeur la ligne horizontale par défaut.
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(container.querySelector('[data-row="0"][data-col="0"]')).toHaveAttribute('data-anchor', 'true');
    expect(container.querySelector('[data-row="0"][data-col="4"]')).toHaveAttribute('data-in-ray', 'true');
    expect(container.querySelector('[data-row="1"][data-col="1"]')).not.toHaveAttribute('data-in-ray');

    // Sélectionner flèche bas + flèche droite -> diagonale descendante vers la droite
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyUp(window, { key: 'ArrowDown' });
    fireEvent.keyUp(window, { key: 'ArrowRight' });

    expect(container.querySelector('[data-row="2"][data-col="2"]')).toHaveAttribute('data-in-ray', 'true');
    expect(container.querySelector('[data-row="4"][data-col="4"]')).toHaveAttribute('data-in-ray', 'true');

    // Valider avec Espace -> "ARBRE" est entouré dans la grille et barré dans la liste
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(container.querySelector('[data-circled-word="w-arbre"]')).toBeInTheDocument();
    expect(container.querySelector('[data-word-id="w-arbre"]')).toHaveAttribute('data-found', 'true');
    expect(container.querySelector('[data-word-id="w-arbre"]')).toHaveClass('mm-word-found');
    expect(screen.getByTestId('mm-progress')).toHaveTextContent('1 / 2 mots');
  });

  it('cancels keyboard selection on Escape without validating', () => {
    const inst = makeTestInstance();
    const { container } = render(<Harness instance={inst} />);

    // Déplacer à droite sur 'L' (0,1), ancrer avec Espace (horizontal droite contient LUNE)
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(container.querySelector('[data-row="0"][data-col="1"]')).toHaveAttribute('data-anchor', 'true');

    // Annuler avec Échap
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(container.querySelector('[data-anchor="true"]')).toBeNull();
    expect(container.querySelector('[data-circled-word="w-lune"]')).toBeNull();
    expect(container.querySelector('[data-word-id="w-lune"]')).toHaveAttribute('data-found', 'false');
  });

  it('supports mouse press-drag-release to select a direction and validate a word', () => {
    const inst = makeTestInstance();
    const { container } = render(<Harness instance={inst} />);

    const startCell = container.querySelector('[data-row="0"][data-col="1"]')!;
    const dragCell = container.querySelector('[data-row="0"][data-col="3"]')!;

    fireEvent.pointerDown(startCell, { button: 0 });
    fireEvent.pointerEnter(dragCell);
    expect(container.querySelector('[data-row="0"][data-col="4"]')).toHaveAttribute('data-in-ray', 'true');

    fireEvent.pointerUp(window);
    expect(container.querySelector('[data-circled-word="w-lune"]')).toBeInTheDocument();
    expect(container.querySelector('[data-word-id="w-lune"]')).toHaveAttribute('data-found', 'true');
    expect(container.querySelector('[data-word-id="w-lune"]')).toHaveClass('mm-word-found');
  });
});
