import React from 'react';

export type DigitEntryMode = 'normal' | 'candidate';

export interface DigitKeypadProps {
  /** Libellé ARIA du panneau de contrôles (ex. "Contrôles Sudoku") */
  ariaLabel: string;
  /** Mode effectif courant (Normal ou Candidat, tenant compte de Shift) */
  effectiveMode: DigitEntryMode;
  /** Sélection explicite du mode de base */
  onSelectMode: (mode: DigitEntryMode) => void;
  /** Clic sur un chiffre 1..9 */
  onDigit: (digit: number) => void;
  /** Effacer la case sélectionnée */
  onClear: () => void;
  /** Annuler la dernière action */
  onUndo: () => void;
  /** Désactive la saisie (lecture seule ou case non modifiable) */
  disabled?: boolean;
  /** Active ou désactive le bouton Annuler */
  canUndo?: boolean;
  /** Contenu optionnel au-dessus du sélecteur de mode (ex. infos de somme Kakuro) */
  headerContent?: React.ReactNode;
  /** Message d'alerte optionnel affiché en cas de conflit */
  conflictMessage?: string | null;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * Pavé numérique 3×3 mutualisé avec bascule Normal / Candidat,
 * actions Effacer / Annuler et bandeau d'alerte de conflit.
 */
export const DigitKeypad: React.FC<DigitKeypadProps> = ({
  ariaLabel,
  effectiveMode,
  onSelectMode,
  onDigit,
  onClear,
  onUndo,
  disabled = false,
  canUndo = false,
  headerContent,
  conflictMessage,
}) => {
  return (
    <aside className="nomag-digit-controls" aria-label={ariaLabel}>
      {headerContent}

      <div className="nomag-digit-mode-switch" role="group" aria-label="Mode de saisie">
        <button
          type="button"
          className={`nomag-digit-mode-btn ${effectiveMode === 'normal' ? 'is-active' : ''}`}
          onClick={() => onSelectMode('normal')}
          aria-pressed={effectiveMode === 'normal'}
        >
          Normal
        </button>
        <button
          type="button"
          className={`nomag-digit-mode-btn ${effectiveMode === 'candidate' ? 'is-active' : ''}`}
          onClick={() => onSelectMode('candidate')}
          aria-pressed={effectiveMode === 'candidate'}
        >
          Candidat
        </button>
      </div>

      <p className="nomag-digit-shortcut-hint">
        <kbd>Espace</kbd> basculer • <kbd>Shift</kbd> temporaire
      </p>

      <div
        className={`nomag-digit-numpad ${effectiveMode === 'candidate' ? 'is-candidate-mode' : 'is-normal-mode'}`}
        role="group"
        aria-label="Pavé numérique 1 à 9"
      >
        {DIGITS.map((num) => (
          <button
            key={num}
            type="button"
            className="nomag-digit-num-btn"
            disabled={disabled}
            onClick={() => onDigit(num)}
          >
            <span>{num}</span>
          </button>
        ))}
      </div>

      <div className="nomag-digit-extra-actions">
        <button
          type="button"
          className="nomag-btn nomag-btn-ghost nomag-btn-sm"
          disabled={disabled}
          onClick={onClear}
        >
          Effacer
        </button>
        <button
          type="button"
          className="nomag-btn nomag-btn-ghost nomag-btn-sm"
          disabled={!canUndo}
          onClick={onUndo}
        >
          Annuler
        </button>
      </div>

      {conflictMessage && (
        <div className="nomag-digit-conflict-alert" role="alert">
          {conflictMessage}
        </div>
      )}
    </aside>
  );
};
