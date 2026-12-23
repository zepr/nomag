import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isEditableKeyboardTarget, type GameViewProps } from '@nomag/lib';
import {
  evaluateSlitherlink,
  getCellEdgeIndices,
  hEdgeIndex,
  normalizeSlitherlinkPlayState,
  vEdgeIndex,
  type SlitherlinkEdgeState,
  type SlitherlinkInstance,
  type SlitherlinkPlayState,
} from '../engine/slitherlinkEngine';
import './slitherlink.css';

const CELL_PX = 52;
const PAD_PX = 28;

export const SlitherlinkView: React.FC<GameViewProps<SlitherlinkInstance, SlitherlinkPlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const safeState = useMemo(
    () => normalizeSlitherlinkPlayState(instance, playState),
    [instance, playState]
  );

  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [spaceHeld, setSpaceHeld] = useState<boolean>(false);
  const spaceHeldRef = useRef<boolean>(false);

  // Recaler la sélection si la taille de grille change (changement de difficulté)
  useEffect(() => {
    setSelected((prev) => ({
      r: Math.min(prev.r, instance.rows - 1),
      c: Math.min(prev.c, instance.cols - 1),
    }));
  }, [instance.rows, instance.cols]);

  const activeEdges: readonly SlitherlinkEdgeState[] = useMemo(
    () => (showSolution ? instance.solutionEdges : safeState.edges),
    [showSolution, instance.solutionEdges, safeState.edges]
  );

  const evaluation = useMemo(
    () => evaluateSlitherlink(instance, activeEdges),
    [instance, activeEdges]
  );

  const toggleFence = useCallback(
    (edgeIdx: number) => {
      if (readOnly) return;
      const cur = safeState.edges[edgeIdx] ?? 0;
      const nextVal: SlitherlinkEdgeState = cur === 1 ? 0 : 1;
      const nextEdges = [...safeState.edges];
      nextEdges[edgeIdx] = nextVal;
      const hist = [...(safeState.history ?? []).slice(-60), [...safeState.edges]];
      onChangePlayState({ edges: nextEdges, history: hist });
    },
    [readOnly, safeState, onChangePlayState]
  );

  const toggleCrossMark = useCallback(
    (edgeIdx: number) => {
      if (readOnly) return;
      const cur = safeState.edges[edgeIdx] ?? 0;
      const nextVal: SlitherlinkEdgeState = cur === -1 ? 0 : -1;
      const nextEdges = [...safeState.edges];
      nextEdges[edgeIdx] = nextVal;
      const hist = [...(safeState.history ?? []).slice(-60), [...safeState.edges]];
      onChangePlayState({ edges: nextEdges, history: hist });
    },
    [readOnly, safeState, onChangePlayState]
  );

  const handleUndo = useCallback(() => {
    if (readOnly) return;
    const hist = safeState.history ?? [];
    if (hist.length === 0) return;
    const previous = hist[hist.length - 1];
    onChangePlayState({ edges: previous, history: hist.slice(0, -1) });
  }, [readOnly, safeState.history, onChangePlayState]);

  // Pilotage clavier :
  // - Flèches seules : déplacement de cellule en cellule sur la grille
  // - Espace maintenu + flèche : active ou retire la barrière correspondante de la cellule sélectionnée
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (!spaceHeldRef.current) {
          spaceHeldRef.current = true;
          setSpaceHeld(true);
        }
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        if (spaceHeldRef.current) {
          if (readOnly) return;
          const cellEdges = getCellEdgeIndices(selected.r, selected.c, instance.rows, instance.cols);
          if (e.key === 'ArrowUp') toggleFence(cellEdges.top);
          else if (e.key === 'ArrowDown') toggleFence(cellEdges.bottom);
          else if (e.key === 'ArrowLeft') toggleFence(cellEdges.left);
          else if (e.key === 'ArrowRight') toggleFence(cellEdges.right);
        } else {
          setSelected((prev) => {
            if (e.key === 'ArrowUp') return { r: Math.max(0, prev.r - 1), c: prev.c };
            if (e.key === 'ArrowDown') return { r: Math.min(instance.rows - 1, prev.r + 1), c: prev.c };
            if (e.key === 'ArrowLeft') return { r: prev.r, c: Math.max(0, prev.c - 1) };
            return { r: prev.r, c: Math.min(instance.cols - 1, prev.c + 1) };
          });
        }
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.key === ' ' || e.code === 'Space') {
        spaceHeldRef.current = false;
        setSpaceHeld(false);
      }
    }

    function onBlur() {
      spaceHeldRef.current = false;
      setSpaceHeld(false);
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [selected, instance.rows, instance.cols, readOnly, toggleFence, handleUndo]);

  const widthPx = PAD_PX * 2 + instance.cols * CELL_PX;
  const heightPx = PAD_PX * 2 + instance.rows * CELL_PX;

  const dotX = (c: number) => PAD_PX + c * CELL_PX;
  const dotY = (r: number) => PAD_PX + r * CELL_PX;

  const selectedCellEdges = useMemo(() => {
    const e = getCellEdgeIndices(selected.r, selected.c, instance.rows, instance.cols);
    return new Set([e.top, e.bottom, e.left, e.right]);
  }, [selected.r, selected.c, instance.rows, instance.cols]);

  const multipleLoopsWarning =
    !showSolution &&
    evaluation.allCluesSatisfied &&
    evaluation.badVertices.size === 0 &&
    !evaluation.hasOpenEnds &&
    evaluation.loopCount > 1;

  return (
    <div className="sl-wrapper">
      <div className="sl-status-bar">
        <div className="sl-mode-info">
          <span className={`sl-mode-pill ${spaceHeld ? 'is-fence' : ''}`}>
            {spaceHeld
              ? 'Mode barrière actif (Espace maintenu + flèche)'
              : 'Déplacement clavier : flèches • Barrière : maintenir Espace + flèche'}
          </span>
          <span className="sl-mouse-hint">
            Souris : clic sur une barrière (clic droit : croix ×)
          </span>
        </div>
        <button
          type="button"
          className="nomag-btn nomag-btn-ghost nomag-btn-sm"
          onClick={handleUndo}
          disabled={readOnly || (safeState.history?.length ?? 0) === 0}
        >
          Annuler (Ctrl+Z)
        </button>
      </div>

      {multipleLoopsWarning && (
        <div className="sl-warning" role="alert">
          Tous les indices sont respectés, mais vos barrières forment {evaluation.loopCount} boucles séparées : une seule boucle continue est autorisée !
        </div>
      )}

      <div className="sl-board-wrap">
        <svg
          className="sl-svg"
          viewBox={`0 0 ${widthPx} ${heightPx}`}
          role="img"
          aria-label={`Grille de Slitherlink ${instance.rows}×${instance.cols}`}
        >
          {/* 1. Cases (sélection clavier + chiffres indices) */}
          <g className="sl-cells">
            {Array.from({ length: instance.rows }, (_, r) =>
              Array.from({ length: instance.cols }, (_, c) => {
                const ci = r * instance.cols + c;
                const clue = instance.clues[ci];
                const isSelected = !readOnly && selected.r === r && selected.c === c;
                const isOver = evaluation.overfilledCells.has(ci);
                const isSatisfied = evaluation.satisfiedCells.has(ci);

                return (
                  <g
                    key={`cell-${r}-${c}`}
                    data-testid={`sl-cell-${r}-${c}`}
                    className={`sl-cell-group ${isSelected ? 'is-selected' : ''} ${isSelected && spaceHeld ? 'is-fence-mode' : ''}`}
                    onClick={() => !readOnly && setSelected({ r, c })}
                  >
                    <rect
                      x={dotX(c) + 4}
                      y={dotY(r) + 4}
                      width={CELL_PX - 8}
                      height={CELL_PX - 8}
                      rx={6}
                      className={[
                        'sl-cell-bg',
                        !isOver && isSatisfied ? 'is-satisfied' : '',
                        isSelected ? 'is-selected' : '',
                        isSelected && spaceHeld ? 'is-fence-mode' : '',
                        isOver ? 'is-over' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    />
                    {clue >= 0 && (
                      <text
                        x={dotX(c) + CELL_PX / 2}
                        y={dotY(r) + CELL_PX / 2 + 8}
                        textAnchor="middle"
                        className={[
                          'sl-clue-text',
                          isOver ? 'is-over' : isSatisfied ? 'is-satisfied' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {clue}
                      </text>
                    )}
                  </g>
                );
              })
            )}
          </g>

          {/* 2. Arêtes horizontales (guide + barrière active + zone cliquable) */}
          <g className="sl-edges-h">
            {Array.from({ length: instance.rows + 1 }, (_, r) =>
              Array.from({ length: instance.cols }, (_, c) => {
                const ei = hEdgeIndex(r, c, instance.cols);
                const val = activeEdges[ei] ?? 0;
                const x1 = dotX(c);
                const y1 = dotY(r);
                const x2 = dotX(c + 1);
                const mx = (x1 + x2) / 2;
                const isArmed = !readOnly && spaceHeld && selectedCellEdges.has(ei);

                return (
                  <g
                    key={`h-${r}-${c}`}
                    data-testid={`sl-edge-h-${r}-${c}`}
                    data-edge-state={val}
                    className={`sl-edge-group ${!readOnly ? 'is-interactive' : ''} ${isArmed ? 'is-armed' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFence(ei);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleCrossMark(ei);
                    }}
                  >
                    <line x1={x1} y1={y1} x2={x2} y2={y1} className="sl-edge-guide" />
                    {isArmed && (
                      <line x1={x1 + 5} y1={y1} x2={x2 - 5} y2={y1} className="sl-edge-armed-halo" />
                    )}
                    {val === 1 && (
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y1}
                        className={`sl-edge-fence ${showSolution ? 'is-solution' : ''}`}
                      />
                    )}
                    {val === -1 && !showSolution && (
                      <g className="sl-edge-cross" pointerEvents="none">
                        <line x1={mx - 4.5} y1={y1 - 4.5} x2={mx + 4.5} y2={y1 + 4.5} />
                        <line x1={mx + 4.5} y1={y1 - 4.5} x2={mx - 4.5} y2={y1 + 4.5} />
                      </g>
                    )}
                    <line
                      x1={x1 + 6}
                      y1={y1}
                      x2={x2 - 6}
                      y2={y1}
                      className="sl-edge-hit"
                      role="button"
                      aria-label={`Barrière horizontale ligne ${r + 1} colonne ${c + 1}`}
                      aria-pressed={val === 1}
                    />
                  </g>
                );
              })
            )}
          </g>

          {/* 3. Arêtes verticales (guide + barrière active + zone cliquable) */}
          <g className="sl-edges-v">
            {Array.from({ length: instance.rows }, (_, r) =>
              Array.from({ length: instance.cols + 1 }, (_, c) => {
                const ei = vEdgeIndex(r, c, instance.rows, instance.cols);
                const val = activeEdges[ei] ?? 0;
                const x1 = dotX(c);
                const y1 = dotY(r);
                const y2 = dotY(r + 1);
                const my = (y1 + y2) / 2;
                const isArmed = !readOnly && spaceHeld && selectedCellEdges.has(ei);

                return (
                  <g
                    key={`v-${r}-${c}`}
                    data-testid={`sl-edge-v-${r}-${c}`}
                    data-edge-state={val}
                    className={`sl-edge-group ${!readOnly ? 'is-interactive' : ''} ${isArmed ? 'is-armed' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFence(ei);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleCrossMark(ei);
                    }}
                  >
                    <line x1={x1} y1={y1} x2={x1} y2={y2} className="sl-edge-guide" />
                    {isArmed && (
                      <line x1={x1} y1={y1 + 5} x2={x1} y2={y2 - 5} className="sl-edge-armed-halo" />
                    )}
                    {val === 1 && (
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x1}
                        y2={y2}
                        className={`sl-edge-fence ${showSolution ? 'is-solution' : ''}`}
                      />
                    )}
                    {val === -1 && !showSolution && (
                      <g className="sl-edge-cross" pointerEvents="none">
                        <line x1={x1 - 4.5} y1={my - 4.5} x2={x1 + 4.5} y2={my + 4.5} />
                        <line x1={x1 + 4.5} y1={my - 4.5} x2={x1 - 4.5} y2={my + 4.5} />
                      </g>
                    )}
                    <line
                      x1={x1}
                      y1={y1 + 6}
                      x2={x1}
                      y2={y2 - 6}
                      className="sl-edge-hit"
                      role="button"
                      aria-label={`Barrière verticale ligne ${r + 1} colonne ${c + 1}`}
                      aria-pressed={val === 1}
                    />
                  </g>
                );
              })
            )}
          </g>

          {/* 4. Sommets (points d'ancrage) */}
          <g className="sl-dots" pointerEvents="none">
            {Array.from({ length: instance.rows + 1 }, (_, r) =>
              Array.from({ length: instance.cols + 1 }, (_, c) => {
                const vIdx = r * (instance.cols + 1) + c;
                const isBad = evaluation.badVertices.has(vIdx);
                return (
                  <g key={`dot-${r}-${c}`}>
                    {isBad && (
                      <circle cx={dotX(c)} cy={dotY(r)} r={9} className="sl-dot-error-halo" />
                    )}
                    <circle
                      cx={dotX(c)}
                      cy={dotY(r)}
                      r={4.2}
                      className={`sl-dot ${isBad ? 'is-error' : ''}`}
                    />
                  </g>
                );
              })
            )}
          </g>
        </svg>
      </div>
    </div>
  );
};
