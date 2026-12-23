import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DigitKeypad,
  isEditableKeyboardTarget,
  type DigitEntryMode,
  type GameViewProps,
} from '@nomag/lib';
import {
  getSudokuConflicts,
  type SudokuInstance,
  type SudokuPlayState,
} from '../engine/sudokuEngine';
import './sudoku.css';

type EntryMode = DigitEntryMode;

export const SudokuView: React.FC<GameViewProps<SudokuInstance, SudokuPlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const [selected, setSelected] = useState<number>(0);
  const [baseMode, setBaseMode] = useState<EntryMode>('normal');
  const [shiftHeld, setShiftHeld] = useState<boolean>(false);

  const effectiveMode: EntryMode = shiftHeld
    ? baseMode === 'normal'
      ? 'candidate'
      : 'normal'
    : baseMode;

  const displayedValues = showSolution ? instance.solution : playState.values;
  const conflicts = useMemo(
    () => (showSolution ? new Set<number>() : getSudokuConflicts(playState.values)),
    [showSolution, playState.values]
  );

  const pushHistory = useCallback(
    (nextValues: number[], nextCandidates: number[]) => {
      const prevHistory = playState.history ?? [];
      const trimmed = prevHistory.slice(-40);
      onChangePlayState({
        values: nextValues,
        candidates: nextCandidates,
        history: [...trimmed, { values: [...playState.values], candidates: [...playState.candidates] }],
      });
    },
    [playState, onChangePlayState]
  );

  const applyDigit = useCallback(
    (digit: number, mode: EntryMode) => {
      if (readOnly) return;
      if (instance.clues[selected] !== 0) return; // Indice fixe non modifiable

      const nextValues = [...playState.values];
      const nextCandidates = [...playState.candidates];

      if (mode === 'normal') {
        const placing = nextValues[selected] === digit ? 0 : digit;
        nextValues[selected] = placing;
        if (placing !== 0) {
          nextCandidates[selected] = 0;
          // Nettoyage automatique du candidat dans les pairs (ligne, colonne, bloc)
          const bit = 1 << (placing - 1);
          const r = Math.floor(selected / 9);
          const c = selected % 9;
          const br = Math.floor(r / 3) * 3;
          const bc = Math.floor(c / 3) * 3;
          for (let k = 0; k < 9; k++) {
            nextCandidates[r * 9 + k] &= ~bit;
            nextCandidates[k * 9 + c] &= ~bit;
          }
          for (let dr = 0; dr < 3; dr++) {
            for (let dc = 0; dc < 3; dc++) {
              nextCandidates[(br + dr) * 9 + (bc + dc)] &= ~bit;
            }
          }
        }
      } else {
        // Mode candidat : bascule le candidat dans la case si aucun chiffre définitif
        if (nextValues[selected] !== 0) {
          nextValues[selected] = 0;
        }
        const bit = 1 << (digit - 1);
        nextCandidates[selected] ^= bit;
      }

      pushHistory(nextValues, nextCandidates);
    },
    [readOnly, instance.clues, selected, playState, pushHistory]
  );

  const handleClearCell = useCallback(() => {
    if (readOnly) return;
    if (instance.clues[selected] !== 0) return;
    if (playState.values[selected] === 0 && playState.candidates[selected] === 0) return;
    const nextValues = [...playState.values];
    const nextCandidates = [...playState.candidates];
    nextValues[selected] = 0;
    nextCandidates[selected] = 0;
    pushHistory(nextValues, nextCandidates);
  }, [readOnly, instance.clues, selected, playState, pushHistory]);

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
        setSelected((s) => (s >= 9 ? s - 9 : s + 72));
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelected((s) => (s < 72 ? s + 9 : s - 72));
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelected((s) => (s % 9 === 0 ? s + 8 : s - 1));
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelected((s) => (s % 9 === 8 ? s - 8 : s + 1));
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleClearCell();
        return;
      }

      // Chiffres 1-9 (supporte aussi Shift+chiffre sur clavier AZERTY ou pavé numérique)
      let digit = 0;
      if (e.key >= '1' && e.key <= '9') {
        digit = Number(e.key);
      } else if (e.code.startsWith('Digit') || e.code.startsWith('Numpad')) {
        const tail = e.code.replace('Digit', '').replace('Numpad', '');
        if (tail >= '1' && tail <= '9') {
          digit = Number(tail);
        }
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
      if (e.key === 'Shift') {
        setShiftHeld(false);
      }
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
  }, [baseMode, applyDigit, handleClearCell, handleUndo]);

  const selRow = Math.floor(selected / 9);
  const selCol = selected % 9;
  const selBox = Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3);
  const selectedDigit = displayedValues[selected];

  return (
    <div className="sudoku-layout">
      {/* Grille 9x9 */}
      <div className="sudoku-grid" role="grid" aria-label="Grille de Sudoku">
        {Array.from({ length: 81 }, (_, idx) => {
          const r = Math.floor(idx / 9);
          const c = idx % 9;
          const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
          const isClue = instance.clues[idx] !== 0;
          const val = displayedValues[idx];
          const candMask = showSolution ? 0 : playState.candidates[idx];
          const isSelected = idx === selected;
          const isPeer = !isSelected && (r === selRow || c === selCol || b === selBox);
          const isSameNum = !isSelected && selectedDigit !== 0 && val === selectedDigit;
          const isConflict = conflicts.has(idx);

          const classes = [
            'sudoku-cell',
            isClue ? 'is-clue' : 'is-editable',
            isSelected ? 'is-selected' : '',
            isPeer ? 'is-peer' : '',
            isSameNum ? 'is-same-number' : '',
            isConflict ? 'is-conflict' : '',
            c % 3 === 2 && c !== 8 ? 'border-right-thick' : '',
            r % 3 === 2 && r !== 8 ? 'border-bottom-thick' : '',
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
                <span className="sudoku-digit">{val}</span>
              ) : candMask !== 0 ? (
                <span className="sudoku-candidates" aria-label="Candidats">
                  {Array.from({ length: 9 }, (_, dIdx) => {
                    const d = dIdx + 1;
                    const active = Boolean(candMask & (1 << dIdx));
                    return (
                      <span key={d} className={`sudoku-cand ${active ? 'is-on' : ''}`}>
                        {active ? d : ''}
                      </span>
                    );
                  })}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Panneau de contrôle mutualisé : sélecteur de mode + pavé 3x3 */}
      <DigitKeypad
        ariaLabel="Contrôles Sudoku"
        effectiveMode={effectiveMode}
        onSelectMode={setBaseMode}
        onDigit={(num) => applyDigit(num, effectiveMode)}
        onClear={handleClearCell}
        onUndo={handleUndo}
        disabled={readOnly || instance.clues[selected] !== 0}
        canUndo={!readOnly && Boolean(playState.history && playState.history.length > 0)}
        conflictMessage={
          conflicts.size > 0 && !showSolution
            ? `Conflit détecté sur ${conflicts.size} ${conflicts.size > 1 ? 'cases' : 'case'} !`
            : null
        }
      />
    </div>
  );
};
