import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildThemeHighlightPalette,
  isEditableKeyboardTarget,
  useNoMagTheme,
  type GameViewProps,
} from '@nomag/lib';
import {
  computeNextKeyboardDirection,
  findWordAlongRay,
  getDefaultAnchorDirection,
  getRayCells,
  normalizeMotsMelesPlayState,
  snapPointerDirection,
  type ArrowKey,
  type Direction2D,
  type MotsMelesInstance,
  type MotsMelesPlayState,
  type MotsMelesWord,
} from '../engine/motsMelesEngine';
import './motsMeles.css';

const ARROW_KEYS = new Set<string>(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function isArrowKey(key: string): key is ArrowKey {
  return ARROW_KEYS.has(key);
}

function directionLabel(dir: Direction2D): string {
  if (dir.dr === 0 && dir.dc === 1) return '→ droite';
  if (dir.dr === 0 && dir.dc === -1) return '← gauche';
  if (dir.dr === 1 && dir.dc === 0) return '↓ bas';
  if (dir.dr === -1 && dir.dc === 0) return '↑ haut';
  if (dir.dr === 1 && dir.dc === 1) return '↘ diagonale bas-droite';
  if (dir.dr === 1 && dir.dc === -1) return '↙ diagonale bas-gauche';
  if (dir.dr === -1 && dir.dc === 1) return '↗ diagonale haut-droite';
  return '↖ diagonale haut-gauche';
}

interface CapsuleGeometry {
  cx: number;
  cy: number;
  width: number;
  height: number;
  angleDeg: number;
}

function computeCapsule(
  startR: number,
  startC: number,
  endR: number,
  endC: number,
  thickness = 70
): CapsuleGeometry {
  const x1 = (startC + 0.5) * 100;
  const y1 = (startR + 0.5) * 100;
  const x2 = (endC + 0.5) * 100;
  const y2 = (endR + 0.5) * 100;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const angleDeg = dist === 0 ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI;
  return {
    cx: (x1 + x2) / 2,
    cy: (y1 + y2) / 2,
    width: dist + thickness,
    height: thickness,
    angleDeg,
  };
}

export const MotsMelesView: React.FC<GameViewProps<MotsMelesInstance, MotsMelesPlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  readOnly,
  showSolution,
}) => {
  const theme = useNoMagTheme();
  const wordPalette = useMemo(() => buildThemeHighlightPalette(theme), [theme]);

  const safeState = useMemo(
    () => normalizeMotsMelesPlayState(instance, playState),
    [instance, playState]
  );
  const foundSet = useMemo(() => new Set(safeState.foundIds), [safeState.foundIds]);

  const [cursor, setCursor] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [anchor, setAnchor] = useState<{ r: number; c: number } | null>(null);
  const [direction, setDirection] = useState<Direction2D | null>(null);
  const [userPickedDir, setUserPickedDir] = useState(false);
  const [selectionSource, setSelectionSource] = useState<'keyboard' | 'pointer' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'found' | 'miss'; text: string } | null>(null);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const heldArrowsRef = useRef<Set<ArrowKey>>(new Set());
  const feedbackTimerRef = useRef<number | null>(null);

  // Réinitialiser la sélection lorsqu'une nouvelle grille est chargée
  useEffect(() => {
    setCursor({ r: 0, c: 0 });
    setAnchor(null);
    setDirection(null);
    setUserPickedDir(false);
    setSelectionSource(null);
    setFeedback(null);
    heldArrowsRef.current.clear();
  }, [instance]);

  // Annuler toute sélection en cours si la partie est en lecture seule ou la solution affichée
  useEffect(() => {
    if (readOnly || showSolution) {
      setAnchor(null);
      setDirection(null);
      setUserPickedDir(false);
      setSelectionSource(null);
      heldArrowsRef.current.clear();
    }
  }, [readOnly, showSolution]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const flashFeedback = useCallback((kind: 'found' | 'miss', text: string) => {
    setFeedback({ kind, text });
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 1800);
  }, []);

  const validateRay = useCallback(
    (anchorPos: { r: number; c: number }, dir: Direction2D) => {
      const matched = findWordAlongRay(
        instance,
        safeState.foundIds,
        anchorPos.r,
        anchorPos.c,
        dir.dr,
        dir.dc
      );
      if (matched) {
        const nextIds = [...safeState.foundIds, matched.id];
        onChangePlayState({ foundIds: nextIds });
        flashFeedback('found', `« ${matched.display} » trouvé !`);
      } else {
        flashFeedback('miss', 'Aucun mot de la liste dans cette direction.');
      }
    },
    [instance, safeState.foundIds, onChangePlayState, flashFeedback]
  );

  const clearSelection = useCallback(() => {
    setAnchor(null);
    setDirection(null);
    setUserPickedDir(false);
    setSelectionSource(null);
  }, []);

  // Gestion clavier globale : déplacement flèches, Espace (ancrer / valider), Échap (annuler)
  useEffect(() => {
    if (readOnly || showSolution) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      if (e.key === 'Escape') {
        if (anchor) {
          e.preventDefault();
          clearSelection();
        }
        return;
      }

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (!anchor) {
          const defaultDir = getDefaultAnchorDirection(instance.cols, cursor.c);
          setAnchor({ ...cursor });
          setDirection(defaultDir);
          setUserPickedDir(false);
          setSelectionSource('keyboard');
        } else if (direction) {
          validateRay(anchor, direction);
          clearSelection();
        } else {
          clearSelection();
        }
        return;
      }

      if (e.key === 'Enter' && anchor && direction && selectionSource === 'keyboard') {
        e.preventDefault();
        validateRay(anchor, direction);
        clearSelection();
        return;
      }

      if (isArrowKey(e.key)) {
        e.preventDefault();
        heldArrowsRef.current.add(e.key);

        if (!anchor) {
          const dr = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
          const dc = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          setCursor((prev) => ({
            r: Math.max(0, Math.min(instance.rows - 1, prev.r + dr)),
            c: Math.max(0, Math.min(instance.cols - 1, prev.c + dc)),
          }));
        } else if (selectionSource === 'keyboard') {
          const currentDir = direction ?? getDefaultAnchorDirection(instance.cols, anchor.c);
          const next = computeNextKeyboardDirection(
            currentDir,
            userPickedDir,
            e.key,
            heldArrowsRef.current
          );
          setDirection(next.dir);
          setUserPickedDir(next.userPicked);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isArrowKey(e.key)) {
        heldArrowsRef.current.delete(e.key);
      }
    };

    const onBlur = () => {
      heldArrowsRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    readOnly,
    showSolution,
    instance,
    cursor,
    anchor,
    direction,
    userPickedDir,
    selectionSource,
    validateRay,
    clearSelection,
  ]);

  // Validation au relâchement de la souris / du doigt
  useEffect(() => {
    if (selectionSource !== 'pointer' || !anchor) return;

    const handlePointerUp = () => {
      if (direction) {
        validateRay(anchor, direction);
      }
      clearSelection();
    };

    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', clearSelection);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', clearSelection);
    };
  }, [selectionSource, anchor, direction, validateRay, clearSelection]);

  const handleCellPointerDown = (r: number, c: number, e: React.PointerEvent) => {
    if (readOnly || showSolution) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    setCursor({ r, c });
    setAnchor({ r, c });
    setDirection(null);
    setUserPickedDir(false);
    setSelectionSource('pointer');
  };

  const handleCellPointerEnter = (r: number, c: number) => {
    if (readOnly || showSolution) return;
    if (selectionSource !== 'pointer' || !anchor) return;
    const snapped = snapPointerDirection(anchor.r, anchor.c, r, c);
    setDirection(snapped);
  };

  const handleBoardPointerMove = (e: React.PointerEvent) => {
    if (readOnly || showSolution) return;
    if (selectionSource !== 'pointer' || !anchor || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const targetC = Math.max(0, Math.min(instance.cols - 1, Math.floor(relX * instance.cols)));
    const targetR = Math.max(0, Math.min(instance.rows - 1, Math.floor(relY * instance.rows)));
    const snapped = snapPointerDirection(anchor.r, anchor.c, targetR, targetC);
    setDirection(snapped);
  };

  // Calcul des cases actuellement mises en valeur par le rayon de sélection
  const activeRayCells = useMemo(() => {
    if (!anchor) return [] as { r: number; c: number }[];
    if (!direction) return [anchor];
    return getRayCells(
      instance.rows,
      instance.cols,
      anchor.r,
      anchor.c,
      direction.dr,
      direction.dc
    );
  }, [anchor, direction, instance.rows, instance.cols]);

  const activeRaySet = useMemo(() => {
    const s = new Set<number>();
    for (const cell of activeRayCells) {
      s.add(cell.r * instance.cols + cell.c);
    }
    return s;
  }, [activeRayCells, instance.cols]);

  const rayCapsule = useMemo(() => {
    if (activeRayCells.length === 0) return null;
    const first = activeRayCells[0];
    const last = activeRayCells[activeRayCells.length - 1];
    return computeCapsule(first.r, first.c, last.r, last.c, 74);
  }, [activeRayCells]);

  // Liste des mots à entourer dans la grille (trouvés, ou tous si showSolution)
  const circledWords: MotsMelesWord[] = useMemo(() => {
    if (showSolution) return instance.words;
    return instance.words.filter((w) => foundSet.has(w.id));
  }, [instance.words, foundSet, showSolution]);

  const solvedCount = safeState.foundIds.length;
  const totalWords = instance.words.length;
  const isDense = instance.cols >= 15;

  return (
    <div className="mm-container">
      <div className="mm-main">
        <div
          className={`mm-board-shell ${isDense ? 'mm-dense' : ''}`}
          style={
            {
              '--mm-cols': instance.cols,
              '--mm-rows': instance.rows,
            } as React.CSSProperties
          }
        >
          <div
            ref={boardRef}
            className="mm-board"
            role="grid"
            aria-label={`Grille de mots mêlés ${instance.rows} par ${instance.cols}`}
            onPointerMove={handleBoardPointerMove}
          >
            {/* Couche SVG pour entourer les mots trouvés et surligner le rayon directionnel */}
            <svg
              className="mm-overlay"
              viewBox={`0 0 ${instance.cols * 100} ${instance.rows * 100}`}
              aria-hidden="true"
            >
              {circledWords.map((w) => {
                const palette = wordPalette[w.colorIndex % wordPalette.length];
                const endR = w.row + w.dr * (w.length - 1);
                const endC = w.col + w.dc * (w.length - 1);
                const cap = computeCapsule(w.row, w.col, endR, endC, 70);
                const isRevealedOnly = showSolution && !foundSet.has(w.id);
                return (
                  <g
                    key={w.id}
                    data-circled-word={w.id}
                    transform={`translate(${cap.cx} ${cap.cy}) rotate(${cap.angleDeg})`}
                  >
                    <rect
                      x={-cap.width / 2}
                      y={-cap.height / 2}
                      width={cap.width}
                      height={cap.height}
                      rx={cap.height / 2}
                      ry={cap.height / 2}
                      fill={palette.fill}
                      stroke={palette.stroke}
                      strokeWidth={isRevealedOnly ? 5 : 6.5}
                      strokeDasharray={isRevealedOnly ? '14 8' : undefined}
                    />
                  </g>
                );
              })}

              {rayCapsule && anchor && (
                <g
                  data-testid="mm-active-ray"
                  transform={`translate(${rayCapsule.cx} ${rayCapsule.cy}) rotate(${rayCapsule.angleDeg})`}
                >
                  <rect
                    x={-rayCapsule.width / 2}
                    y={-rayCapsule.height / 2}
                    width={rayCapsule.width}
                    height={rayCapsule.height}
                    rx={rayCapsule.height / 2}
                    ry={rayCapsule.height / 2}
                    fill="var(--nm-primary-alpha-16)"
                    stroke="var(--nm-primary)"
                    strokeWidth={7}
                    strokeDasharray="16 8"
                  />
                </g>
              )}

              {anchor && (
                <circle
                  cx={(anchor.c + 0.5) * 100}
                  cy={(anchor.r + 0.5) * 100}
                  r={40}
                  fill="var(--nm-primary-alpha-16)"
                  stroke="var(--nm-primary)"
                  strokeWidth={7}
                />
              )}
            </svg>

            {/* Cellules lettres */}
            {instance.grid.map((letter, idx) => {
              const r = Math.floor(idx / instance.cols);
              const c = idx % instance.cols;
              const isCursor = cursor.r === r && cursor.c === c && !readOnly && !showSolution;
              const isAnchor = anchor?.r === r && anchor?.c === c;
              const isInRay = activeRaySet.has(idx);

              return (
                <div
                  key={idx}
                  role="gridcell"
                  data-row={r}
                  data-col={c}
                  data-cursor={isCursor ? 'true' : undefined}
                  data-anchor={isAnchor ? 'true' : undefined}
                  data-in-ray={isInRay ? 'true' : undefined}
                  className={[
                    'mm-cell',
                    isCursor ? 'mm-cell-cursor' : '',
                    isAnchor ? 'mm-cell-anchor' : '',
                    isInRay ? 'mm-cell-ray' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onPointerDown={(e) => handleCellPointerDown(r, c, e)}
                  onPointerEnter={() => handleCellPointerEnter(r, c)}
                >
                  <span className="mm-letter">{letter}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bandeau d'état clavier / souris */}
        <div className="mm-status-bar" aria-live="polite">
          {anchor ? (
            <span className="mm-status-active">
              {selectionSource === 'keyboard' ? (
                <>
                  Première lettre fixée · Direction :{' '}
                  <strong>{direction ? directionLabel(direction) : 'choisir avec les flèches'}</strong>
                  {' · '}
                  <kbd>Espace</kbd> valider · <kbd>Échap</kbd> annuler
                </>
              ) : (
                <>
                  Glissez pour choisir la direction{' '}
                  {direction ? <strong>({directionLabel(direction)})</strong> : null} puis relâchez
                </>
              )}
            </span>
          ) : feedback ? (
            <span className={`mm-feedback mm-feedback-${feedback.kind}`}>{feedback.text}</span>
          ) : (
            <span className="mm-status-hint">
              Clavier : flèches pour se déplacer, <kbd>Espace</kbd> pour choisir la 1re lettre puis les flèches pour la direction, <kbd>Espace</kbd> pour valider. Souris : cliquez-glissez.
            </span>
          )}
        </div>
      </div>

      {/* Panneau latéral : liste des mots à trouver */}
      <aside className="mm-words-panel" aria-label="Mots à trouver">
        <div className="mm-panel-header">
          <div className="mm-theme-badge">{instance.themeLabel}</div>
          <div className="mm-progress" data-testid="mm-progress">
            <strong>{solvedCount}</strong> / {totalWords} mots
          </div>
        </div>

        <ul className="mm-word-list">
          {instance.words.map((w) => {
            const isFound = foundSet.has(w.id);
            const palette = wordPalette[w.colorIndex % wordPalette.length];
            return (
              <li
                key={w.id}
                data-word-id={w.id}
                data-found={isFound ? 'true' : 'false'}
                className={`mm-word-item ${isFound ? 'mm-word-found' : ''}`}
              >
                <span
                  className="mm-word-dot"
                  style={{
                    backgroundColor: isFound || showSolution ? palette.dot : 'transparent',
                    borderColor: isFound || showSolution ? palette.dot : 'var(--nm-border)',
                  }}
                />
                <span className="mm-word-text">{w.display}</span>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
};
