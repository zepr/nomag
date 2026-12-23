import React from 'react';
import { DIFFICULTY_LABELS, DIFFICULTY_LEVELS, type GameModule } from '../types/module';

export interface InfoModalProps {
  module: GameModule;
  onClose: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ module, onClose }) => {
  const { info } = module;
  return (
    <div className="nomag-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Informations sur ${module.name}`}>
      <div className="nomag-modal nomag-modal-wide">
        <div className="nomag-modal-header">
          <div className="nomag-modal-title-row">
            <span
              className="nomag-logo-sm"
              dangerouslySetInnerHTML={{ __html: module.logoSvg }}
              aria-hidden="true"
            />
            <h2>À propos — {module.name}</h2>
          </div>
          <button type="button" className="nomag-btn-icon" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>

        <div className="nomag-modal-body nomag-info-body">
          <p className="nomag-info-summary">{info.summary}</p>

          <section>
            <h3>Règles du jeu</h3>
            <ul>
              {info.rules.map((rule, i) => (
                <li key={i}>{rule}</li>
              ))}
            </ul>
          </section>

          <section>
            <h3>Contrôles (souris, clavier &amp; tactile)</h3>
            <ul>
              {info.controls.map((ctrl, i) => (
                <li key={i}>{ctrl}</li>
              ))}
            </ul>
          </section>

          <section>
            <h3>Niveaux de difficulté</h3>
            <ul className="nomag-diff-list">
              {DIFFICULTY_LEVELS.map((d) => (
                <li key={d}>
                  <strong>
                    <span className="nomag-stars">
                      {'★'.repeat(d)}
                      {'☆'.repeat(4 - d)}
                    </span>{' '}
                    <span className={d === 4 ? 'nomag-diabolique-label' : undefined}>
                      {DIFFICULTY_LABELS[d]}
                    </span>{' '}
                    :
                  </strong>{' '}
                  {info.difficultyNotes[d]}
                </li>
              ))}
            </ul>
          </section>

          {info.credits && info.credits.length > 0 && (
            <section>
              <h3>Sources &amp; Licences</h3>
              {info.credits.map((credit, i) => (
                <div key={i} className="nomag-credit-block">
                  <strong>{credit.title}</strong>
                  <p>{credit.body}</p>
                </div>
              ))}
            </section>
          )}
        </div>

        <div className="nomag-modal-footer">
          <button type="button" className="nomag-btn nomag-btn-primary" onClick={onClose}>
            Compris
          </button>
        </div>
      </div>
    </div>
  );
};
