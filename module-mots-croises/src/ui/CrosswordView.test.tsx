import { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createSeededRng } from '@nomag/lib';
import {
  createInitialCrosswordPlayState,
  generateCrossword,
  type CrosswordPlayState,
} from '../engine/crosswordEngine';
import { CrosswordView } from './CrosswordView';

function Harness() {
  const [instance] = useState(() => generateCrossword(createSeededRng('ui-cw'), 1));
  const [playState, setPlayState] = useState<CrosswordPlayState>(() =>
    createInitialCrosswordPlayState(instance)
  );
  return (
    <CrosswordView
      instance={instance}
      playState={playState}
      onChangePlayState={setPlayState}
      showSolution={false}
      readOnly={false}
    />
  );
}

describe('CrosswordView', () => {
  it('selects an entire word when clicking a definition and allows typing the whole word', () => {
    const inst = generateCrossword(createSeededRng('ui-cw'), 1);
    const firstWord = inst.horizontalGroups[0].words[0];

    render(<Harness />);

    // Cliquer sur la première définition horizontale
    const clueBtn = screen.getByRole('button', { name: firstWord.clue });
    fireEvent.click(clueBtn);

    // Saisir toutes les lettres du mot directement au clavier
    for (const ch of firstWord.answer) {
      fireEvent.keyDown(window, { key: ch.toLowerCase() });
    }

    // Vérifier que les cases du mot contiennent bien les lettres saisies
    const expectedFirstCell = screen.getByRole('gridcell', {
      name: new RegExp(`Ligne ${firstWord.axisLabel}, Colonne ${firstWord.col + 1}, lettre ${firstWord.answer[0]}`),
    });
    expect(expectedFirstCell).toBeInTheDocument();
  });

  it('toggles the virtual AZERTY keyboard on button click', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Clavier virtuel' }));
    expect(screen.getByRole('group', { name: 'Clavier virtuel AZERTY' })).toBeInTheDocument();
  });

  it('never displays # characters even if a stale saved state contains them', () => {
    const inst = generateCrossword(createSeededRng('ui-cw-stale'), 1);
    const staleState: CrosswordPlayState = {
      letters: inst.solution.map((_, idx) => (idx % 2 === 0 ? '#' : 'A')),
    };
    render(
      <CrosswordView
        instance={inst}
        playState={staleState}
        onChangePlayState={() => {}}
        showSolution={false}
        readOnly={false}
      />
    );
    const cells = screen.getAllByRole('gridcell');
    for (const cell of cells) {
      expect(cell.textContent).not.toContain('#');
    }
  });
});
