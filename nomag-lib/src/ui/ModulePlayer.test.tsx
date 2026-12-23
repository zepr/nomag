import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createSeededRng, getDailyChallengeSeed } from '../rng/seededRng';
import {
  getSessionDailyChallengeSeed,
  initDailyChallengeSession,
  loadGameSession,
  saveGameSession,
} from '../storage/persistence';
import type { GameModule } from '../types/module';
import { ModulePlayer } from './ModulePlayer';

const testModule: GameModule<{ target: number }, { current: number }> = {
  id: 'unit-counter',
  name: 'Compteur Test',
  shortDescription: 'Module de test UI',
  logoSvg: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
  info: {
    summary: 'Atteindre la cible',
    rules: ['Cliquez sur Résoudre'],
    controls: ['Souris'],
    difficultyNotes: { 1: 'Simple', 2: 'Moyen', 3: 'Dur', 4: 'Diabolique' },
  },
  generate(rng) {
    return { target: rng.int(10, 99) };
  },
  createInitialPlayState() {
    return { current: 0 };
  },
  isSolved(instance, playState) {
    return playState.current === instance.target;
  },
  renderPuzzlePdf() {},
  renderSolutionPdf() {},
  GameView({ instance, playState, onChangePlayState, showSolution }) {
    return React.createElement(
      'div',
      { 'data-testid': 'game-board' },
      React.createElement('span', { 'data-testid': 'value' }, showSolution ? instance.target : playState.current),
      React.createElement(
        'button',
        { type: 'button', onClick: () => onChangePlayState({ current: 1 }) },
        'Faire un coup'
      ),
      React.createElement(
        'button',
        { type: 'button', onClick: () => onChangePlayState({ current: instance.target }) },
        'Résoudre'
      )
    );
  },
};

describe('ModulePlayer', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('hides the game board while paused and restores it on resume', () => {
    render(<ModulePlayer module={testModule} initialSeed="alpha" initialDifficulty={1} standalone />);
    expect(screen.getByTestId('game-board')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.queryByTestId('game-board')).not.toBeInTheDocument();
    expect(screen.getByTestId('nomag-pause-overlay')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reprendre la partie' }));
    expect(screen.getByTestId('game-board')).toBeInTheDocument();
  });

  it('marks the game completed and persists state across remounts', () => {
    const { unmount } = render(
      <ModulePlayer module={testModule} initialSeed="beta" initialDifficulty={2} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Résoudre' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Bravo ! Grille résolue/);
    unmount();

    // Remount with same seed/difficulty -> state restored from localStorage
    render(<ModulePlayer module={testModule} initialSeed="beta" initialDifficulty={2} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Bravo ! Grille résolue/);
  });

  it('prompts before switching to Challenge du jour in standalone mode only when the game has unfinished actions, uses DDMMYYYY seed, and generates a fresh seed when returning', () => {
    const onProgress = vi.fn();
    render(
      <ModulePlayer
        module={testModule}
        initialSeed="custom123"
        initialDifficulty={1}
        standalone
        onUnfinishedProgressChange={onProgress}
      />
    );
    expect((screen.getByLabelText('Seed') as HTMLInputElement).value).toBe('custom123');
    expect(onProgress).toHaveBeenLastCalledWith(false);

    // Sans aucune action sur la grille : bascule directe sans popup
    const dailyCheckbox = screen.getByLabelText('Challenge du jour');
    fireEvent.click(dailyCheckbox);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Seed')).not.toBeInTheDocument();

    // Retour en unitaire (nouvelle seed aléatoire)
    fireEvent.click(dailyCheckbox);
    const seedAfterReturn = (screen.getByLabelText('Seed') as HTMLInputElement).value;
    expect(seedAfterReturn).toBeTruthy();
    expect(seedAfterReturn).not.toBe('custom123');

    // Effectuer une action sur la grille (partie entamée mais non terminée)
    fireEvent.click(screen.getByRole('button', { name: 'Faire un coup' }));
    expect(onProgress).toHaveBeenLastCalledWith(true);

    // Popup de confirmation affichée : annuler reste sur la partie unitaire
    fireEvent.click(dailyCheckbox);
    const dialog = screen.getByRole('dialog', { name: 'Passer au Challenge du jour' });
    expect(within(dialog).getByText(/parties unitaires en cours seront perdues/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('dialog', { name: 'Passer au Challenge du jour' })).not.toBeInTheDocument();
    expect((screen.getByLabelText('Seed') as HTMLInputElement).value).toBe(seedAfterReturn);

    // Confirmer bascule vers le Challenge du jour et purge les parties unitaires en sessionStorage
    fireEvent.click(dailyCheckbox);
    const dialog2 = screen.getByRole('dialog', { name: 'Passer au Challenge du jour' });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Continuer' }));
    expect(loadGameSession(testModule.id, seedAfterReturn, 1, 'unit')).toBeNull();

    // L'affichage de la seed disparaît
    expect(screen.queryByLabelText('Seed')).not.toBeInTheDocument();

    // La valeur générée correspond exactement à la seed DDMMYYYY
    const dailySeed = getDailyChallengeSeed();
    const expectedTarget = testModule.generate(
      createSeededRng(dailySeed).fork(testModule.id).fork('d1').fork('idx:0'),
      1
    ).target;

    fireEvent.click(screen.getByRole('button', { name: 'Voir solution' }));
    expect(screen.getByTestId('value')).toHaveTextContent(String(expectedTarget));

    // En décochant (sans popup), retour en unitaire avec une nouvelle seed aléatoire
    fireEvent.click(dailyCheckbox);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const restoredSeedInput = screen.getByLabelText('Seed') as HTMLInputElement;
    expect(restoredSeedInput.value).toBeTruthy();
    expect(restoredSeedInput.value).not.toBe(seedAfterReturn);

    // Une fois la partie terminée, basculer vers le Challenge du jour n'affiche plus de popup
    fireEvent.click(screen.getByRole('button', { name: 'Résoudre' }));
    expect(onProgress).toHaveBeenLastCalledWith(false);
    fireEvent.click(dailyCheckbox);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Seed')).not.toBeInTheDocument();
  });

  it('isolates end-of-game controls below the game stage and separates setup from timer in the toolbar', () => {
    const { container } = render(<ModulePlayer module={testModule} initialSeed="layout1" initialDifficulty={1} />);

    const toolbar = container.querySelector('.nomag-toolbar')!;
    const stage = container.querySelector('.nomag-stage')!;
    const endgameBar = container.querySelector('.nomag-endgame-bar')!;

    expect(toolbar).toBeInTheDocument();
    expect(stage).toBeInTheDocument();
    expect(endgameBar).toBeInTheDocument();

    // Les boutons dangereux ne sont plus dans le bandeau du haut mais dans le bandeau sous le plateau
    expect(toolbar.textContent).not.toContain('Voir solution');
    expect(toolbar.textContent).not.toContain('Réinitialiser');
    expect(endgameBar.textContent).toContain('Voir solution');
    expect(endgameBar.textContent).toContain('Réinitialiser');

    // endgameBar apparaît bien après stage dans le DOM
    expect(stage.compareDocumentPosition(endgameBar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // En mode Challenge du jour contrôlé, seul le niveau de difficulté reste dans "Définition de la partie"
    const { container: dailyContainer } = render(
      <ModulePlayer module={testModule} initialSeed="layout1" initialDifficulty={1} dailyChallenge={true} />
    );
    const setupGroup = dailyContainer.querySelector('.nomag-setup-group')!;
    expect(setupGroup.querySelector('input[type="text"]')).toBeNull();
    expect(setupGroup.querySelector('.nomag-diff-group')).not.toBeNull();
    expect(dailyContainer.querySelector('.nomag-daily-toggle')).toBeNull();
  });

  it('persists elapsed timer across unmount/remount even under React.StrictMode', () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(
        <React.StrictMode>
          <ModulePlayer module={testModule} initialSeed="timer-seed" initialDifficulty={1} />
        </React.StrictMode>
      );

      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:00');
      act(() => {
        vi.advanceTimersByTime(7000);
      });
      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:07');

      // Retour à la liste des jeux (démontage du joueur)
      unmount();

      // Retour sur le jeu sans seed explicite (reprend la dernière session active)
      render(
        <React.StrictMode>
          <ModulePlayer module={testModule} />
        </React.StrictMode>
      );

      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:07');

      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:10');
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves each difficulty timer independently when switching difficulties', () => {
    vi.useFakeTimers();
    try {
      render(<ModulePlayer module={testModule} initialSeed="diff-timer" initialDifficulty={1} />);

      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:05');

      // Passage en difficulté 2 -> chrono démarre à 00:00 sans écraser la difficulté 1
      fireEvent.click(screen.getByRole('button', { name: /Intermédiaire/ }));
      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:00');

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:02');

      // Retour en difficulté 1 -> retrouve 00:05
      fireEvent.click(screen.getByRole('button', { name: /Facile/ }));
      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:05');

      // Retour en difficulté 2 -> retrouve 00:02
      fireEvent.click(screen.getByRole('button', { name: /Intermédiaire/ }));
      expect(screen.getByTestId('nomag-timer')).toHaveTextContent('00:02');
    } finally {
      vi.useRealTimers();
    }
  });

  it('hides page count in Export PDF modal during Challenge du jour and exports 1 grid per level', () => {
    const { unmount } = render(
      <ModulePlayer module={testModule} initialSeed="normal-seed" initialDifficulty={2} dailyChallenge={false} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Exporter PDF' }));
    expect(screen.getByLabelText(/Nombre de grilles à générer/i)).toBeInTheDocument();
    unmount();

    render(
      <ModulePlayer module={testModule} initialSeed="normal-seed" initialDifficulty={2} dailyChallenge={true} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Exporter PDF' }));
    expect(screen.queryByLabelText(/Nombre de grilles à générer/i)).not.toBeInTheDocument();
    expect(screen.getByText(/1 grille par niveau/i)).toBeInTheDocument();
    expect(screen.getByText(/5 pages A4/i)).toBeInTheDocument();
  });

  it('stores unitary games only in sessionStorage and daily challenge games separately in localStorage', () => {
    // Partie unitaire -> sessionStorage uniquement
    const { unmount } = render(
      <ModulePlayer module={testModule} initialSeed="unit-only" initialDifficulty={1} dailyChallenge={false} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Résoudre' }));
    expect(loadGameSession(testModule.id, 'unit-only', 1, 'unit')?.completed).toBe(true);
    expect(window.localStorage.length).toBeLessThanOrEqual(1); // Au plus nomag:v1:daily-date
    unmount();

    // Fermeture du navigateur simulée (sessionStorage vidé) -> partie unitaire perdue
    window.sessionStorage.clear();
    expect(loadGameSession(testModule.id, 'unit-only', 1, 'unit')).toBeNull();

    // Partie Challenge du jour -> localStorage (séparé) et persiste même après fermeture navigateur le même jour
    const todaySeed = initDailyChallengeSession();
    const { unmount: unmountDaily } = render(
      <ModulePlayer module={testModule} initialDifficulty={1} dailyChallenge={true} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Résoudre' }));
    expect(loadGameSession(testModule.id, todaySeed, 1, 'daily')?.completed).toBe(true);
    unmountDaily();

    // Nouvelle session navigateur le même jour -> Challenge du jour conservé
    window.sessionStorage.clear();
    initDailyChallengeSession();
    expect(loadGameSession(testModule.id, todaySeed, 1, 'daily')?.completed).toBe(true);
  });

  it('pins daily challenge date for the whole browser session and purges outdated daily games on a new session', () => {
    const day1 = new Date(2026, 11, 20); // 20122026
    const day5 = new Date(2026, 11, 24); // 24122026

    // Démarrage session navigateur jour 1
    expect(initDailyChallengeSession(day1)).toBe('20122026');
    saveGameSession(
      {
        version: 1,
        moduleId: testModule.id,
        seed: '20122026',
        difficulty: 1,
        playState: { current: 42 },
        timerEnabled: true,
        elapsedMs: 12000,
        completed: false,
        updatedAt: Date.now(),
      },
      'daily'
    );

    // 4 jours plus tard dans la MÊME session navigateur -> date figée sur 20122026
    expect(getSessionDailyChallengeSeed(day5)).toBe('20122026');
    expect(loadGameSession(testModule.id, '20122026', 1, 'daily')).not.toBeNull();

    // Nouvelle session navigateur (sessionStorage vidé) au jour 5 -> passe à 24122026 et purge les jeux du 20122026
    window.sessionStorage.clear();
    expect(initDailyChallengeSession(day5)).toBe('24122026');
    expect(loadGameSession(testModule.id, '20122026', 1, 'daily')).toBeNull();
  });
});
