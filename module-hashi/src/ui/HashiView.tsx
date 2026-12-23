import React, { useMemo } from 'react';
import type { GameViewProps } from '@nomag/lib';
import {
  computeIslandBridgeCounts,
  isEdgeBlockedByCrossing,
  isHashiConnected,
  type HashiInstance,
  type HashiPlayState,
  type HashiPotentialEdge,
} from '../engine/hashiEngine';
import './hashi.css';

const CELL_PX = 58;
const PAD_PX = 42;
const ISLAND_R = 20;

export const HashiView: React.FC<GameViewProps<HashiInstance, HashiPlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const activeBridges: Record<string, 0 | 1 | 2> = useMemo(() => {
    if (!showSolution) return playState.bridges;
    const sol: Record<string, 0 | 1 | 2> = {};
    for (const e of instance.potentialEdges) {
      sol[e.id] = instance.solution[e.id] ?? 0;
    }
    return sol;
  }, [showSolution, playState.bridges, instance]);

  const counts = useMemo(
    () => computeIslandBridgeCounts(instance, activeBridges),
    [instance, activeBridges]
  );

  const allCountsMatched = useMemo(
    () => instance.islands.every((isl, idx) => counts[idx] === isl.target),
    [instance.islands, counts]
  );

  const connected = useMemo(
    () => isHashiConnected(instance.islands, instance.potentialEdges, activeBridges),
    [instance, activeBridges]
  );

  const widthPx = PAD_PX * 2 + (instance.cols - 1) * CELL_PX;
  const heightPx = PAD_PX * 2 + (instance.rows - 1) * CELL_PX;

  const coordX = (col: number) => PAD_PX + col * CELL_PX;
  const coordY = (row: number) => PAD_PX + row * CELL_PX;

  function cycleEdge(edge: HashiPotentialEdge, reverse = false) {
    if (readOnly) return;
    if (isEdgeBlockedByCrossing(edge, instance, playState.bridges)) return;
    const cur = playState.bridges[edge.id] ?? 0;
    const next: 0 | 1 | 2 = reverse
      ? cur === 0
        ? 2
        : ((cur - 1) as 0 | 1)
      : (((cur + 1) % 3) as 0 | 1 | 2);

    onChangePlayState({
      bridges: {
        ...playState.bridges,
        [edge.id]: next,
      },
    });
  }

  return (
    <div className="hashi-wrapper">
      <div className="hashi-legend">
        <span>
          Cliquez sur une <strong>flèche cardinale</strong> ou sur le <strong>couloir entre deux îles</strong> : cycle{' '}
          <code>0 → 1 → 2 → 0</code> ponts (clic droit pour retirer).
        </span>
      </div>

      {allCountsMatched && !connected && !showSolution && (
        <div className="hashi-warning" role="alert">
          Toutes les îles ont le bon nombre de ponts, mais elles ne forment pas encore un seul réseau continu !
        </div>
      )}

      <svg
        className="hashi-svg"
        viewBox={`0 0 ${widthPx} ${heightPx}`}
        role="img"
        aria-label="Grille de Hashi"
      >
        {/* Points de grille discrets */}
        {Array.from({ length: instance.rows }, (_, r) =>
          Array.from({ length: instance.cols }, (_, c) => (
            <circle
              key={`dot-${r}-${c}`}
              cx={coordX(c)}
              cy={coordY(r)}
              r={1.6}
              className="hashi-dot"
            />
          ))
        )}

        {/* Couloirs cliquables + Ponts tracés */}
        {instance.potentialEdges.map((edge) => {
          const ia = instance.islands[edge.a];
          const ib = instance.islands[edge.b];
          const x1 = coordX(ia.col);
          const y1 = coordY(ia.row);
          const x2 = coordX(ib.col);
          const y2 = coordY(ib.row);
          const count = activeBridges[edge.id] ?? 0;
          const blocked = !showSolution && isEdgeBlockedByCrossing(edge, instance, activeBridges);

          return (
            <g key={edge.id} className={`hashi-edge-group ${blocked ? 'is-blocked' : ''}`}>
              {/* Zone de clic généreuse sur le corridor entre les 2 îles */}
              {!readOnly && !blocked && (
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="transparent"
                  strokeWidth={22}
                  className="hashi-corridor-hit"
                  onClick={() => cycleEdge(edge, false)}
                  onContextMenu={(ev) => {
                    ev.preventDefault();
                    cycleEdge(edge, true);
                  }}
                />
              )}

              {count === 1 && (
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className="hashi-bridge-line"
                  pointerEvents="none"
                />
              )}
              {count === 2 && edge.orientation === 'h' && (
                <>
                  <line
                    x1={x1}
                    y1={y1 - 4.5}
                    x2={x2}
                    y2={y2 - 4.5}
                    className="hashi-bridge-line"
                    pointerEvents="none"
                  />
                  <line
                    x1={x1}
                    y1={y1 + 4.5}
                    x2={x2}
                    y2={y2 + 4.5}
                    className="hashi-bridge-line"
                    pointerEvents="none"
                  />
                </>
              )}
              {count === 2 && edge.orientation === 'v' && (
                <>
                  <line
                    x1={x1 - 4.5}
                    y1={y1}
                    x2={x2 - 4.5}
                    y2={y2}
                    className="hashi-bridge-line"
                    pointerEvents="none"
                  />
                  <line
                    x1={x1 + 4.5}
                    y1={y1}
                    x2={x2 + 4.5}
                    y2={y2}
                    className="hashi-bridge-line"
                    pointerEvents="none"
                  />
                </>
              )}
            </g>
          );
        })}

        {/* Flèches cardinales cliquables autour des îles */}
        {!readOnly &&
          instance.potentialEdges.map((edge) => {
            const blocked = isEdgeBlockedByCrossing(edge, instance, activeBridges);
            if (blocked) return null;
            const ia = instance.islands[edge.a];
            const ib = instance.islands[edge.b];
            const count = activeBridges[edge.id] ?? 0;

            const renderArrow = (from: typeof ia, to: typeof ib, keySuffix: string) => {
              const dx = Math.sign(to.col - from.col);
              const dy = Math.sign(to.row - from.row);
              const cx = coordX(from.col) + dx * (ISLAND_R + 8.5);
              const cy = coordY(from.row) + dy * (ISLAND_R + 8.5);
              const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

              return (
                <g
                  key={`arrow-${edge.id}-${keySuffix}`}
                  transform={`translate(${cx}, ${cy}) rotate(${angle})`}
                  className={`hashi-arrow ${count > 0 ? 'has-bridge' : ''}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Pont entre île ${ia.id + 1} et île ${ib.id + 1} (${count} ponts)`}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    cycleEdge(edge, false);
                  }}
                  onContextMenu={(ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    cycleEdge(edge, true);
                  }}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      cycleEdge(edge, false);
                    }
                  }}
                >
                  <circle cx={0} cy={0} r={9} fill="transparent" />
                  <polygon points="-4,-5 5,0 -4,5" />
                </g>
              );
            };

            return (
              <React.Fragment key={`arrows-${edge.id}`}>
                {renderArrow(ia, ib, 'a')}
                {renderArrow(ib, ia, 'b')}
              </React.Fragment>
            );
          })}

        {/* Cercles des îles (nombre à créer + nombre créés) */}
        {instance.islands.map((isl, idx) => {
          const cx = coordX(isl.col);
          const cy = coordY(isl.row);
          const created = counts[idx];
          const statusClass =
            created === isl.target
              ? 'is-complete'
              : created > isl.target
                ? 'is-over'
                : 'is-pending';

          return (
            <g key={`isl-${isl.id}`} className={`hashi-island ${statusClass}`}>
              <circle cx={cx} cy={cy} r={ISLAND_R} className="hashi-island-circle" />
              <text x={cx} y={cy - 2} textAnchor="middle" dominantBaseline="central" className="hashi-island-target">
                {isl.target}
              </text>
              <text x={cx} y={cy + 11.5} textAnchor="middle" dominantBaseline="central" className="hashi-island-created">
                {created}/{isl.target}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
