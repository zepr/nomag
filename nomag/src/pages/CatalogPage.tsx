import React from 'react';
import type { RegisteredModule } from '../registry/moduleRegistry';

export interface CatalogPageProps {
  registry: readonly RegisteredModule[];
  dailyChallenge?: boolean;
  onSelectModule: (reg: RegisteredModule) => void;
  onGoToMagazine: () => void;
}

export const CatalogPage: React.FC<CatalogPageProps> = ({
  registry,
  dailyChallenge = false,
  onSelectModule,
  onGoToMagazine,
}) => {
  function handleCardClick(e: React.MouseEvent<HTMLAnchorElement>, reg: RegisteredModule) {
    // Laisser le navigateur gérer l'ouverture dans un nouvel onglet (Ctrl/Cmd/Maj/clic milieu)
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onSelectModule(reg);
  }

  return (
    <div className="nm-catalog">
      {dailyChallenge ? (
        <section className="nm-hero nm-hero-daily">
          <div>
            <h1>Challenge du jour</h1>
            <p>
              Relevez la grille quotidienne commune à tous les joueurs : choisissez un jeu ci-dessous puis votre niveau
              de difficulté.
            </p>
          </div>
          <span className="nm-daily-pill">Grilles quotidiennes</span>
        </section>
      ) : (
        <section className="nm-hero">
          <div>
            <h1>Vos jeux papier, en ligne ou en magazine PDF</h1>
            <p>
              Jouez immédiatement à une grille unitaire déterministe ou composez votre propre magazine A4 sur mesure avec
              page de garde, QR code de configuration et solutions regroupées au format A6.
            </p>
          </div>
          <button type="button" className="nomag-btn nomag-btn-primary" onClick={onGoToMagazine}>
            Composer un Magazine PDF →
          </button>
        </section>
      )}

      <section aria-label={dailyChallenge ? 'Jeux du Challenge du jour' : 'Catalogue des jeux disponibles'}>
        <div className="nm-section-head">
          <h2>
            {dailyChallenge
              ? `Challenge du jour (${registry.length} jeux disponibles)`
              : `Jeux unitaires (${registry.length} modules installés)`}
          </h2>
        </div>

        <div className="nm-card-grid">
          {registry.map((reg) => {
            const titleId = `mod-title-${reg.module.id}`;
            const descId = `mod-desc-${reg.module.id}`;
            const href = dailyChallenge
              ? `?mode=daily&jeu=${encodeURIComponent(reg.module.id)}`
              : `?jeu=${encodeURIComponent(reg.module.id)}`;
            return (
              <a
                key={reg.module.id}
                href={href}
                className="nm-module-card"
                aria-labelledby={titleId}
                aria-describedby={descId}
                onClick={(e) => handleCardClick(e, reg)}
              >
                <div className="nm-card-top">
                  <span
                    className="nm-card-logo"
                    dangerouslySetInnerHTML={{ __html: reg.module.logoSvg }}
                    aria-hidden="true"
                  />
                  <span
                    className="nm-hex-badge"
                    title={`Identifiant séquentiel #${reg.seqId} (base 16)`}
                    aria-hidden="true"
                  >
                    #{reg.hexId}
                  </span>
                </div>
                <h3 id={titleId}>{reg.module.name}</h3>
                <p id={descId}>{reg.module.shortDescription}</p>
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
};
