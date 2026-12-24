import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  DIFFICULTY_BITS,
  DIFFICULTY_LABELS,
  DIFFICULTY_LEVELS,
  downloadPdfBytes,
  exportMagazinePdf,
  formatDifficultyMaskHex,
  generateRandomSeed,
  getQrThemeColors,
  getSessionDailyChallengeSeed,
  maskToDifficulties,
  type Difficulty,
  type DifficultyMask,
  type PdfProgressInfo,
} from '@nomag/lib';
import type { RegisteredModule } from '../registry/moduleRegistry';
import {
  buildMagazineQrPayload,
  decodeMagazineConfig,
  encodeMagazineConfig,
  type MagazineConfig,
} from '../magazine/configCodec';
import { allocatePagesByRatio, planMagazine } from '../magazine/planner';

interface ModuleRowState {
  seqId: number;
  enabled: boolean;
  ratio: number;
  difficultyMask: DifficultyMask;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function formatDailyChallengeDate(ddmmyyyy: string): string {
  if (/^\d{8}$/.test(ddmmyyyy)) {
    return `${ddmmyyyy.slice(0, 2)}/${ddmmyyyy.slice(2, 4)}/${ddmmyyyy.slice(4, 8)}`;
  }
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

export interface MagazineBuilderPageProps {
  registry: readonly RegisteredModule[];
  initialCompactCode?: string | null;
}

export const MagazineBuilderPage: React.FC<MagazineBuilderPageProps> = ({
  registry,
  initialCompactCode,
}) => {
  const [title, setTitle] = useState<string>('NoMag — Édition Papier');
  const [seed, setSeed] = useState<string>(() => generateRandomSeed());
  const [dailyChallenge, setDailyChallenge] = useState<boolean>(false);
  const [includeSolutions, setIncludeSolutions] = useState<boolean>(true);
  const [coverBlackAndWhite, setCoverBlackAndWhite] = useState<boolean>(false);
  const [nbPages, setNbPages] = useState<number>(() =>
    Math.max(1, Math.min(200, registry.length * 3))
  );
  const [globalDifficultyMask, setGlobalDifficultyMask] = useState<DifficultyMask>(4);
  const [dailyGlobalDifficultyMask, setDailyGlobalDifficultyMask] = useState<DifficultyMask>(15);
  const [rows, setRows] = useState<ModuleRowState[]>(() =>
    registry.map((reg) => ({
      seqId: reg.seqId,
      enabled: true,
      ratio: 1,
      difficultyMask: 4, // Difficile uniquement par défaut
    }))
  );
  const [dailyRows, setDailyRows] = useState<ModuleRowState[]>(() =>
    registry.map((reg) => ({
      seqId: reg.seqId,
      enabled: true,
      ratio: 1,
      difficultyMask: 15, // Tous les niveaux (1 grille par niveau) par défaut en Challenge du jour
    }))
  );

  const [importInput, setImportInput] = useState<string>('');
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [progress, setProgress] = useState<PdfProgressInfo | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  function applyDecodedConfig(codeStr: string) {
    try {
      const { config, warnings } = decodeMagazineConfig(codeStr, registry);
      setSeed(config.seed);
      setDailyChallenge(false);
      setNbPages(config.nbPages);
      const selMap = new Map(config.selections.map((s) => [s.seqId, s]));
      setRows(
        registry.map((reg) => {
          const found = selMap.get(reg.seqId);
          return found
            ? {
                seqId: reg.seqId,
                enabled: true,
                ratio: found.ratio,
                difficultyMask: found.difficultyMask,
              }
            : {
                seqId: reg.seqId,
                enabled: false,
                ratio: 1,
                difficultyMask: 4,
              };
        })
      );
      if (config.selections.length > 0) {
        setGlobalDifficultyMask(config.selections[0].difficultyMask);
      }
      setImportFeedback({
        type: 'ok',
        text:
          warnings.length > 0
            ? `Configuration chargée (${warnings.join(' ')})`
            : 'Configuration chargée avec succès !',
      });
    } catch (err) {
      setImportFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Code invalide',
      });
    }
  }

  // Chargement automatique si ?magazine=... (ou ?m=...) présent dans l'URL (scan QR Code)
  useEffect(() => {
    if (initialCompactCode) {
      applyDecodedConfig(initialCompactCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCompactCode]);

  const currentRows = dailyChallenge ? dailyRows : rows;
  const currentGlobalMask = dailyChallenge ? dailyGlobalDifficultyMask : globalDifficultyMask;

  const effectiveRows = useMemo<ModuleRowState[]>(() => {
    if (!dailyChallenge) return rows;
    const enabledCounts = dailyRows
      .filter((r) => r.enabled)
      .map((r) => maskToDifficulties(r.difficultyMask).length);
    const divisor = enabledCounts.reduce((acc, n) => gcd(acc, n), 0) || 1;
    return dailyRows.map((r) => ({
      ...r,
      ratio: r.enabled ? Math.max(1, maskToDifficulties(r.difficultyMask).length / divisor) : 1,
    }));
  }, [dailyChallenge, dailyRows, rows]);

  const activeSelections = useMemo(
    () =>
      effectiveRows
        .filter((r) => r.enabled && r.ratio > 0)
        .map((r) => ({
          seqId: r.seqId,
          ratio: r.ratio,
          difficultyMask: r.difficultyMask,
        })),
    [effectiveRows]
  );

  const effectiveSeed = dailyChallenge ? getSessionDailyChallengeSeed() : seed.trim() || 'NoMag';
  const effectiveTitle = dailyChallenge
    ? `NoMag - Challenge du ${formatDailyChallengeDate(effectiveSeed)}`
    : title.trim() || 'NoMag Magazine';
  const effectiveNbPages = useMemo(() => {
    if (!dailyChallenge) return Math.max(1, Math.min(200, nbPages));
    return dailyRows.reduce(
      (sum, r) => (r.enabled ? sum + maskToDifficulties(r.difficultyMask).length : sum),
      0
    );
  }, [dailyChallenge, dailyRows, nbPages]);

  const hasCustomDifficulties = useMemo(() => {
    const enabled = currentRows.filter((r) => r.enabled);
    return enabled.some((r) => r.difficultyMask !== currentGlobalMask);
  }, [currentRows, currentGlobalMask]);

  const magazineConfig: MagazineConfig | null = useMemo(() => {
    if (activeSelections.length === 0 || effectiveNbPages <= 0) return null;
    return {
      seed: effectiveSeed,
      nbPages: effectiveNbPages,
      selections: activeSelections,
    };
  }, [effectiveSeed, effectiveNbPages, activeSelections]);

  const allocation = useMemo(() => {
    if (!magazineConfig) return {};
    return allocatePagesByRatio(magazineConfig.selections, magazineConfig.nbPages);
  }, [magazineConfig]);

  const totalRatio = useMemo(
    () => activeSelections.reduce((acc, s) => acc + s.ratio, 0),
    [activeSelections]
  );

  const compactCode = useMemo(() => {
    if (!magazineConfig) return '';
    try {
      return encodeMagazineConfig(magazineConfig);
    } catch {
      return '';
    }
  }, [magazineConfig]);

  const qrPayload = useMemo(
    () => (compactCode ? buildMagazineQrPayload(compactCode) : ''),
    [compactCode]
  );

  // Mise à jour temps réel de l'aperçu SVG du QR Code
  useEffect(() => {
    if (!qrPayload) {
      setQrSvg('');
      return;
    }
    let cancelled = false;
    QRCode.toString(qrPayload, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: getQrThemeColors(),
    })
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setQrSvg('');
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  function toggleModule(seqId: number) {
    const setter = dailyChallenge ? setDailyRows : setRows;
    setter((prev) =>
      prev.map((r) => (r.seqId === seqId ? { ...r, enabled: !r.enabled } : r))
    );
  }

  function setModuleRatio(seqId: number, ratio: number) {
    if (dailyChallenge) return;
    setRows((prev) =>
      prev.map((r) => (r.seqId === seqId ? { ...r, ratio: Math.max(1, Math.min(99, ratio)) } : r))
    );
  }

  function toggleDifficultyBit(seqId: number, level: Difficulty) {
    const bit = DIFFICULTY_BITS[level];
    const setter = dailyChallenge ? setDailyRows : setRows;
    setter((prev) =>
      prev.map((r) => {
        if (r.seqId !== seqId) return r;
        const nextMask = r.difficultyMask ^ bit;
        // Empêcher de tout décocher (au moins 1 niveau actif)
        if (nextMask === 0) return r;
        return { ...r, difficultyMask: nextMask as DifficultyMask };
      })
    );
  }

  function toggleGlobalDifficultyBit(level: Difficulty) {
    const bit = DIFFICULTY_BITS[level];
    const toggled = currentGlobalMask ^ bit;
    const nextMask = (toggled === 0 ? currentGlobalMask : toggled) as DifficultyMask;
    // Si tous les jeux ont déjà exactement ce masque et qu'on tente de décocher le dernier niveau, ignorer
    if (toggled === 0 && !hasCustomDifficulties) return;

    if (dailyChallenge) {
      setDailyGlobalDifficultyMask(nextMask);
      setDailyRows((prev) => prev.map((r) => ({ ...r, difficultyMask: nextMask })));
    } else {
      setGlobalDifficultyMask(nextMask);
      setRows((prev) => prev.map((r) => ({ ...r, difficultyMask: nextMask })));
    }
  }

  async function handleCopyCode() {
    if (!compactCode) return;
    try {
      await navigator.clipboard.writeText(compactCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleGenerateMagazine() {
    if (!magazineConfig || !compactCode) return;
    setGenerating(true);
    setGenError(null);
    try {
      const planned = planMagazine(magazineConfig, registry);
      const bytes = await exportMagazinePdf({
        title: effectiveTitle,
        seed: magazineConfig.seed,
        compactCode,
        qrPayload,
        pages: planned.pages,
        moduleSummaries: planned.moduleSummaries,
        dailyChallenge,
        includeSolutions,
        coverBlackAndWhite,
        onProgress: setProgress,
      });
      const safeSeed = magazineConfig.seed.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = dailyChallenge
        ? `NoMag-magazine-challenge-${safeSeed}.pdf`
        : `NoMag-magazine-${safeSeed}-${magazineConfig.nbPages}p.pdf`;
      downloadPdfBytes(bytes, filename);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Erreur lors de la génération du magazine.');
    } finally {
      setGenerating(false);
    }
  }

  const solutionPages = includeSolutions && effectiveNbPages > 0 ? Math.ceil(effectiveNbPages / 4) : 0;
  const totalPdfPages = 1 + effectiveNbPages + solutionPages;

  return (
    <div className="nm-builder-layout">
      {/* Colonne principale : paramétrage */}
      <div className="nm-builder-main">
        <section className="nm-panel">
          <h2>1. Paramètres généraux du magazine</h2>
          <div className="nm-daily-row">
            <label className={`nomag-daily-toggle ${dailyChallenge ? 'is-active' : ''}`}>
              <input
                type="checkbox"
                checked={dailyChallenge}
                onChange={(e) => setDailyChallenge(e.target.checked)}
              />
              <span>Challenge du jour</span>
            </label>
            {dailyChallenge && (
              <span className="nm-muted nm-daily-hint" data-testid="magazine-daily-title">
                <strong>{effectiveTitle}</strong> — 1 grille par niveau sélectionné pour chaque jeu inclus ({effectiveNbPages}{' '}
                {effectiveNbPages > 1 ? 'pages' : 'page'} de jeux).
              </span>
            )}
          </div>

          {!dailyChallenge && (
            <div className="nm-form-grid">
              <label className="nomag-field">
                <span>Titre affiché sur la page de garde</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="NoMag — Édition Été"
                />
              </label>

              <div className="nomag-field">
                <label htmlFor="magazine-seed-input">Graine (Seed) déterministe</label>
                <div className="nm-inline-input">
                  <input
                    id="magazine-seed-input"
                    type="text"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    placeholder="Chaîne libre..."
                  />
                  <button
                    type="button"
                    className="nomag-btn nomag-btn-ghost nomag-btn-sm"
                    onClick={() => setSeed(generateRandomSeed())}
                  >
                    Aléatoire
                  </button>
                </div>
              </div>

              <label className="nomag-field">
                <span>Nombre de pages de jeux (A4)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={nbPages}
                  onChange={(e) => setNbPages(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                />
              </label>
            </div>
          )}

          <div className="nm-general-options">
            <label className="nomag-checkbox">
              <input
                type="checkbox"
                checked={includeSolutions}
                onChange={(e) => setIncludeSolutions(e.target.checked)}
              />
              <span>Intégrer les grilles de réponses</span>
            </label>
            <label className="nomag-checkbox">
              <input
                type="checkbox"
                checked={coverBlackAndWhite}
                onChange={(e) => setCoverBlackAndWhite(e.target.checked)}
              />
              <span>Imprimer la première page en noir et blanc</span>
            </label>
          </div>

          <div className="nm-global-diff-block">
            <div className="nm-global-diff-head">
              <span className="nm-global-diff-label">Niveaux de difficulté (tous les jeux)</span>
              {hasCustomDifficulties && (
                <span className="nm-muted">Personnalisé par jeu</span>
              )}
            </div>
            <div className="nm-diff-checks" role="group" aria-label="Niveaux de difficulté globaux">
              {DIFFICULTY_LEVELS.map((level) => {
                const active = Boolean(currentGlobalMask & DIFFICULTY_BITS[level]);
                return (
                  <button
                    key={level}
                    type="button"
                    className={`nm-diff-chip ${level === 4 ? 'is-diabolique' : ''} ${active ? 'is-on' : ''}`}
                    onClick={() => toggleGlobalDifficultyBit(level)}
                    aria-pressed={active}
                  >
                    <span className="nomag-stars">{'★'.repeat(level)}</span>{' '}
                    {DIFFICULTY_LABELS[level]}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="nm-panel">
          <h2>2. Modules, ratios et difficultés</h2>
          <p className="nm-muted">
            {dailyChallenge
              ? 'Mode Challenge du jour actif : 1 grille par niveau sélectionné pour chaque jeu inclus (les ratios sont fixés automatiquement).'
              : 'Choisissez les jeux à inclure, leur poids relatif et les niveaux de difficulté autorisés.'}
          </p>

          <div className="nm-module-rows">
            {registry.map((reg) => {
              const row = effectiveRows.find((r) => r.seqId === reg.seqId)!;
              const pagesAllocated = row.enabled ? allocation[reg.seqId] ?? 0 : 0;
              const pct =
                row.enabled && totalRatio > 0 ? Math.round((row.ratio / totalRatio) * 100) : 0;

              return (
                <div
                  key={reg.module.id}
                  className={`nm-mod-row ${row.enabled ? '' : 'is-disabled'} ${dailyChallenge ? 'is-locked' : ''}`}
                >
                  <div className="nm-mod-row-head">
                    <label className="nm-mod-toggle">
                      <input
                        type="checkbox"
                        checked={row.enabled}
                        onChange={() => toggleModule(reg.seqId)}
                      />
                      <span
                        className="nomag-logo-sm"
                        dangerouslySetInnerHTML={{ __html: reg.module.logoSvg }}
                        aria-hidden="true"
                      />
                      <strong>{reg.module.name}</strong>
                      <span className="nm-hex-badge">#{reg.hexId}</span>
                    </label>
                    <span className="nm-alloc-badge">
                      {row.enabled
                        ? `${pagesAllocated} ${pagesAllocated > 1 ? 'pages' : 'page'} (${pct}%)`
                        : 'Exclu'}
                    </span>
                  </div>

                  {row.enabled && (
                    <div className="nm-mod-row-controls">
                      <div className="nm-ratio-ctrl">
                        <label htmlFor={`ratio-${reg.hexId}`}>Ratio : {row.ratio}</label>
                        <input
                          id={`ratio-${reg.hexId}`}
                          type="range"
                          min={1}
                          max={10}
                          value={Math.min(10, row.ratio)}
                          disabled={dailyChallenge}
                          onChange={(e) => setModuleRatio(reg.seqId, Number(e.target.value))}
                        />
                      </div>

                      <div className="nm-diff-checks" role="group" aria-label={`Difficultés pour ${reg.module.name}`}>
                        {DIFFICULTY_LEVELS.map((level) => {
                          const active = Boolean(row.difficultyMask & DIFFICULTY_BITS[level]);
                          return (
                            <button
                              key={level}
                              type="button"
                              className={`nm-diff-chip ${level === 4 ? 'is-diabolique' : ''} ${active ? 'is-on' : ''}`}
                              onClick={() => toggleDifficultyBit(reg.seqId, level)}
                              aria-pressed={active}
                            >
                              <span className="nomag-stars">{'★'.repeat(level)}</span>{' '}
                              {DIFFICULTY_LABELS[level]}
                            </button>
                          );
                        })}
                        <span className="nm-mask-hint" title="Masque hexadécimal (1..f) encodé dans le QR code">
                          code {formatDifficultyMaskHex(row.difficultyMask)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="nm-panel">
          <h2>3. Recharger une configuration depuis un QR Code</h2>
          <form
            className="nm-import-form"
            onSubmit={(e) => {
              e.preventDefault();
              applyDecodedConfig(importInput);
            }}
          >
            <input
              type="text"
              className="nomag-input"
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              placeholder="Collez un code (ex: ete2026-0152-0271-24) ou une URL QR..."
            />
            <button type="submit" className="nomag-btn nomag-btn-secondary">
              Charger
            </button>
          </form>
          {importFeedback && (
            <p className={`nm-feedback ${importFeedback.type === 'err' ? 'is-err' : 'is-ok'}`}>
              {importFeedback.text}
            </p>
          )}
        </section>
      </div>

      {/* Colonne latérale : Aperçu QR Code + export PDF */}
      <aside className="nm-builder-side">
        <div className="nm-panel nm-sticky-card">
          <h3>Aperçu &amp; Export PDF</h3>

          <div className="nm-summary-list">
            <div>
              <span>Page de garde (A4 + QR Code)</span>
              <strong>1 page</strong>
            </div>
            <div>
              <span>Pages de jeux numérotées (A4)</span>
              <strong>{effectiveNbPages} pages</strong>
            </div>
            <div>
              <span>Pages de solutions (4×A6 / A4)</span>
              <strong>
                {includeSolutions
                  ? `${solutionPages} ${solutionPages > 1 ? 'pages' : 'page'}`
                  : 'Non incluses'}
              </strong>
            </div>
            <div className="nm-summary-total">
              <span>Total du document PDF</span>
              <strong>{totalPdfPages} pages</strong>
            </div>
          </div>

          {compactCode && (
            <div className="nm-qr-box" data-testid="magazine-qr-box" data-qr-payload={qrPayload}>
              {qrSvg && (
                <div
                  className="nm-qr-svg"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                  aria-label="Aperçu du QR code de configuration"
                  title={qrPayload}
                />
              )}
              <code className="nm-compact-code" data-testid="magazine-compact-code">
                {compactCode}
              </code>
              <button type="button" className="nomag-btn nomag-btn-ghost nomag-btn-sm" onClick={handleCopyCode}>
                {copied ? 'Code copié !' : 'Copier le code'}
              </button>
            </div>
          )}

          {progress && generating && (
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

          {genError && <div className="nomag-alert nomag-alert-error">{genError}</div>}

          <button
            type="button"
            className="nomag-btn nomag-btn-primary nm-generate-btn"
            disabled={!magazineConfig || generating}
            onClick={handleGenerateMagazine}
          >
            {generating ? 'Génération du magazine...' : 'Générer le Magazine PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
};
