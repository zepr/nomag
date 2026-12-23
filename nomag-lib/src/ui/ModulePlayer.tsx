import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createSeededRng, generateRandomSeed } from '../rng/seededRng';
import {
  clearAllUnitSessions,
  clearGameSession,
  getSessionDailyChallengeSeed,
  initDailyChallengeSession,
  loadGameSession,
  loadLastActiveSelection,
  loadSessionUnitDifficulty,
  saveGameSession,
  saveSessionUnitDifficulty,
  type GameStorageScope,
} from '../storage/persistence';
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_LEVELS,
  type Difficulty,
  type GameModule,
} from '../types/module';
import { ExportPdfModal } from './ExportPdfModal';
import { InfoModal } from './InfoModal';

export interface ModulePlayerProps<TInstance = unknown, TPlayState = unknown> {
  module: GameModule<TInstance, TPlayState>;
  initialSeed?: string;
  initialDifficulty?: Difficulty;
  /** Optionnel : mode Challenge du jour contrôlé par l'application hôte (ex. onglet NoMag) */
  dailyChallenge?: boolean;
  /** Libellé personnalisé du bouton retour vers le catalogue */
  backLabel?: string;
  /** Optionnel : bouton retour vers la grille NoMag lorsque le module est embarqué dans NoMag */
  onBackToCatalog?: () => void;
  /** Optionnel : notifie l'application hôte si la partie unitaire courante comporte des actions non terminées */
  onUnfinishedProgressChange?: (hasUnfinishedProgress: boolean) => void;
  /** Affiche la référence "NoMag" en mode standalone */
  standalone?: boolean;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function ModulePlayer<TInstance, TPlayState>({
  module,
  initialSeed,
  initialDifficulty,
  dailyChallenge: controlledDailyChallenge,
  backLabel = '← Jeux',
  onBackToCatalog,
  onUnfinishedProgressChange,
  standalone = false,
}: ModulePlayerProps<TInstance, TPlayState>) {
  // Initialise (ou récupère) la date figée du Challenge du jour pour cette session navigateur
  const dailySessionSeed = useMemo(() => initDailyChallengeSession(), []);

  const [localDailyChallenge, setLocalDailyChallenge] = useState<boolean>(false);
  const isDailyControlled = controlledDailyChallenge !== undefined;
  const dailyChallenge = isDailyControlled ? controlledDailyChallenge : localDailyChallenge;
  const storageScope: GameStorageScope = dailyChallenge ? 'daily' : 'unit';

  const [seed, setSeed] = useState<string>(
    () => initialSeed ?? loadLastActiveSelection(module.id, 'unit')?.seed ?? generateRandomSeed()
  );
  const [seedInput, setSeedInput] = useState<string>(() => seed);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => {
    if (initialDifficulty !== undefined) return initialDifficulty;
    if (!dailyChallenge) {
      return (
        loadSessionUnitDifficulty(module.id) ??
        loadLastActiveSelection(module.id, 'unit')?.difficulty ??
        1
      );
    }
    return loadLastActiveSelection(module.id, 'daily')?.difficulty ?? 1;
  });
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showInfoModal, setShowInfoModal] = useState<boolean>(false);
  const [showDailySwitchConfirm, setShowDailySwitchConfirm] = useState<boolean>(false);

  const effectiveSeed = dailyChallenge ? dailySessionSeed || getSessionDailyChallengeSeed() : seed;
  const sessionKey = `${storageScope}::${module.id}::${effectiveSeed}::${difficulty}`;

  // Sync seedInput initial value
  useEffect(() => {
    setSeedInput(seed);
  }, [seed]);

  // Mémoriser en session (perdu à la fermeture du navigateur) le dernier niveau choisi en mode unitaire
  useEffect(() => {
    if (!dailyChallenge) {
      saveSessionUnitDifficulty(module.id, difficulty);
    }
  }, [dailyChallenge, module.id, difficulty]);

  // Génération déterministe identique à la page 1 de l'export PDF
  const instance = useMemo(() => {
    const rng = createSeededRng(effectiveSeed).fork(module.id).fork(`d${difficulty}`).fork('idx:0');
    return module.generate(rng, difficulty);
  }, [module, effectiveSeed, difficulty]);

  const initialPlayStateJson = useMemo(() => {
    try {
      return JSON.stringify(module.createInitialPlayState(instance));
    } catch {
      return '';
    }
  }, [module, instance]);

  const isPlayStateModified = useCallback(
    (state: TPlayState): boolean => {
      if (!initialPlayStateJson) return false;
      try {
        return JSON.stringify(state) !== initialPlayStateJson;
      } catch {
        return true;
      }
    },
    [initialPlayStateJson]
  );

  // Chargement synchrone de la session (playState + chrono + statut) depuis le stockage dédié (sessionStorage en unitaire, localStorage en Challenge du jour)
  const [sessionState, setSessionState] = useState<{
    key: string;
    playState: TPlayState;
    hasUserAction: boolean;
    elapsedMs: number;
    completed: boolean;
    timerEnabled: boolean;
  }>(() => {
    const restored = loadGameSession<TPlayState>(module.id, effectiveSeed, difficulty, storageScope);
    const savedLast = loadLastActiveSelection(module.id, storageScope);
    if (restored && restored.playState !== undefined) {
      return {
        key: sessionKey,
        playState: restored.playState,
        hasUserAction: isPlayStateModified(restored.playState),
        elapsedMs: restored.elapsedMs || 0,
        completed: Boolean(restored.completed),
        timerEnabled: restored.timerEnabled,
      };
    }
    return {
      key: sessionKey,
      playState: module.createInitialPlayState(instance),
      hasUserAction: false,
      elapsedMs: restored?.elapsedMs || 0,
      completed: Boolean(restored?.completed),
      timerEnabled: restored?.timerEnabled ?? savedLast?.timerEnabled ?? true,
    };
  });

  const { playState, elapsedMs, completed, timerEnabled } = sessionState;

  // Quand module, scope, effectiveSeed ou difficulty change : recharger la session sauvegardée ou repartir à zéro
  useEffect(() => {
    if (sessionState.key === sessionKey) {
      return;
    }
    const restored = loadGameSession<TPlayState>(module.id, effectiveSeed, difficulty, storageScope);
    if (restored && restored.playState !== undefined) {
      setSessionState({
        key: sessionKey,
        playState: restored.playState,
        hasUserAction: isPlayStateModified(restored.playState),
        elapsedMs: restored.elapsedMs || 0,
        completed: Boolean(restored.completed),
        timerEnabled: restored.timerEnabled,
      });
    } else {
      setSessionState((prev) => ({
        key: sessionKey,
        playState: module.createInitialPlayState(instance),
        hasUserAction: false,
        elapsedMs: 0,
        completed: false,
        timerEnabled: prev.timerEnabled,
      }));
    }
    setIsPaused(false);
    setShowSolution(false);
  }, [sessionState.key, sessionKey, storageScope, module, effectiveSeed, difficulty, instance, isPlayStateModified]);

  const hasUnfinishedUnitProgress =
    !dailyChallenge &&
    sessionState.key === sessionKey &&
    sessionState.hasUserAction &&
    !sessionState.completed;

  useEffect(() => {
    onUnfinishedProgressChange?.(hasUnfinishedUnitProgress);
  }, [onUnfinishedProgressChange, hasUnfinishedUnitProgress]);

  useEffect(() => {
    return () => {
      onUnfinishedProgressChange?.(false);
    };
  }, [onUnfinishedProgressChange]);

  // Chronomètre (s'arrête automatiquement quand la partie est terminée ou en pause)
  useEffect(() => {
    if (sessionState.key !== sessionKey || !timerEnabled || isPaused || completed || showSolution) return;
    const interval = window.setInterval(() => {
      setSessionState((prev) =>
        prev.key === sessionKey ? { ...prev, elapsedMs: prev.elapsedMs + 1000 } : prev
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sessionState.key, sessionKey, timerEnabled, isPaused, completed, showSolution]);

  // Persistance automatique (sessionStorage en unitaire, localStorage en Challenge du jour)
  useEffect(() => {
    if (sessionState.key !== sessionKey) return;
    saveGameSession(
      {
        version: 1,
        moduleId: module.id,
        seed: effectiveSeed,
        difficulty,
        playState,
        timerEnabled,
        elapsedMs,
        completed,
        updatedAt: Date.now(),
      },
      storageScope
    );
  }, [
    sessionState.key,
    sessionKey,
    storageScope,
    module.id,
    effectiveSeed,
    difficulty,
    playState,
    timerEnabled,
    elapsedMs,
    completed,
  ]);

  const handlePlayStateChange = useCallback(
    (next: TPlayState) => {
      const solved = module.isSolved(instance, next);
      const modified = isPlayStateModified(next);
      if (solved) {
        setIsPaused(false);
      }
      setSessionState((prev) => {
        if (prev.key !== sessionKey) return prev;
        return {
          ...prev,
          playState: next,
          hasUserAction: modified,
          completed: solved,
        };
      });
    },
    [module, instance, sessionKey, isPlayStateModified]
  );

  function handleApplySeed(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = seedInput.trim();
    if (cleaned) {
      setSeed(cleaned);
    }
  }

  function handleRandomSeed() {
    if (!isDailyControlled) {
      setLocalDailyChallenge(false);
    }
    const next = generateRandomSeed();
    setSeed(next);
    setSeedInput(next);
  }

  function handleToggleLocalDaily(nextChecked: boolean) {
    if (nextChecked) {
      if (hasUnfinishedUnitProgress) {
        setShowDailySwitchConfirm(true);
      } else {
        handleConfirmSwitchToDaily();
      }
    } else {
      // Quitte le Challenge du jour (qui reste persisté en localStorage) vers une nouvelle grille unitaire
      const nextSeed = generateRandomSeed();
      setSeed(nextSeed);
      setSeedInput(nextSeed);
      setLocalDailyChallenge(false);
    }
  }

  function handleConfirmSwitchToDaily() {
    clearAllUnitSessions();
    setShowDailySwitchConfirm(false);
    setLocalDailyChallenge(true);
  }

  useEffect(() => {
    if (!showDailySwitchConfirm) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setShowDailySwitchConfirm(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDailySwitchConfirm]);

  function handleResetGame() {
    clearGameSession(module.id, effectiveSeed, difficulty, storageScope);
    setSessionState((prev) => ({
      ...prev,
      key: sessionKey,
      playState: module.createInitialPlayState(instance),
      hasUserAction: false,
      elapsedMs: 0,
      completed: false,
    }));
    setIsPaused(false);
    setShowSolution(false);
  }

  const GameView = module.GameView;
  const boardHiddenByPause = timerEnabled && isPaused && !completed;

  // Mémoïser la vue de jeu pour éviter de re-rendre toute la grille à chaque seconde du chronomètre
  const renderedGameView = useMemo(
    () => (
      <GameView
        instance={instance}
        playState={playState}
        onChangePlayState={handlePlayStateChange}
        showSolution={showSolution}
        readOnly={showSolution}
      />
    ),
    [GameView, instance, playState, handlePlayStateChange, showSolution]
  );

  // Amener la bannière de victoire dans le champ visuel dès que la partie passe à l'état résolu
  const victoryBannerRef = useRef<HTMLDivElement | null>(null);
  const prevCompletedRef = useRef<boolean>(completed);
  useEffect(() => {
    if (completed && !prevCompletedRef.current) {
      victoryBannerRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
    prevCompletedRef.current = completed;
  }, [completed]);

  return (
    <div className="nomag-player">
      {/* En-tête normalisé du module */}
      <header className="nomag-player-header">
        <div className="nomag-player-brand">
          {onBackToCatalog && (
            <button type="button" className="nomag-btn nomag-btn-ghost nomag-btn-sm" onClick={onBackToCatalog}>
              {backLabel}
            </button>
          )}
          <span
            className="nomag-logo-md"
            dangerouslySetInnerHTML={{ __html: module.logoSvg }}
            aria-hidden="true"
          />
          <div className="nomag-player-brand-text">
            <div className="nomag-title-row">
              <h1>{module.name}</h1>
              {standalone && <span className="nomag-brand-badge">Module NoMag</span>}
              {dailyChallenge && (
                <span className="nomag-daily-badge">Challenge du jour</span>
              )}
            </div>
            <p className="nomag-subtitle">{module.shortDescription}</p>
          </div>
        </div>

        <div className="nomag-header-actions">
          {!isDailyControlled && (
            <label className={`nomag-daily-toggle ${dailyChallenge ? 'is-active' : ''}`}>
              <input
                type="checkbox"
                checked={dailyChallenge}
                onChange={(e) => handleToggleLocalDaily(e.target.checked)}
              />
              <span>Challenge du jour</span>
            </label>
          )}
          <div className="nomag-header-action-row">
            <button type="button" className="nomag-btn nomag-btn-ghost" onClick={() => setShowInfoModal(true)}>
              Règles &amp; Infos
            </button>
            <button type="button" className="nomag-btn nomag-btn-primary" onClick={() => setShowExportModal(true)}>
              Exporter PDF
            </button>
          </div>
        </div>
      </header>

      {/* Barre de paramétrage : Difficulté centrée en haut | Seed & Chrono en dessous */}
      <section className="nomag-toolbar" aria-label="Paramètres de la partie">
        <div className="nomag-setup-group" role="group" aria-label="Définition de la partie">
          <div className="nomag-diff-group" role="group" aria-label="Niveau de difficulté">
            {DIFFICULTY_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                className={`nomag-diff-btn ${level === 4 ? 'is-diabolique' : ''} ${difficulty === level ? 'is-active' : ''}`}
                onClick={() => setDifficulty(level)}
                title={DIFFICULTY_LABELS[level]}
              >
                <span className="nomag-stars">{'★'.repeat(level)}{'☆'.repeat(4 - level)}</span>
                <span className="nomag-diff-name">{DIFFICULTY_LABELS[level]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="nomag-toolbar-secondary">
          {!dailyChallenge && (
            <form className="nomag-seed-group" onSubmit={handleApplySeed}>
              <label htmlFor={`seed-${module.id}`} className="nomag-toolbar-label">
                Seed
              </label>
              <input
                id={`seed-${module.id}`}
                type="text"
                className="nomag-input"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                placeholder="Chaîne libre..."
              />
              <button type="submit" className="nomag-btn nomag-btn-secondary nomag-btn-sm">
                Charger
              </button>
              <button
                type="button"
                className="nomag-btn nomag-btn-ghost nomag-btn-sm"
                onClick={handleRandomSeed}
                title="Générer une graine aléatoire"
              >
                Aléatoire
              </button>
            </form>
          )}

          <div className="nomag-timer-group" role="group" aria-label="Gestion du temps">
            <label className="nomag-switch" title="Activer ou désactiver le chronomètre">
              <input
                type="checkbox"
                checked={timerEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSessionState((prev) => ({ ...prev, timerEnabled: checked }));
                  if (!checked) setIsPaused(false);
                }}
              />
              <span>Chrono</span>
            </label>
            {timerEnabled && (
              <>
                <span className={`nomag-clock ${completed ? 'is-completed' : ''}`} data-testid="nomag-timer">
                  {formatDuration(elapsedMs)}
                </span>
                {!completed && (
                  <button
                    type="button"
                    className="nomag-btn nomag-btn-ghost nomag-btn-sm"
                    onClick={() => setIsPaused((p) => !p)}
                  >
                    {isPaused ? 'Reprendre' : 'Pause'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {completed && (
        <div ref={victoryBannerRef} className="nomag-victory-banner" role="status">
          <span>
            Bravo ! {dailyChallenge ? 'Challenge du jour résolu' : 'Grille résolue'} sans erreur
            {timerEnabled ? ` en ${formatDuration(elapsedMs)}` : ''}.
          </span>
          {dailyChallenge ? (
            onBackToCatalog && (
              <button type="button" className="nomag-btn nomag-btn-primary nomag-btn-sm" onClick={onBackToCatalog}>
                Autres jeux du jour
              </button>
            )
          ) : (
            <button type="button" className="nomag-btn nomag-btn-primary nomag-btn-sm" onClick={handleRandomSeed}>
              Nouvelle grille
            </button>
          )}
        </div>
      )}

      {/* Zone de jeu + rideau de pause */}
      <main className="nomag-stage">
        {boardHiddenByPause ? (
          <div className="nomag-pause-curtain" data-testid="nomag-pause-overlay">
            <p className="nomag-pause-title">Partie en pause</p>
            <p className="nomag-pause-sub">La grille est masquée tant que le chronomètre est arrêté.</p>
            <button type="button" className="nomag-btn nomag-btn-primary" onClick={() => setIsPaused(false)}>
              Reprendre la partie
            </button>
          </div>
        ) : (
          renderedGameView
        )}
      </main>

      {/* Contrôles de fin de partie isolés sous le plateau pour éviter les clics accidentels */}
      <section className="nomag-endgame-bar" aria-label="Actions de fin de partie">
        <span className="nomag-endgame-label">Fin de partie</span>
        <div className="nomag-actions-group">
          <button
            type="button"
            className={`nomag-btn nomag-btn-sm ${showSolution ? 'nomag-btn-accent' : 'nomag-btn-ghost'}`}
            onClick={() => setShowSolution((s) => !s)}
          >
            {showSolution ? 'Masquer solution' : 'Voir solution'}
          </button>
          <button
            type="button"
            className="nomag-btn nomag-btn-ghost nomag-btn-sm nomag-btn-danger-soft"
            onClick={handleResetGame}
          >
            Réinitialiser
          </button>
        </div>
      </section>

      {standalone && (
        <footer className="nomag-standalone-footer">
          Propulsé par <strong>NoMag</strong> — Générateur de magazines de jeux papier au format PDF.
        </footer>
      )}

      {showExportModal && (
        <ExportPdfModal
          module={module}
          seed={effectiveSeed}
          difficulty={difficulty}
          dailyChallenge={dailyChallenge}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {showInfoModal && <InfoModal module={module} onClose={() => setShowInfoModal(false)} />}

      {showDailySwitchConfirm && (
        <div
          className="nomag-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Passer au Challenge du jour"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDailySwitchConfirm(false);
          }}
        >
          <div className="nomag-modal">
            <div className="nomag-modal-header">
              <h2>Quitter la partie en cours ?</h2>
              <button
                type="button"
                className="nomag-btn-icon"
                onClick={() => setShowDailySwitchConfirm(false)}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="nomag-modal-body">
              <p className="nomag-info-summary">
                En passant au Challenge du jour, les parties unitaires en cours seront perdues.
                Voulez-vous continuer ?
              </p>
            </div>
            <div className="nomag-modal-footer">
              <button
                type="button"
                className="nomag-btn nomag-btn-ghost"
                onClick={() => setShowDailySwitchConfirm(false)}
              >
                Annuler
              </button>
              <button
                type="button"
                className="nomag-btn nomag-btn-primary"
                onClick={handleConfirmSwitchToDaily}
              >
                Continuer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
