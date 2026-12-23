import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isEditableKeyboardTarget, type GameViewProps } from '@nomag/lib';
import {
  cellKey,
  getLogigrammeConflicts,
  getStaircaseAxes,
  isSubgridValid,
  type CellMark,
  type LogigrammeInstance,
  type LogigrammePlayState,
} from '../engine/logigrammeEngine';
import './logigramme.css';

interface SelectedCoords {
  rb: number;
  cb: number;
  r: number;
  c: number;
}

export const LogigrammeView: React.FC<GameViewProps<LogigrammeInstance, LogigrammePlayState>> = ({
  instance,
  playState,
  onChangePlayState,
  showSolution,
  readOnly,
}) => {
  const numCats = instance.categories.length;
  const blocks = numCats - 1;
  const { rowCats, colCats } = useMemo(() => getStaircaseAxes(numCats), [numCats]);

  const [selected, setSelected] = useState<SelectedCoords>({ rb: 0, cb: 0, r: 0, c: 0 });
  const [autoCross, setAutoCross] = useState<boolean>(true);
  // Pile d'annulation conservée en mémoire locale (évite de sérialiser 40 snapshots dans localStorage à chaque coup/seconde)
  const [history, setHistory] = useState<Record<string, CellMark>[]>([]);

  // Réinitialiser la sélection et l'historique si la grille change
  useEffect(() => {
    setSelected({ rb: 0, cb: 0, r: 0, c: 0 });
    setHistory([]);
  }, [instance]);

  const displayedMarks = useMemo<Record<string, CellMark>>(() => {
    if (!showSolution) return playState.marks ?? {};
    const sol: Record<string, CellMark> = {};
    for (let rb = 0; rb < blocks; rb++) {
      for (let cb = 0; cb < blocks - rb; cb++) {
        const rCat = rowCats[rb];
        const cCat = colCats[cb];
        for (let r = 0; r < instance.size; r++) {
          for (let c = 0; c < instance.size; c++) {
            const isTrue = instance.solutionPos[rCat][r] === instance.solutionPos[cCat][c];
            sol[cellKey(rb, cb, r, c)] = isTrue ? 1 : -1;
          }
        }
      }
    }
    return sol;
  }, [showSolution, playState.marks, blocks, rowCats, colCats, instance]);

  const conflicts = useMemo(
    () => (showSolution ? new Set<string>() : getLogigrammeConflicts(instance, playState.marks ?? {})),
    [showSolution, instance, playState.marks]
  );

  const setCellValue = useCallback(
    (target: SelectedCoords, nextVal: CellMark) => {
      if (readOnly) return;
      const curMarks = playState.marks ?? {};
      const key = cellKey(target.rb, target.cb, target.r, target.c);
      if ((curMarks[key] ?? 0) === nextVal) return;

      const nextMarks: Record<string, CellMark> = { ...curMarks };
      if (nextVal === 0) {
        delete nextMarks[key];
      } else {
        nextMarks[key] = nextVal;
      }

      // Complétion automatique des croix sur la même ligne & colonne de la sous-grille lors d'un Vrai (✓)
      if (nextVal === 1 && autoCross) {
        for (let k = 0; k < instance.size; k++) {
          if (k !== target.c) {
            const rk = cellKey(target.rb, target.cb, target.r, k);
            if ((nextMarks[rk] ?? 0) === 0) nextMarks[rk] = -1;
          }
          if (k !== target.r) {
            const ck = cellKey(target.rb, target.cb, k, target.c);
            if ((nextMarks[ck] ?? 0) === 0) nextMarks[ck] = -1;
          }
        }
      }

      setHistory((prev) => [...prev.slice(-40), { ...curMarks }]);
      onChangePlayState({
        marks: nextMarks,
        crossedClues: playState.crossedClues ?? [],
      });
    },
    [readOnly, playState.marks, playState.crossedClues, autoCross, instance.size, onChangePlayState]
  );

  const handleUndo = useCallback(() => {
    if (readOnly || history.length === 0) return;
    const lastMarks = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    onChangePlayState({
      marks: lastMarks,
      crossedClues: playState.crossedClues ?? [],
    });
  }, [readOnly, history, playState.crossedClues, onChangePlayState]);

  const toggleCrossedClue = (clueId: number) => {
    const cur = playState.crossedClues ?? [];
    const next = cur.includes(clueId) ? cur.filter((id) => id !== clueId) : [...cur, clueId];
    onChangePlayState({
      marks: playState.marks ?? {},
      crossedClues: next,
    });
  };

  // Référence stable pour éviter de ré-attacher le listener clavier à chaque coup ou déplacement
  const keyboardStateRef = useRef({
    blocks,
    size: instance.size,
    numCats,
    selected,
    setCellValue,
    handleUndo,
  });
  keyboardStateRef.current = {
    blocks,
    size: instance.size,
    numCats,
    selected,
    setCellValue,
    handleUndo,
  };

  // Navigation clavier dans la grille en escalier + V/O (Vrai) + F/N (Faux) + Suppr/Backspace (Vider)
  useEffect(() => {
    function moveGlobal(dRow: number, dCol: number) {
      const { blocks: curBlocks, size: curSize, numCats: curNumCats } = keyboardStateRef.current;
      setSelected((prev) => {
        const gRow = prev.rb * curSize + prev.r;
        const gCol = prev.cb * curSize + prev.c;
        const totalSize = curBlocks * curSize;

        const nextGRow = Math.max(0, Math.min(totalSize - 1, gRow + dRow));
        const nextGCol = Math.max(0, Math.min(totalSize - 1, gCol + dCol));
        const nRb = Math.floor(nextGRow / curSize);
        const nR = nextGRow % curSize;
        const nCb = Math.floor(nextGCol / curSize);
        const nC = nextGCol % curSize;

        if (isSubgridValid(curNumCats, nRb, nCb)) {
          return { rb: nRb, cb: nCb, r: nR, c: nC };
        }
        return prev;
      });
    }

    function onKeyDown(e: KeyboardEvent) {
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      const { selected: curSelected, setCellValue: curSetCellValue, handleUndo: curUndo } =
        keyboardStateRef.current;
      const lower = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && lower === 'z') {
        e.preventDefault();
        curUndo();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveGlobal(-1, 0);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveGlobal(1, 0);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveGlobal(0, -1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveGlobal(0, 1);
        return;
      }

      if (lower === 'v' || lower === 'o') {
        e.preventDefault();
        curSetCellValue(curSelected, 1);
        return;
      }

      if (lower === 'f' || lower === 'n') {
        e.preventDefault();
        curSetCellValue(curSelected, -1);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        curSetCellValue(curSelected, 0);
        return;
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const selKey = cellKey(selected.rb, selected.cb, selected.r, selected.c);
  const selValue: CellMark = displayedMarks[selKey] ?? 0;
  const selRowLabel = instance.categories[rowCats[selected.rb]].items[selected.r];
  const selColLabel = instance.categories[colCats[selected.cb]].items[selected.c];
  const selRowCatName = instance.categories[rowCats[selected.rb]].name;
  const selColCatName = instance.categories[colCats[selected.cb]].name;
  const isDiabolique = numCats >= 5;

  const paletteElement = (
    <aside
      className={`logi-palette ${isDiabolique ? 'is-embedded-corner' : ''}`}
      aria-label="Valeur de la cellule sélectionnée"
    >
      <div className="logi-palette-header">
        <span className="logi-palette-kicker">Cellule sélectionnée</span>
        <strong className="logi-palette-pair">
          {selRowLabel} <span aria-hidden="true">×</span> {selColLabel}
        </strong>
        <small className="logi-palette-cats">
          {selRowCatName} / {selColCatName}
        </small>
      </div>

      <div className="logi-value-table" role="group" aria-label="Choisir la valeur">
        <button
          type="button"
          className={`logi-val-btn is-true-btn ${selValue === 1 ? 'is-active' : ''}`}
          aria-pressed={selValue === 1}
          disabled={readOnly}
          onClick={() => setCellValue(selected, 1)}
        >
          <span className="logi-val-symbol" aria-hidden="true">✓</span>
          <span>Vrai</span>
        </button>

        <button
          type="button"
          className={`logi-val-btn is-false-btn ${selValue === -1 ? 'is-active' : ''}`}
          aria-pressed={selValue === -1}
          disabled={readOnly}
          onClick={() => setCellValue(selected, -1)}
        >
          <span className="logi-val-symbol" aria-hidden="true">✕</span>
          <span>Faux</span>
        </button>

        <button
          type="button"
          className={`logi-val-btn is-empty-btn ${selValue === 0 ? 'is-active' : ''}`}
          aria-pressed={selValue === 0}
          disabled={readOnly}
          onClick={() => setCellValue(selected, 0)}
        >
          <span className="logi-val-symbol" aria-hidden="true">○</span>
          <span>Vide</span>
        </button>
      </div>

      <p className="logi-shortcut-hint">
        <kbd>V</kbd>/<kbd>O</kbd> : ✓ • <kbd>F</kbd>/<kbd>N</kbd> : ✕ • <kbd>Suppr</kbd> : vider • Flèches : naviguer
      </p>

      <label className="logi-autocross">
        <input
          type="checkbox"
          checked={autoCross}
          onChange={(e) => setAutoCross(e.target.checked)}
        />
        <span>Compléter les ✕ autour d’un ✓</span>
      </label>

      <button
        type="button"
        className="nomag-btn nomag-btn-ghost nomag-btn-sm"
        disabled={readOnly || history.length === 0}
        onClick={handleUndo}
      >
        Annuler (Ctrl+Z)
      </button>

      {conflicts.size > 0 && !showSolution && (
        <div className="logi-conflict-alert" role="alert">
          Deux cases « Vrai » sont en conflit sur une même ligne ou colonne !
        </div>
      )}
    </aside>
  );

  return (
    <div className="logi-wrapper">
      {/* Présentation du scénario */}
      <div className="logi-story-card">
        <div className="logi-story-head">
          <h2>{instance.title}</h2>
          <span className="logi-theme-badge">{instance.theme}</span>
        </div>
        <p>{instance.story}</p>
      </div>

      {/* Grille en escalier + Palette latérale 3 valeurs */}
      <div className={`logi-main-area ${isDiabolique ? 'is-diabolique' : ''}`}>
        <div className="logi-grid-scroll">
          <div className="logi-grid-stage">
            <table
              className={`logi-table ${isDiabolique ? 'is-diabolique' : ''}`}
              role="grid"
              aria-label="Grille de Logigramme"
            >
            <thead>
              {/* Bandeau noms des catégories colonnes */}
              <tr>
                <th colSpan={2} rowSpan={2} className="logi-corner" aria-hidden="true" />
                {colCats.map((catIdx, cb) => (
                  <th
                    key={`cat-col-${catIdx}`}
                    colSpan={instance.size}
                    className={`logi-cat-col-head ${selected.cb === cb ? 'is-axis-active' : ''}`}
                  >
                    {instance.categories[catIdx].name}
                  </th>
                ))}
              </tr>
              {/* Libellés verticaux des items colonnes */}
              <tr>
                {colCats.map((catIdx, cb) =>
                  instance.categories[catIdx].items.map((item, c) => (
                    <th
                      key={`item-col-${cb}-${c}`}
                      scope="col"
                      className={`logi-item-col-head ${c === instance.size - 1 ? 'subgrid-right' : ''} ${
                        selected.cb === cb && selected.c === c ? 'is-axis-active' : ''
                      }`}
                    >
                      <span>{item}</span>
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              {rowCats.map((rCatIdx, rb) =>
                instance.categories[rCatIdx].items.map((rowItem, r) => (
                  <tr key={`row-${rb}-${r}`}>
                    {r === 0 && (
                      <th
                        rowSpan={instance.size}
                        className={`logi-cat-row-head ${selected.rb === rb ? 'is-axis-active' : ''}`}
                      >
                        <span>{instance.categories[rCatIdx].name}</span>
                      </th>
                    )}
                    <th
                      scope="row"
                      className={`logi-item-row-head ${r === instance.size - 1 ? 'subgrid-bottom' : ''} ${
                        selected.rb === rb && selected.r === r ? 'is-axis-active' : ''
                      }`}
                    >
                      {rowItem}
                    </th>

                    {colCats.map((cCatIdx, cb) => {
                      const valid = isSubgridValid(numCats, rb, cb);
                      if (!valid) {
                        if (r === 0) {
                          return (
                            <td
                              key={`void-${rb}-${cb}`}
                              colSpan={instance.size}
                              rowSpan={instance.size}
                              className="logi-void"
                              aria-hidden="true"
                            />
                          );
                        }
                        return null;
                      }

                      return instance.categories[cCatIdx].items.map((colItem, c) => {
                        const k = cellKey(rb, cb, r, c);
                        const val: CellMark = displayedMarks[k] ?? 0;
                        const isSel =
                          selected.rb === rb &&
                          selected.cb === cb &&
                          selected.r === r &&
                          selected.c === c;
                        const isConflict = conflicts.has(k);

                        const classes = [
                          'logi-cell-td',
                          r === 0 ? 'subgrid-top' : '',
                          r === instance.size - 1 ? 'subgrid-bottom' : '',
                          c === 0 ? 'subgrid-left' : '',
                          c === instance.size - 1 ? 'subgrid-right' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');

                        const stateLabel = val === 1 ? 'vrai' : val === -1 ? 'faux' : 'vide';

                        return (
                          <td key={k} className={classes}>
                            <button
                              type="button"
                              role="gridcell"
                              aria-selected={isSel}
                              aria-label={`${rowItem} × ${colItem}, ${stateLabel}`}
                              className={`logi-cell-btn ${isSel ? 'is-selected' : ''} ${
                                val === 1 ? 'is-true' : val === -1 ? 'is-false' : ''
                              } ${isConflict ? 'is-conflict' : ''}`}
                              onClick={() => setSelected({ rb, cb, r, c })}
                            >
                              {val === 1 ? '✓' : val === -1 ? '✕' : ''}
                            </button>
                          </td>
                        );
                      });
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
            {isDiabolique && paletteElement}
          </div>
        </div>

        {/* Petit tableau latéral proposant les 3 valeurs pour la cellule sélectionnée */}
        {!isDiabolique && paletteElement}
      </div>

      {/* Tableau récapitulatif de la solution lorsque "Voir solution" est actif */}
      {showSolution && (
        <section className="logi-solution-box" aria-label="Tableau récapitulatif de la solution">
          <h3>Tableau récapitulatif de la solution</h3>
          <table className="logi-solution-table">
            <thead>
              <tr>
                {instance.categories.map((cat) => (
                  <th key={cat.name}>{cat.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {instance.solutionRows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((valIdx, cIdx) => (
                    <td key={cIdx}>{instance.categories[cIdx].items[valIdx]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Liste des indices */}
      <section className="logi-clues-card" aria-label="Indices du logigramme">
        <h3>Indices ({instance.clues.length})</h3>
        <ol className="logi-clues-list">
          {instance.clues.map((clue) => {
            const checked = (playState.crossedClues ?? []).includes(clue.id);
            return (
              <li key={clue.id} className={checked ? 'is-checked' : ''}>
                <label className="logi-clue-item">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCrossedClue(clue.id)}
                  />
                  <span>{clue.text}</span>
                </label>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
};
