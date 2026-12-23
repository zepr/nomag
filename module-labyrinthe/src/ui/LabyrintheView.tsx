import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { isEditableKeyboardTarget, type GameViewProps } from '@nomag/lib';
import {
  advanceLabyrinthePath,
  computeDirectionBindings,
  createInitialLabyrinthePlayState,
  getTemplateById,
  isLabyrintheSolved,
  normalizePlayState,
  popLabyrintheStep,
  type CardinalDirection,
  type DirectionBinding,
  type LabyrintheInstance,
  type LabyrinthePlayState,
} from '../engine/labyrintheEngine';
import type { MazeDecorShape, Point2D } from '../types/template';
import './labyrinthe.css';

function toSvgPoints(pts: readonly Point2D[]): string {
  return pts.map(([x, y]) => `${x},${y}`).join(' ');
}

function renderDecorElement(shape: MazeDecorShape, key: string): React.ReactNode {
  if (shape.kind === 'rect') {
    return (
      <rect
        key={key}
        x={shape.x}
        y={shape.y}
        width={shape.w}
        height={shape.h}
        fill={shape.fill ?? 'none'}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth}
        opacity={shape.opacity}
      />
    );
  }
  if (shape.kind === 'circle') {
    return (
      <circle
        key={key}
        cx={shape.cx}
        cy={shape.cy}
        r={shape.r}
        fill={shape.fill ?? 'none'}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth}
        opacity={shape.opacity}
      />
    );
  }
  if (shape.kind === 'polygon') {
    return (
      <polygon
        key={key}
        points={toSvgPoints(shape.pts)}
        fill={shape.fill ?? 'none'}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth}
        opacity={shape.opacity}
      />
    );
  }
  return (
    <polyline
      key={key}
      points={toSvgPoints(shape.pts)}
      fill="none"
      stroke={shape.stroke}
      strokeWidth={shape.strokeWidth ?? 4}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={shape.opacity}
    />
  );
}

export const LabyrintheView: React.FC<GameViewProps<LabyrintheInstance, LabyrinthePlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const template = useMemo(() => getTemplateById(instance.templateId), [instance.templateId]);
  const safeState = useMemo(() => normalizePlayState(instance, playState), [instance, playState]);
  const solved = useMemo(() => isLabyrintheSolved(instance, safeState), [instance, safeState]);

  const openEdgeSet = useMemo(() => new Set(instance.openEdgeIndices), [instance.openEdgeIndices]);
  const pathSet = useMemo(() => new Set(safeState.path), [safeState.path]);
  const currentCellId = safeState.path[safeState.path.length - 1];

  const bindings = useMemo(
    () => (readOnly ? [] : computeDirectionBindings(instance, safeState)),
    [instance, safeState, readOnly]
  );

  const bindingByCell = useMemo(() => {
    const m = new Map<number, DirectionBinding>();
    for (const b of bindings) m.set(b.cellId, b);
    return m;
  }, [bindings]);

  const bindingByDir = useMemo(() => {
    const m = new Map<CardinalDirection, DirectionBinding>();
    for (const b of bindings) m.set(b.direction, b);
    return m;
  }, [bindings]);

  const isDraggingRef = useRef(false);

  const handleStepTo = useCallback(
    (cellId: number) => {
      if (readOnly) return;
      const next = advanceLabyrinthePath(instance, safeState, cellId);
      if (next !== safeState) {
        onChangePlayState(next);
      }
    },
    [instance, safeState, onChangePlayState, readOnly]
  );

  const handleUndoStep = useCallback(() => {
    if (readOnly) return;
    const next = popLabyrintheStep(instance, safeState);
    if (next !== safeState) {
      onChangePlayState(next);
    }
  }, [instance, safeState, onChangePlayState, readOnly]);

  const handleReset = useCallback(() => {
    if (readOnly) return;
    onChangePlayState(createInitialLabyrinthePlayState(instance));
  }, [instance, onChangePlayState, readOnly]);

  // Pilotage au clavier : flèches directionnelles correspondant aux repères affichés
  // sur les cases suivantes + Retour arrière / Suppr pour effacer la dernière case.
  useEffect(() => {
    if (readOnly) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleUndoStep();
        return;
      }

      const match = bindings.find((b) => b.key === e.key);
      if (match) {
        e.preventDefault();
        handleStepTo(match.cellId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bindings, handleStepTo, handleUndoStep, readOnly]);

  useEffect(() => {
    const stopDrag = () => {
      isDraggingRef.current = false;
    };
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, []);

  const fills = [
    template.palette.cellFill,
    template.palette.cellAltFill,
    template.palette.cellThirdFill,
  ];

  const wallWidth =
    instance.difficulty === 1 ? 8 : instance.difficulty === 2 ? 6.8 : instance.difficulty === 3 ? 5.6 : 4.2;
  const arrowBadgeR =
    instance.difficulty === 1 ? 22 : instance.difficulty === 2 ? 18 : instance.difficulty === 3 ? 14.5 : 11.5;
  const arrowFontSize =
    instance.difficulty === 1 ? 25 : instance.difficulty === 2 ? 21 : instance.difficulty === 3 ? 17 : 13.5;

  const playerTrailPts: Point2D[] = useMemo(() => {
    const pts: Point2D[] = [template.entryMarker];
    for (const cid of safeState.path) {
      const c = template.cells[cid];
      if (c) pts.push([c.cx, c.cy]);
    }
    if (solved && !template.exitAtCenter) {
      pts.push(template.exitMarker);
    }
    return pts;
  }, [safeState.path, template, solved]);

  const solutionTrailPts: Point2D[] = useMemo(() => {
    const pts: Point2D[] = [template.entryMarker];
    for (const cid of instance.solutionPath) {
      const c = template.cells[cid];
      if (c) pts.push([c.cx, c.cy]);
    }
    if (!template.exitAtCenter) {
      pts.push(template.exitMarker);
    }
    return pts;
  }, [instance.solutionPath, template]);

  const currentCell = template.cells[currentCellId];

  const renderDirPadButton = (dir: CardinalDirection, arrow: string, label: string) => {
    const b = bindingByDir.get(dir);
    return (
      <button
        type="button"
        className={`laby-dpad-btn ${b ? (b.isBacktrack ? 'is-back' : 'is-forward') : 'is-disabled'}`}
        disabled={readOnly || !b}
        onClick={() => b && handleStepTo(b.cellId)}
        aria-label={b ? `${label}${b.isBacktrack ? ' (retour arrière)' : ''}` : `${label} (mur)`}
        title={b ? `${label}${b.isBacktrack ? ' — effacer la dernière case' : ''}` : 'Passage bloqué'}
      >
        <span aria-hidden="true">{arrow}</span>
      </button>
    );
  };

  return (
    <div className="laby-workspace">
      <div className="laby-board-wrap">
        <svg
          className="laby-svg"
          viewBox={`0 0 ${template.viewBox} ${template.viewBox}`}
          role="img"
          aria-label={`Labyrinthe ${template.title} (${template.familyLabel})`}
        >
          {/* 1. Décors colorés d'arrière-plan */}
          <g className="laby-decor-back">
            {template.decorBack.map((shape, i) => renderDecorElement(shape, `db-${i}`))}
          </g>

          {/* 2. Cellules prédécoupées interactives */}
          <g className="laby-cells">
            {template.cells.map((cell) => {
              const inPath = pathSet.has(cell.id);
              const isCurrent = cell.id === currentCellId;
              const binding = bindingByCell.get(cell.id);
              const canClick = !readOnly && (Boolean(binding) || inPath);

              return (
                <polygon
                  key={cell.id}
                  data-cell-id={cell.id}
                  points={toSvgPoints(cell.pts)}
                  fill={fills[cell.tint] ?? fills[0]}
                  stroke={template.palette.wallColor}
                  strokeOpacity={0.14}
                  strokeWidth={1.2}
                  className={[
                    'laby-cell',
                    canClick ? 'is-clickable' : '',
                    binding && !binding.isBacktrack ? 'is-next' : '',
                    inPath ? 'is-visited' : '',
                    isCurrent ? 'is-current' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onPointerDown={(e) => {
                    if (readOnly) return;
                    if (binding || inPath) {
                      e.preventDefault();
                      isDraggingRef.current = true;
                      handleStepTo(cell.id);
                    }
                  }}
                  onPointerEnter={() => {
                    if (!isDraggingRef.current || readOnly) return;
                    if (binding) {
                      handleStepTo(cell.id);
                    }
                  }}
                />
              );
            })}
          </g>

          {/* Surbrillance douce des cases déjà parcourues */}
          <g className="laby-visited-overlay" pointerEvents="none">
            {safeState.path.map((cid) => {
              const cell = template.cells[cid];
              if (!cell) return null;
              return (
                <polygon
                  key={`vis-${cid}`}
                  points={toSvgPoints(cell.pts)}
                  fill={template.palette.pathColor}
                  fillOpacity={cid === currentCellId ? 0.28 : 0.16}
                />
              );
            })}
          </g>

          {/* 3. Murs fermés + bordures extérieures (hors portes d'entrée et de sortie) */}
          <g className="laby-walls" pointerEvents="none">
            {template.edges.map((edge, idx) =>
              openEdgeSet.has(idx) ? null : (
                <polyline
                  key={`e-${idx}`}
                  points={toSvgPoints(edge.pts)}
                  fill="none"
                  stroke={template.palette.wallColor}
                  strokeWidth={wallWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )
            )}
            {template.outerWalls.map((wall, idx) =>
              wall.gate ? null : (
                <polyline
                  key={`ow-${idx}`}
                  points={toSvgPoints(wall.pts)}
                  fill="none"
                  stroke={template.palette.wallColor}
                  strokeWidth={wallWidth * 1.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )
            )}
          </g>

          {/* 4. Décors d'avant-plan */}
          <g className="laby-decor-front" pointerEvents="none">
            {template.decorFront.map((shape, i) => renderDecorElement(shape, `df-${i}`))}
          </g>

          {/* 5. Solution complète si activée */}
          {showSolution && (
            <g className="laby-solution" pointerEvents="none">
              <polyline
                points={toSvgPoints(solutionTrailPts)}
                fill="none"
                stroke="var(--nm-surface)"
                strokeWidth={14}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.85}
              />
              <polyline
                points={toSvgPoints(solutionTrailPts)}
                fill="none"
                stroke="var(--nm-primary)"
                strokeWidth={8}
                strokeDasharray="16 12"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* 6. Tracé du parcours joueur */}
          <g className="laby-player-trail" pointerEvents="none">
            <polyline
              points={toSvgPoints(playerTrailPts)}
              fill="none"
              stroke="var(--nm-surface)"
              strokeWidth={14}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.8}
            />
            <polyline
              points={toSvgPoints(playerTrailPts)}
              fill="none"
              stroke={template.palette.pathColor}
              strokeWidth={8.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {currentCell && (
              <circle
                cx={currentCell.cx}
                cy={currentCell.cy}
                r={arrowBadgeR * 0.62}
                fill={template.palette.pathColor}
                stroke="var(--nm-surface)"
                strokeWidth={4}
              />
            )}
          </g>

          {/* 7. Badges Entrée (D) et Sortie (A) */}
          <g className="laby-gates" pointerEvents="none">
            <circle
              cx={template.entryMarker[0]}
              cy={template.entryMarker[1]}
              r={24}
              fill={template.palette.entryColor}
              stroke="var(--nm-surface)"
              strokeWidth={4}
            />
            <text
              x={template.entryMarker[0]}
              y={template.entryMarker[1] + 8}
              textAnchor="middle"
              fontSize="24"
              fontWeight="800"
              fill="var(--nm-surface)"
            >
              D
            </text>

            <circle
              cx={template.exitMarker[0]}
              cy={template.exitMarker[1]}
              r={24}
              fill={template.palette.exitColor}
              stroke="var(--nm-surface)"
              strokeWidth={4}
            />
            <text
              x={template.exitMarker[0]}
              y={template.exitMarker[1] + 8}
              textAnchor="middle"
              fontSize="24"
              fontWeight="800"
              fill="var(--nm-surface)"
            >
              A
            </text>
          </g>

          {/* 8. Flèches directionnelles sur les cases suivantes (clavier + clic) */}
          {!readOnly && !solved && (
            <g className="laby-direction-markers">
              {bindings.map((b) => {
                const targetCell = template.cells[b.cellId];
                if (!targetCell) return null;
                return (
                  <g
                    key={`dir-${b.cellId}-${b.direction}`}
                    data-testid={`dir-marker-${b.direction}`}
                    data-cell-id={b.cellId}
                    data-backtrack={b.isBacktrack ? 'true' : 'false'}
                    className={`laby-dir-badge ${b.isBacktrack ? 'is-backtrack' : 'is-forward'}`}
                    onClick={() => handleStepTo(b.cellId)}
                  >
                    <circle
                      cx={targetCell.cx}
                      cy={targetCell.cy}
                      r={arrowBadgeR}
                      fill={b.isBacktrack ? 'var(--nm-neutral-alpha-92)' : 'var(--nm-surface)'}
                      stroke={b.isBacktrack ? 'var(--nm-ink)' : template.palette.pathColor}
                      strokeWidth={b.isBacktrack ? 3 : 4}
                      strokeDasharray={b.isBacktrack ? '6 4' : undefined}
                    />
                    <text
                      x={targetCell.cx}
                      y={targetCell.cy + arrowFontSize * 0.34}
                      textAnchor="middle"
                      fontSize={arrowFontSize}
                      fontWeight="900"
                      fill={b.isBacktrack ? 'var(--nm-ink)' : template.palette.pathColor}
                    >
                      {b.arrow}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>

      <aside className="laby-panel" aria-label="Commandes du labyrinthe">
        <div className="laby-theme-card">
          <div className="laby-theme-header">
            <span className="laby-family-badge">{template.familyLabel}</span>
            <span className="laby-cell-count">{template.cells.length} cases</span>
          </div>
          <h3 className="laby-theme-title">{template.title}</h3>
          <p className="laby-theme-sub">{template.theme}</p>
        </div>

        <div className="laby-status-box">
          <div className="laby-stat-row">
            <span>Cases marquées</span>
            <strong>{safeState.path.length}</strong>
          </div>
          <div className="laby-legend">
            <span>
              <i className="laby-dot" style={{ background: template.palette.entryColor }} /> Départ (D)
            </span>
            <span>
              <i className="laby-dot" style={{ background: template.palette.exitColor }} /> Arrivée (A)
            </span>
          </div>
        </div>

        <div className="laby-dpad-block">
          <div className="laby-dpad-title">Déplacement (flèches)</div>
          <div className="laby-dpad-grid" role="group" aria-label="Pavé directionnel">
            <div />
            {renderDirPadButton('up', '↑', 'Aller vers la flèche haut')}
            <div />
            {renderDirPadButton('left', '←', 'Aller vers la flèche gauche')}
            <button
              type="button"
              className="laby-dpad-center"
              disabled={readOnly || safeState.path.length <= 1}
              onClick={handleUndoStep}
              title="Effacer la dernière case (Retour arrière)"
              aria-label="Effacer la dernière case (pavé)"
            >
              ⌫
            </button>
            {renderDirPadButton('right', '→', 'Aller vers la flèche droite')}
            <div />
            {renderDirPadButton('down', '↓', 'Aller vers la flèche bas')}
            <div />
          </div>
        </div>

        <div className="laby-actions">
          <button
            type="button"
            className="laby-action-btn"
            disabled={readOnly || safeState.path.length <= 1}
            onClick={handleUndoStep}
          >
            Effacer la dernière case
          </button>
          <button
            type="button"
            className="laby-action-btn laby-action-secondary"
            disabled={readOnly || safeState.path.length <= 1}
            onClick={handleReset}
          >
            Recommencer
          </button>
        </div>

        <p className="laby-help">
          Cliquez sur la case voisine souhaitée ou appuyez sur la <strong>flèche clavier</strong>{' '}
          indiquée sur la case suivante. <strong>Retour arrière</strong> ou un clic sur la dernière
          case l&apos;efface.
        </p>
      </aside>
    </div>
  );
};
