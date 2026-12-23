import { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createSeededRng } from '@nomag/lib';
import {
  createInitialHashiPlayState,
  generateHashi,
  type HashiPlayState,
} from '../engine/hashiEngine';
import { HashiView } from './HashiView';

function Harness() {
  const [instance] = useState(() => generateHashi(createSeededRng('ui-hashi'), 1));
  const [playState, setPlayState] = useState<HashiPlayState>(() =>
    createInitialHashiPlayState(instance)
  );
  return (
    <HashiView
      instance={instance}
      playState={playState}
      onChangePlayState={setPlayState}
      showSolution={false}
      readOnly={false}
    />
  );
}

describe('HashiView', () => {
  it('cycles bridge count 0 -> 1 -> 2 -> 0 when clicking a cardinal arrow', () => {
    render(<Harness />);
    const arrows = screen.getAllByRole('button');
    expect(arrows.length).toBeGreaterThan(0);

    const firstArrow = arrows[0];
    expect(firstArrow).toHaveAttribute('aria-label', expect.stringContaining('(0 ponts)'));

    fireEvent.click(firstArrow);
    expect(firstArrow).toHaveAttribute('aria-label', expect.stringContaining('(1 ponts)'));

    fireEvent.click(firstArrow);
    expect(firstArrow).toHaveAttribute('aria-label', expect.stringContaining('(2 ponts)'));

    fireEvent.click(firstArrow);
    expect(firstArrow).toHaveAttribute('aria-label', expect.stringContaining('(0 ponts)'));
  });
});
