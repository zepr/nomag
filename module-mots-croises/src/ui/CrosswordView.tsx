import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { isEditableKeyboardTarget, type GameViewProps } from '@nomag/lib';
import {
  getCrosswordLayoutKey,
  normalizeFrenchLetter,
  sanitizeCrosswordLetters,
  toRoman,
  type CrosswordDirection,
  type CrosswordInstance,
  type CrosswordPlayState,
  type CrosswordWord,
} from '../engine/crosswordEngine';
import './crossword.css';

const AZERTY_ROWS = [
  ['A', 'Z', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['Q', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M'],
  ['W', 'X', 'C', 'V', 'B', 'N'],
];

function getWordCells(word: CrosswordWord, cols: number): number[] {
  const cells: number[] = [];
  for (let i = 0; i < word.length; i++) {
    const r = word.direction === 'V' ? word.row + i : word.row;
    const c = word.direction === 'H' ? word.col + i : word.col;
    cells.push(r * cols + c);
  }
  return cells;
}

export const CrosswordView: React.FC<GameViewProps<CrosswordInstance, CrosswordPlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const firstWhiteCell = useMemo(
    () => instance.solution.findIndex((ch) => ch !== '#'),
    [instance.solution]
  );

  const [selectedCell, setSelectedCell] = useState<number>(Math.max(0, firstWhiteCell));
  const [direction, setDirection] = useState<CrosswordDirection>('H');
  const [showErrors, setShowErrors] = useState<boolean>(false);
  const [showKeyboard, setShowKeyboard] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(pointer: coarse)').matches;
    }
    return false;
  });

  // Réinitialiser la sélection si la grille change
  useEffect(() => {
    setSelectedCell(Math.max(0, firstWhiteCell));
    setShowErrors(false);
  }, [firstWhiteCell]);

  // Index rapide : case -> { H?: CrosswordWord, V?: CrosswordWord }
  const cellToWords = useMemo(() => {
    const map = new Map<number, { H?: CrosswordWord; V?: CrosswordWord }>();
    for (const w of instance.words) {
      const cells = getWordCells(w, instance.cols);
      for (const idx of cells) {
        const entry = map.get(idx) ?? {};
        entry[w.direction] = w;
        map.set(idx, entry);
      }
    }
    return map;
  }, [instance]);

  // Mot actif correspondant à la case et à la direction sélectionnées
  const activeWord = useMemo<CrosswordWord | null>(() => {
    const wordsAtCell = cellToWords.get(selectedCell);
    if (!wordsAtCell) return null;
    return wordsAtCell[direction] ?? wordsAtCell[direction === 'H' ? 'V' : 'H'] ?? null;
  }, [cellToWords, selectedCell, direction]);

  const activeWordCells = useMemo(
    () => (activeWord ? new Set(getWordCells(activeWord, instance.cols)) : new Set<number>()),
    [activeWord, instance.cols]
  );

  const moveSelection = useCallback(
    (dr: number, dc: number) => {
      let r = Math.floor(selectedCell / instance.cols) + dr;
      let c = (selectedCell % instance.cols) + dc;
      while (r >= 0 && r < instance.rows && c >= 0 && c < instance.cols) {
        const idx = r * instance.cols + c;
        if (instance.solution[idx] !== '#') {
          setSelectedCell(idx);
          return;
        }
        r += dr;
        c += dc;
      }
    },
    [selectedCell, instance]
  );

  const cleanLetters = useMemo(
    () => sanitizeCrosswordLetters(instance, playState),
    [instance, playState]
  );

  const layoutKey = useMemo(() => getCrosswordLayoutKey(instance), [instance]);

  const handleInputLetter = useCallback(
    (rawLetter: string) => {
      if (readOnly) return;
      const letter = normalizeFrenchLetter(rawLetter);
      if (!letter) return;
      if (instance.solution[selectedCell] === '#') return;

      const nextLetters = [...cleanLetters];
      nextLetters[selectedCell] = letter;
      onChangePlayState({ letters: nextLetters, layoutKey });

      // Avancer automatiquement vers la case suivante du mot actif
      if (activeWord) {
        const cells = getWordCells(activeWord, instance.cols);
        const pos = cells.indexOf(selectedCell);
        if (pos >= 0 && pos < cells.length - 1) {
          setSelectedCell(cells[pos + 1]);
        }
      }
    },
    [readOnly, instance, selectedCell, cleanLetters, layoutKey, onChangePlayState, activeWord]
  );

  const handleBackspace = useCallback(() => {
    if (readOnly) return;
    if (instance.solution[selectedCell] === '#') return;

    const nextLetters = [...cleanLetters];
    if (nextLetters[selectedCell] !== '') {
      nextLetters[selectedCell] = '';
      onChangePlayState({ letters: nextLetters, layoutKey });
    } else if (activeWord) {
      const cells = getWordCells(activeWord, instance.cols);
      const pos = cells.indexOf(selectedCell);
      if (pos > 0) {
        const prevIdx = cells[pos - 1];
        nextLetters[prevIdx] = '';
        onChangePlayState({ letters: nextLetters, layoutKey });
        setSelectedCell(prevIdx);
      }
    }
  }, [readOnly, instance, selectedCell, cleanLetters, layoutKey, onChangePlayState, activeWord]);

  const handleSelectCell = (idx: number) => {
    if (instance.solution[idx] === '#') return;
    const wordsAtCell = cellToWords.get(idx);
    if (idx === selectedCell && wordsAtCell?.H && wordsAtCell?.V) {
      setDirection((d) => (d === 'H' ? 'V' : 'H'));
    } else {
      setSelectedCell(idx);
      if (wordsAtCell && !wordsAtCell[direction]) {
        const alt: CrosswordDirection = direction === 'H' ? 'V' : 'H';
        if (wordsAtCell[alt]) setDirection(alt);
      }
    }
  };

  /**
   * Clic sur une définition : sélectionne toutes les cases du mot dans la grille
   * et place le curseur au début (ou sur la première case vide) pour saisir le mot entier.
   */
  const handleSelectClue = (word: CrosswordWord) => {
    setDirection(word.direction);
    const cells = getWordCells(word, instance.cols);
    const firstEmpty = cells.find((idx) => !cleanLetters[idx]);
    setSelectedCell(firstEmpty ?? cells[0]);
  };

  // Navigation et saisie clavier physique
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setDirection('H');
        moveSelection(0, 1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setDirection('H');
        moveSelection(0, -1);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDirection('V');
        moveSelection(1, 0);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDirection('V');
        moveSelection(-1, 0);
        return;
      }
      if (e.key === ' ' || e.key === 'Tab') {
        e.preventDefault();
        setDirection((d) => (d === 'H' ? 'V' : 'H'));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleBackspace();
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
        const letter = normalizeFrenchLetter(e.key);
        if (letter) {
          e.preventDefault();
          handleInputLetter(letter);
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveSelection, handleBackspace, handleInputLetter]);

  const displayedLetters = showSolution ? instance.solution : cleanLetters;

  return (
    <div className="cw-wrapper">
      {/* Bandeau d'indice actif + options clavier virtuel / vérification */}
      <div className="cw-top-bar">
        <div className="cw-active-clue" aria-live="polite">
          {activeWord ? (
            <>
              <span className="cw-clue-badge">
                {activeWord.direction === 'H' ? 'Horizontal' : 'Vertical'} {activeWord.axisLabel}
              </span>
              <span className="cw-clue-text">{activeWord.clue}</span>
              <span className="cw-clue-len">({activeWord.length} lettres)</span>
            </>
          ) : (
            <span className="cw-clue-text">Sélectionnez une case ou une définition pour commencer.</span>
          )}
        </div>

        <div className="cw-bar-actions">
          <button
            type="button"
            className={`nomag-btn nomag-btn-sm ${showErrors ? 'nomag-btn-accent' : 'nomag-btn-ghost'}`}
            onClick={() => setShowErrors((v) => !v)}
            disabled={showSolution}
          >
            {showErrors ? 'Masquer erreurs' : 'Vérifier'}
          </button>
          <button
            type="button"
            className={`nomag-btn nomag-btn-sm ${showKeyboard ? 'nomag-btn-secondary' : 'nomag-btn-ghost'}`}
            onClick={() => setShowKeyboard((k) => !k)}
          >
            {showKeyboard ? 'Masquer clavier' : 'Clavier virtuel'}
          </button>
        </div>
      </div>

      {/* Grille avec numérotation traditionnelle française (1, 2, 3... en haut ; I, II, III... à gauche) */}
      <div
        className="cw-grid-frame"
        style={{
          gridTemplateColumns:
            instance.cols >= 15
              ? `34px repeat(${instance.cols}, minmax(22px, 34px))`
              : `32px repeat(${instance.cols}, minmax(26px, 42px))`,
        }}
        role="grid"
        aria-label="Grille de mots-croisés"
      >
        {/* Coin haut gauche vide */}
        <div className="cw-axis-corner" aria-hidden="true" />
        {/* En-têtes de colonnes 1, 2, 3... */}
        {Array.from({ length: instance.cols }, (_, c) => (
          <div key={`col-${c}`} className="cw-axis-col" aria-hidden="true">
            {c + 1}
          </div>
        ))}

        {/* Lignes I, II, III... + cases */}
        {Array.from({ length: instance.rows }, (_, r) => (
          <React.Fragment key={`row-${r}`}>
            <div className="cw-axis-row" aria-hidden="true">
              {toRoman(r + 1)}
            </div>
            {Array.from({ length: instance.cols }, (_, c) => {
              const idx = r * instance.cols + c;
              const isBlack = instance.solution[idx] === '#';
              if (isBlack) {
                return <div key={idx} className="cw-cell cw-cell-black" aria-hidden="true" />;
              }

              const letter = displayedLetters[idx] ?? '';
              const isSelected = idx === selectedCell;
              const isInWord = activeWordCells.has(idx);
              const isWrong =
                showErrors && !showSolution && letter !== '' && letter !== instance.solution[idx];

              const classes = [
                'cw-cell',
                'cw-cell-white',
                isInWord ? 'is-in-word' : '',
                isSelected ? 'is-selected' : '',
                isWrong ? 'is-wrong' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={idx}
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={`Ligne ${toRoman(r + 1)}, Colonne ${c + 1}${letter ? `, lettre ${letter}` : ', vide'}`}
                  className={classes}
                  onClick={() => handleSelectCell(idx)}
                >
                  {letter}
                </button>
              );
            })}
          </React.Fragment>
        ))}
      </div>

      {/* Clavier virtuel AZERTY (souris / tactile) */}
      {showKeyboard && !readOnly && (
        <div className="cw-vkb" role="group" aria-label="Clavier virtuel AZERTY">
          {AZERTY_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="cw-vkb-row">
              {row.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  className="cw-vkb-key"
                  onClick={() => handleInputLetter(letter)}
                >
                  {letter}
                </button>
              ))}
              {rIdx === 2 && (
                <>
                  <button
                    type="button"
                    className="cw-vkb-key cw-vkb-wide"
                    onClick={() => setDirection((d) => (d === 'H' ? 'V' : 'H'))}
                    title="Basculer Horizontal / Vertical"
                  >
                    {direction === 'H' ? 'H → V' : 'V → H'}
                  </button>
                  <button
                    type="button"
                    className="cw-vkb-key cw-vkb-wide"
                    onClick={handleBackspace}
                    aria-label="Effacer"
                  >
                    ⌫
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Définitions séparées : Horizontalement (I, II, III...) et Verticalement (1, 2, 3...) */}
      <div className="cw-clues-grid">
        <section className="cw-clues-col" aria-label="Définitions horizontales">
          <h3>Horizontalement</h3>
          <ul className="cw-clue-list">
            {instance.horizontalGroups.map((group) => (
              <li key={`h-${group.axisIndex}`} className="cw-clue-group">
                <strong className="cw-group-label">{group.label}.</strong>{' '}
                {group.words.map((word, wIdx) => {
                  const isCurrent = activeWord?.id === word.id;
                  return (
                    <React.Fragment key={word.id}>
                      {wIdx > 0 && <span className="cw-clue-sep"> – </span>}
                      <button
                        type="button"
                        className={`cw-clue-btn ${isCurrent ? 'is-active' : ''}`}
                        onClick={() => handleSelectClue(word)}
                      >
                        {word.clue}
                      </button>
                    </React.Fragment>
                  );
                })}
              </li>
            ))}
          </ul>
        </section>

        <section className="cw-clues-col" aria-label="Définitions verticales">
          <h3>Verticalement</h3>
          <ul className="cw-clue-list">
            {instance.verticalGroups.map((group) => (
              <li key={`v-${group.axisIndex}`} className="cw-clue-group">
                <strong className="cw-group-label">{group.label}.</strong>{' '}
                {group.words.map((word, wIdx) => {
                  const isCurrent = activeWord?.id === word.id;
                  return (
                    <React.Fragment key={word.id}>
                      {wIdx > 0 && <span className="cw-clue-sep"> – </span>}
                      <button
                        type="button"
                        className={`cw-clue-btn ${isCurrent ? 'is-active' : ''}`}
                        onClick={() => handleSelectClue(word)}
                      >
                        {word.clue}
                      </button>
                    </React.Fragment>
                  );
                })}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
