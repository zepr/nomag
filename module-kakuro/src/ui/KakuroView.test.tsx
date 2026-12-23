import { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createSeededRng } from '@nomag/lib';
import {
  createInitialKakuroPlayState,
  generateKakuro,
  type KakuroPlayState,
} from '../engine/kakuroEngine';
import { KakuroView } from './KakuroView';

function Harness() {
  const [instance] = useState(() => generateKakuro(createSeededRng('ui-kakuro'), 1));
  const [playState, setPlayState] = useState<KakuroPlayState>(() =>
    createInitialKakuroPlayState(instance)
  );
  return (
    <KakuroView
      instance={instance}
      playState={playState}
      onChangePlayState={setPlayState}
      showSolution={false}
      readOnly={false}
    />
  );
}

describe('KakuroView', () => {
  it('allows entering digits via the 3x3 numeric keypad and keyboard', () => {
    render(<Harness />);
    const cells = screen.getAllByRole('gridcell');
    expect(cells.length).toBeGreaterThan(0);

    fireEvent.click(cells[0]);
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    expect(cells[0]).toHaveTextContent('7');

    // Effacer au clavier (Delete)
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(cells[0]).toHaveTextContent('');

    // Saisir au clavier
    fireEvent.keyDown(window, { key: '4' });
    expect(cells[0]).toHaveTextContent('4');
  });
});
