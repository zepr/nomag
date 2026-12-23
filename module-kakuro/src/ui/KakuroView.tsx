import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DigitKeypad,
  isEditableKeyboardTarget,
  type DigitEntryMode,
  type GameViewProps,
} from '@nomag/lib';
import {
  getKakuroConflicts,
  type KakuroInstance,
  type KakuroPlayState,
  type KakuroRun,
} from '../engine/kakuroEngine';
import './kakuro.css';

type EntryMode = DigitEntryMode;

export const KakuroView: React.FC<GameViewProps<KakuroInstance, KakuroPlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const firstWhite = useMemo(
    () => instance.cells.findIndex((c) => c.type === 'white'),
    [instance.cells]
  );

  const [selected, setSelected] = useState<number>(Math.max(0, firstWhite));
  const [baseMode, setBaseMode] = useState<EntryMode>('normal');
  const [shiftHeld, setShiftHeld] = useState<boolean>(false);

  useEffect(() => {
    setSelected(Math.max(0, firstWhite));
  }, [firstWhite]);

  const effectiveMode: EntryMode = shiftHeld
    ? baseMode === 'normal'
      ? 'candidate'
      : 'normal'
    : baseMode;

  const displayedValues = showSolution ? instance.solution : playState.values;
  const conflicts = useMemo(
    () => (showSolution ? new Set<number>() : getKakuroConflicts(instance, playState.values)),
    [showSolution, instance, playState.values]
  );

  // Associer chaque case blanche à ses blocs H et V
  const cellRuns = useMemo(() => {
    const map = new Map<number, { h?: KakuroRun; v?: KakuroRun }>();
    for (const run of instance.runs) {
      for (const ci of run.cells) {
        const cur = map.get(ci) ?? {};
        if (run.direction === 'H') cur.h = run;
        else cur.v = run;
        map.set(ci, cur);
      }
    }
    return map;
  }, [instance.runs]);

  const activeRuns = cellRuns.get(selected);
  const activeRunCells = useMemo(() => {
    const s = new Set<number>();
    activeRuns?.h?.cells.forEach((ci) => s.add(ci));
    activeRuns?.v?.cells.forEach((ci) => s.add(ci));
    return s;
  }, [activeRuns]);

  const pushHistory = useCallback(
    (nextValues: number[], nextCandidates: number[]) => {
      const prevHist = (playState.history ?? []).slice(-40);
      onChangePlayState({
        values: nextValues,
        candidates: nextCandidates,
        history: [...prevHist, { values: [...playState.values], candidates: [...playState.candidates] }],
      });
    },
    [playState, onChangePlayState]
  );

  const applyDigit = useCallback(
    (digit: number, mode: EntryMode) => {
      if (readOnly) return;
      if (instance.cells[selected]?.type !== 'white') return;

      const nextValues = [...playState.values];
      const nextCandidates = [...playState.candidates];

      if (mode === 'normal') {
        const placing = nextValues[selected] === digit ? 0 : digit;
        nextValues[selected] = placing;
        if (placing !== 0) {
          nextCandidates[selected] = 0;
          // Nettoyer ce candidat dans les autres cases des mêmes blocs H & V
          const bit = 1 << (placing - 1);
          activeRuns?.h?.cells.forEach((ci) => {
            if (ci !== selected) nextCandidates[ci] &= ~bit;
          });
          activeRuns?.v?.cells.forEach((ci) => {
            if (ci !== selected) nextCandidates[ci] &= ~bit;
          });
        }
      } else {
        if (nextValues[selected] !== 0) nextValues[selected] = 0;
        const bit = 1 << (digit - 1);
        nextCandidates[selected] ^= bit;
      }

      pushHistory(nextValues, nextCandidates);
    },
    [readOnly, instance.cells, selected, playState, activeRuns, pushHistory]
  );

  const handleClearCell = useCallback(() => {
    if (readOnly) return;
    if (instance.cells[selected]?.type !== 'white') return;
    if (playState.values[selected] === 0 && playState.candidates[selected] === 0) return;
    const nextValues = [...playState.values];
    const nextCandidates = [...playState.candidates];
    nextValues[selected] = 0;
    nextCandidates[selected] = 0;
    pushHistory(nextValues, nextCandidates);
  }, [readOnly, instance.cells, selected, playState, pushHistory]);

  const handleUndo = useCallback(() => {
    if (readOnly) return;
    const hist = playState.history ?? [];
    if (hist.length === 0) return;
    const prev = hist[hist.length - 1];
    onChangePlayState({
      values: prev.values,
      candidates: prev.candidates,
      history: hist.slice(0, -1),
    });
  }, [readOnly, playState.history, onChangePlayState]);

  const moveSelection = useCallback(
    (dr: number, dc: number) => {
      let r = Math.floor(selected / instance.cols) + dr;
      let c = (selected % instance.cols) + dc;
      while (r >= 0 && r < instance.rows && c >= 0 && c < instance.cols) {
        const idx = r * instance.cols + c;
        if (instance.cells[idx].type === 'white') {
          setSelected(idx);
          return;
        }
        r += dr;
        c += dc;
      }
    },
    [selected, instance]
  );

  // Raccourcis clavier (flèches, 1-9, Espace, Shift temporaire, Effacer, Ctrl+Z)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      if (e.key === 'Shift') {
        setShiftHeld(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        setBaseMode((m) => (m === 'normal' ? 'candidate' : 'normal'));
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveSelection(-1, 0);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveSelection(1, 0);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveSelection(0, -1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveSelection(0, 1);
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleClearCell();
        return;
      }

      let digit = 0;
      if (e.key >= '1' && e.key <= '9') {
        digit = Number(e.key);
      } else if (e.code.startsWith('Digit') || e.code.startsWith('Numpad')) {
        const tail = e.code.replace('Digit', '').replace('Numpad', '');
        if (tail >= '1' && tail <= '9') digit = Number(tail);
      }

      if (digit >= 1 && digit <= 9) {
        e.preventDefault();
        const modeNow: EntryMode = e.shiftKey
          ? baseMode === 'normal'
            ? 'candidate'
            : 'normal'
          : baseMode;
        applyDigit(digit, modeNow);
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.key === 'Shift') setShiftHeld(false);
    }

    function onBlur() {
      setShiftHeld(false);
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [baseMode, applyDigit, handleClearCell, handleUndo, moveSelection]);

  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `repeat(${instance.cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${instance.rows}, minmax(0, 1fr))`,
  };

  return (
    <div className="kakuro-layout">
      {/* Grille Kakuro */}
      <div
        className={`kakuro-grid ${instance.cols >= 12 ? 'is-large' : ''}`}
        style={gridStyle}
        role="grid"
        aria-label="Grille de Kakuro"
      >
        {instance.cells.map((cell, idx) => {
          const r = Math.floor(idx / instance.cols);
          const c = idx % instance.cols;

          if (cell.type === 'wall') {
            const hasClue = cell.across !== undefined || cell.down !== undefined;
            return (
              <div
                key={idx}
                className={`kakuro-wall ${hasClue ? 'has-clue' : ''}`}
                aria-hidden={!hasClue}
              >
                {hasClue && (
                  <>
                    <svg className="kakuro-diag" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                      <line x1="0" y1="0" x2="100" y2="100" />
                    </svg>
                    {cell.across !== undefined && (
                      <span className="kakuro-clue-across" title={`Somme horizontale : ${cell.across}`}>
                        {cell.across}
                      </span>
                    )}
                    {cell.down !== undefined && (
                      <span className="kakuro-clue-down" title={`Somme verticale : ${cell.down}`}>
                        {cell.down}
                      </span>
                    )}
                  </>
                )}
              </div>
            );
          }

          const val = displayedValues[idx] ?? 0;
          const candMask = showSolution ? 0 : (playState.candidates[idx] ?? 0);
          const isSelected = idx === selected;
          const isInRun = !isSelected && activeRunCells.has(idx);
          const isConflict = conflicts.has(idx);

          const classes = [
            'kakuro-cell',
            isSelected ? 'is-selected' : '',
            isInRun ? 'is-in-run' : '',
            isConflict ? 'is-conflict' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={idx}
              type="button"
              role="gridcell"
              aria-selected={isSelected}
              aria-label={`Ligne ${r + 1}, Colonne ${c + 1}${val ? `, valeur ${val}` : ', vide'}`}
              className={classes}
              onClick={() => setSelected(idx)}
            >
              {val !== 0 ? (
                <span className="kakuro-digit">{val}</span>
              ) : candMask !== 0 ? (
                <span className="kakuro-candidates" aria-label="Candidats">
                  {Array.from({ length: 9 }, (_, dIdx) => {
                    const active = Boolean(candMask & (1 << dIdx));
                    return (
                      <span key={dIdx} className="kakuro-cand">
                        {active ? dIdx + 1 : ''}
                      </span>
                    );
                  })}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Panneau de contrôle mutualisé : infos blocs + mode Normal/Candidat + pavé 3x3 */}
      <DigitKeypad
        ariaLabel="Contrôles Kakuro"
        effectiveMode={effectiveMode}
        onSelectMode={setBaseMode}
        onDigit={(num) => applyDigit(num, effectiveMode)}
        onClear={handleClearCell}
        onUndo={handleUndo}
        disabled={readOnly || instance.cells[selected]?.type !== 'white'}
        canUndo={!readOnly && Boolean(playState.history && playState.history.length > 0)}
        headerContent={
          activeRuns ? (
            <div className="kakuro-run-info">
              {activeRuns.h && (
                <div>
                  <span>Horizontal</span>
                  <strong>
                    {activeRuns.h.sum} ({activeRuns.h.cells.length} cases)
                  </strong>
                </div>
              )}
              {activeRuns.v && (
                <div>
                  <span>Vertical</span>
                  <strong>
                    {activeRuns.v.sum} ({activeRuns.v.cells.length} cases)
                  </strong>
                </div>
              )}
            </div>
          ) : null
        }
        conflictMessage={
          conflicts.size > 0 && !showSolution ? 'Doublon ou somme incohérente détectée !' : null
        }
      />
    </div>
  );
};
