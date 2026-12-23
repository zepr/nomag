import React, { useState } from 'react';
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_LEVELS,
  type Difficulty,
  type GameModule,
  type PdfProgressInfo,
} from '../types/module';
import { downloadPdfBytes, exportModulePdf } from '../pdf/exporters';

export interface ExportPdfModalProps {
  module: GameModule;
  seed: string;
  difficulty: Difficulty;
  dailyChallenge?: boolean;
  onClose: () => void;
}

export const ExportPdfModal: React.FC<ExportPdfModalProps> = ({
  module,
  seed,
  difficulty,
  dailyChallenge = false,
  onClose,
}) => {
  const [count, setCount] = useState<number>(4);
  const [includeSolutions, setIncludeSolutions] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<PdfProgressInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const effectiveCount = dailyChallenge ? DIFFICULTY_LEVELS.length : count;
  const solutionPages = includeSolutions ? Math.ceil(effectiveCount / 4) : 0;
  const totalPages = effectiveCount + solutionPages;

  async function handleExport(e: React.FormEvent) {
    e.preventDefault();
    setExporting(true);
    setError(null);
    try {
      const bytes = await exportModulePdf(module, {
        seed,
        difficulty,
        count: effectiveCount,
        difficulties: dailyChallenge ? DIFFICULTY_LEVELS : undefined,
        includeSolutions,
        onProgress: setProgress,
      });
      const safeSeed = seed.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = dailyChallenge
        ? `NoMag-${module.id}-challenge-${safeSeed}.pdf`
        : `NoMag-${module.id}-${safeSeed}-d${difficulty}-${count}p.pdf`;
      downloadPdfBytes(bytes, filename);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération du PDF');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="nomag-modal-backdrop" role="dialog" aria-modal="true" aria-label="Exporter en PDF">
      <div className="nomag-modal">
        <div className="nomag-modal-header">
          <h2>Exporter « {module.name} » en PDF (A4)</h2>
          <button type="button" className="nomag-btn-icon" onClick={onClose} disabled={exporting} aria-label="Fermer">
            ✕
          </button>
        </div>

        <form onSubmit={handleExport} className="nomag-modal-body">
          <div className="nomag-meta-pills">
            {dailyChallenge ? (
              <>
                <span className="nomag-pill"><strong>Challenge du jour</strong></span>
                <span className="nomag-pill">Niveaux : <strong>Tous (1 grille par niveau)</strong></span>
              </>
            ) : (
              <>
                <span className="nomag-pill">Seed : <strong>{seed}</strong></span>
                <span className="nomag-pill">Difficulté : <strong>{DIFFICULTY_LABELS[difficulty]} ({'★'.repeat(difficulty)}{'☆'.repeat(4 - difficulty)})</strong></span>
              </>
            )}
          </div>

          {!dailyChallenge && (
            <label className="nomag-field">
              <span>Nombre de grilles à générer (1 grille par page A4)</span>
              <input
                type="number"
                min={1}
                max={50}
                value={count}
                disabled={exporting}
                onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
              />
            </label>
          )}

          <label className="nomag-checkbox">
            <input
              type="checkbox"
              checked={includeSolutions}
              disabled={exporting}
              onChange={(e) => setIncludeSolutions(e.target.checked)}
            />
            <span>Inclure les solutions en fin de PDF (format A6 — 4 solutions par page A4)</span>
          </label>

          <p className="nomag-hint">
            {dailyChallenge ? (
              <>
                Le document généré contiendra <strong>{totalPages} {totalPages > 1 ? 'pages' : 'page'} A4</strong> (1 grille pour chaque niveau : Facile, Intermédiaire, Difficile, Diabolique
                {includeSolutions ? ` + ${solutionPages} ${solutionPages > 1 ? 'pages' : 'page'} de solutions` : ''}).
                Les grilles sont identiques à celles du Challenge du jour en ligne.
              </>
            ) : (
              <>
                Le document généré contiendra <strong>{totalPages} {totalPages > 1 ? 'pages' : 'page'} A4</strong> ({count} {count > 1 ? 'jeux' : 'jeu'}
                {includeSolutions ? ` + ${solutionPages} ${solutionPages > 1 ? 'pages' : 'page'} de solutions` : ''}).
                Pour une même seed, difficulté et taille, l&apos;export est toujours identique.
              </>
            )}
          </p>

          {progress && exporting && (
            <div className="nomag-progress">
              <div className="nomag-progress-bar">
                <div
                  className="nomag-progress-fill"
                  style={{ width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%` }}
                />
              </div>
              <small>{progress.label}</small>
            </div>
          )}

          {error && <div className="nomag-alert nomag-alert-error">{error}</div>}

          <div className="nomag-modal-footer">
            <button type="button" className="nomag-btn nomag-btn-ghost" onClick={onClose} disabled={exporting}>
              Annuler
            </button>
            <button type="submit" className="nomag-btn nomag-btn-primary" disabled={exporting}>
              {exporting ? 'Génération en cours...' : 'Télécharger le PDF'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
