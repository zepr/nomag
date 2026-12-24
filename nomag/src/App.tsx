import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ModulePlayer,
  NOMAG_THEME_PRESETS,
  clearAllUnitSessions,
  generateRandomSeed,
  initDailyChallengeSession,
  initNoMagTheme,
  selectNoMagThemePrimary,
  useNoMagTheme,
} from '@nomag/lib';
import { MODULE_REGISTRY, type RegisteredModule } from './registry/moduleRegistry';
import { CatalogPage } from './pages/CatalogPage';
import { MagazineBuilderPage } from './pages/MagazineBuilderPage';
import { NomagHeader } from './components/NomagHeader';
import './nomag.css';

type ActiveTab = 'catalog' | 'daily' | 'magazine';
interface HistoryRouteState {
  nomagIdx: number;
  tab: ActiveTab;
}
type PendingExit =
  | { type: 'catalog' }
  | { type: 'daily'; module: RegisteredModule | null }
  | { type: 'magazine' }
  | { type: 'history'; delta: number }
  | { type: 'history-fallback'; tab: ActiveTab; module: RegisteredModule | null };

function findModuleFromUrl(): RegisteredModule | null {
  if (typeof window === 'undefined') return null;
  const jeuId = new URLSearchParams(window.location.search).get('jeu');
  if (!jeuId) return null;
  return MODULE_REGISTRY.find((r) => r.module.id === jeuId) ?? null;
}

function getMagazineCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('magazine') ?? params.get('m');
  return code && code.trim() ? code.trim() : null;
}

function hasMagazineParamInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.has('magazine') || params.has('m');
}

function getInitialTab(hasMagazineParam: boolean): ActiveTab {
  if (hasMagazineParam) return 'magazine';
  if (typeof window !== 'undefined') {
    const mode = new URLSearchParams(window.location.search).get('mode');
    if (mode === 'daily') return 'daily';
  }
  return 'catalog';
}

export const App: React.FC = () => {
  // Au démarrage de la session navigateur : fige la date du Challenge du jour et initialise le thème couleur
  useMemo(() => {
    initDailyChallengeSession();
    initNoMagTheme();
  }, []);

  const activeTheme = useNoMagTheme();
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);

  const initialHasMagazineParam = useMemo(() => hasMagazineParamInUrl(), []);
  const [urlMagazineCode, setUrlMagazineCode] = useState<string | null>(() => getMagazineCodeFromUrl());

  const [tab, setTab] = useState<ActiveTab>(() => getInitialTab(initialHasMagazineParam));
  const [selectedModule, setSelectedModule] = useState<RegisteredModule | null>(() =>
    initialHasMagazineParam ? null : findModuleFromUrl()
  );
  const [unitSession, setUnitSession] = useState<{ seed: string; nonce: number } | null>(null);
  const [pendingExit, setPendingExit] = useState<PendingExit | null>(null);
  const nonceRef = useRef<number>(1);
  const hasUnfinishedUnitGameRef = useRef<boolean>(false);
  const currentHistoryIdxRef = useRef<number>(0);
  const revertingToIdxRef = useRef<number | null>(null);

  const isPlayingUnitGame = tab === 'catalog' && selectedModule !== null;
  const isPlayingUnitGameRef = useRef<boolean>(isPlayingUnitGame);
  isPlayingUnitGameRef.current = isPlayingUnitGame;
  const selectedModuleRef = useRef<RegisteredModule | null>(selectedModule);
  selectedModuleRef.current = selectedModule;

  const handleUnfinishedProgressChange = useCallback((dirty: boolean) => {
    hasUnfinishedUnitGameRef.current = dirty;
  }, []);

  // Initialiser l'index d'historique sur l'entrée courante afin de distinguer Précédent / Suivant
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    try {
      const existing = window.history.state as Partial<HistoryRouteState> | null;
      if (existing && typeof existing.nomagIdx === 'number') {
        currentHistoryIdxRef.current = existing.nomagIdx;
      } else {
        currentHistoryIdxRef.current = 0;
        const initialState: HistoryRouteState = {
          nomagIdx: 0,
          tab: getInitialTab(initialHasMagazineParam),
        };
        window.history.replaceState(initialState, '', `${window.location.pathname}${window.location.search}`);
      }
    } catch {
      // Ignore in non-standard test origins
    }
  }, [initialHasMagazineParam]);

  function updateUrl(params: { tab: ActiveTab; jeu?: string | null; mode?: 'daily' | null }) {
    if (typeof window === 'undefined' || !window.history?.pushState) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('magazine');
      url.searchParams.delete('m');
      if (params.mode === 'daily') {
        url.searchParams.set('mode', 'daily');
      } else {
        url.searchParams.delete('mode');
      }
      if (params.jeu) {
        url.searchParams.set('jeu', params.jeu);
      } else {
        url.searchParams.delete('jeu');
      }
      const nextUrl = `${url.pathname}${url.search}`;
      const currentState = window.history.state as Partial<HistoryRouteState> | null;
      const sameUrl = `${window.location.pathname}${window.location.search}` === nextUrl;
      const sameTab = currentState?.tab === params.tab;
      if (sameUrl && sameTab) {
        return;
      }
      const nextIdx = currentHistoryIdxRef.current + 1;
      currentHistoryIdxRef.current = nextIdx;
      const nextState: HistoryRouteState = { nomagIdx: nextIdx, tab: params.tab };
      window.history.pushState(nextState, '', nextUrl);
    } catch {
      // Ignore in non-standard test origins
    }
  }

  function performExit(action: PendingExit) {
    if (isPlayingUnitGameRef.current) {
      clearAllUnitSessions();
      setUnitSession(null);
    }
    hasUnfinishedUnitGameRef.current = false;
    setPendingExit(null);

    if (action.type === 'history') {
      if (typeof window !== 'undefined' && window.history?.go) {
        window.history.go(action.delta);
      }
      return;
    }

    if (action.type === 'history-fallback') {
      setTab(action.tab);
      if (action.tab === 'catalog' && action.module) {
        const nextNonce = nonceRef.current++;
        setUnitSession({ seed: generateRandomSeed(), nonce: nextNonce });
      }
      setSelectedModule(action.tab === 'magazine' ? null : action.module);
      updateUrl({
        tab: action.tab,
        mode: action.tab === 'daily' ? 'daily' : null,
        jeu: action.tab === 'magazine' || !action.module ? null : action.module.module.id,
      });
      return;
    }

    if (action.type === 'catalog') {
      setSelectedModule(null);
      setTab('catalog');
      updateUrl({ tab: 'catalog', mode: null, jeu: null });
    } else if (action.type === 'daily') {
      setSelectedModule(action.module);
      setTab('daily');
      updateUrl({ tab: 'daily', mode: 'daily', jeu: action.module ? action.module.module.id : null });
    } else {
      setSelectedModule(null);
      setTab('magazine');
      updateUrl({ tab: 'magazine', mode: null, jeu: null });
    }
  }

  function requestOrPerformExit(action: PendingExit) {
    if (isPlayingUnitGameRef.current && hasUnfinishedUnitGameRef.current) {
      setPendingExit(action);
      return;
    }
    performExit(action);
  }

  function handleSelectModule(reg: RegisteredModule) {
    const isDaily = tab === 'daily';
    if (!isDaily) {
      // Sur l'écran "Jeux unitaires", chaque sélection définit une nouvelle seed aléatoire
      const nextNonce = nonceRef.current++;
      setUnitSession({ seed: generateRandomSeed(), nonce: nextNonce });
      hasUnfinishedUnitGameRef.current = false;
    }
    const nextTab: ActiveTab = isDaily ? 'daily' : 'catalog';
    setTab(nextTab);
    setSelectedModule(reg);
    updateUrl({ tab: nextTab, mode: isDaily ? 'daily' : null, jeu: reg.module.id });
  }

  function handleBackToCatalog() {
    requestOrPerformExit({ type: 'catalog' });
  }

  function handleGoToDaily() {
    if (tab === 'catalog' && selectedModule) {
      // Bascule vers le Challenge du jour sur le même jeu (après confirmation si partie entamée non terminée)
      requestOrPerformExit({ type: 'daily', module: selectedModule });
    } else {
      requestOrPerformExit({ type: 'daily', module: null });
    }
  }

  function handleBackFromPlayer() {
    if (tab === 'daily') {
      setSelectedModule(null);
      updateUrl({ tab: 'daily', mode: 'daily', jeu: null });
    } else {
      requestOrPerformExit({ type: 'catalog' });
    }
  }

  function handleGoToMagazine() {
    requestOrPerformExit({ type: 'magazine' });
  }

  // Fermeture des modales par Échap
  useEffect(() => {
    if (!pendingExit && !showSettingsModal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (showSettingsModal) {
          setShowSettingsModal(false);
        } else {
          setPendingExit(null);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingExit, showSettingsModal]);

  useEffect(() => {
    function applyRouteFromLocation(state: Partial<HistoryRouteState> | null) {
      const params = new URLSearchParams(window.location.search);
      const nextMod = findModuleFromUrl();
      const magCode = getMagazineCodeFromUrl();
      let nextTab: ActiveTab;
      if (hasMagazineParamInUrl() || state?.tab === 'magazine') {
        nextTab = 'magazine';
      } else if (params.get('mode') === 'daily' || state?.tab === 'daily') {
        nextTab = 'daily';
      } else {
        nextTab = 'catalog';
      }

      if (isPlayingUnitGameRef.current) {
        clearAllUnitSessions();
        setUnitSession(null);
      }
      hasUnfinishedUnitGameRef.current = false;
      setPendingExit(null);
      setUrlMagazineCode(magCode);

      if (nextTab === 'magazine') {
        setSelectedModule(null);
        setTab('magazine');
      } else if (nextTab === 'daily') {
        setTab('daily');
        setSelectedModule(nextMod);
      } else {
        setTab('catalog');
        if (nextMod) {
          const nextNonce = nonceRef.current++;
          setUnitSession({ seed: generateRandomSeed(), nonce: nextNonce });
        }
        setSelectedModule(nextMod);
      }
    }

    function onPopState(e: PopStateEvent) {
      const state = (e.state ?? window.history.state) as Partial<HistoryRouteState> | null;
      const targetIdx = typeof state?.nomagIdx === 'number' ? state.nomagIdx : null;

      // Ignorer le popstate déclenché par notre annulation (history.go(-delta))
      if (revertingToIdxRef.current !== null) {
        if (targetIdx === null || targetIdx === revertingToIdxRef.current) {
          revertingToIdxRef.current = null;
          return;
        }
        revertingToIdxRef.current = null;
      }

      // Bloquer Précédent / Suivant du navigateur si une partie unitaire est entamée et non terminée
      if (isPlayingUnitGameRef.current && hasUnfinishedUnitGameRef.current) {
        const currentIdx = currentHistoryIdxRef.current;
        if (targetIdx !== null && targetIdx !== currentIdx) {
          const delta = targetIdx - currentIdx;
          revertingToIdxRef.current = currentIdx;
          try {
            window.history.go(-delta);
          } catch {
            revertingToIdxRef.current = null;
          }
          setPendingExit({ type: 'history', delta });
          return;
        }

        // Entrée d'historique sans nomagIdx : restaurer l'URL courante par pushState et mémoriser la cible
        const params = new URLSearchParams(window.location.search);
        const targetMod = findModuleFromUrl();
        const targetTab: ActiveTab =
          hasMagazineParamInUrl() || state?.tab === 'magazine'
            ? 'magazine'
            : params.get('mode') === 'daily' || state?.tab === 'daily'
              ? 'daily'
              : 'catalog';
        const currentMod = selectedModuleRef.current;
        if (currentMod && window.history?.pushState) {
          try {
            const nextIdx = currentHistoryIdxRef.current + 1;
            currentHistoryIdxRef.current = nextIdx;
            const url = new URL(window.location.href);
            url.searchParams.delete('magazine');
            url.searchParams.delete('m');
            url.searchParams.delete('mode');
            url.searchParams.set('jeu', currentMod.module.id);
            const restoredState: HistoryRouteState = { nomagIdx: nextIdx, tab: 'catalog' };
            window.history.pushState(restoredState, '', `${url.pathname}${url.search}`);
          } catch {
            // Ignore in non-standard test origins
          }
        }
        setPendingExit({
          type: 'history-fallback',
          tab: targetTab,
          module: targetTab === 'magazine' ? null : targetMod,
        });
        return;
      }

      if (targetIdx !== null) {
        currentHistoryIdxRef.current = targetIdx;
      }
      applyRouteFromLocation(state);
    }

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return (
    <div className="nm-app-shell">
      <header className="nm-topbar">
        <div className="nm-topbar-shell">
          <NomagHeader
            onLogoClick={handleBackToCatalog}
            onOpenSettings={() => setShowSettingsModal(true)}
          />

          <nav className="nm-nav" aria-label="Navigation principale">
            <button
              type="button"
              className={`nm-nav-btn ${tab === 'catalog' ? 'is-active' : ''}`}
              aria-current={tab === 'catalog' ? 'page' : undefined}
              onClick={handleBackToCatalog}
            >
              Jeux unitaires
            </button>
            <button
              type="button"
              className={`nm-nav-btn nm-nav-btn-daily ${tab === 'daily' ? 'is-active' : ''}`}
              aria-current={tab === 'daily' ? 'page' : undefined}
              onClick={handleGoToDaily}
            >
              Challenge du jour
            </button>
            <button
              type="button"
              className={`nm-nav-btn ${tab === 'magazine' ? 'is-active' : ''}`}
              aria-current={tab === 'magazine' ? 'page' : undefined}
              onClick={handleGoToMagazine}
            >
              Créer un Magazine PDF
            </button>
          </nav>
        </div>
      </header>

      <main className="nm-main">
        {tab === 'magazine' ? (
          <MagazineBuilderPage
            registry={MODULE_REGISTRY}
            initialCompactCode={urlMagazineCode}
          />
        ) : selectedModule ? (
          <ModulePlayer
            key={
              tab === 'daily'
                ? `${selectedModule.module.id}:daily`
                : `${selectedModule.module.id}:unit:${unitSession?.nonce ?? 'url'}`
            }
            module={selectedModule.module}
            initialSeed={tab === 'catalog' ? unitSession?.seed : undefined}
            dailyChallenge={tab === 'daily'}
            backLabel={tab === 'daily' ? '← Challenge du jour' : '← Jeux'}
            onBackToCatalog={handleBackFromPlayer}
            onUnfinishedProgressChange={handleUnfinishedProgressChange}
          />
        ) : (
          <CatalogPage
            registry={MODULE_REGISTRY}
            dailyChallenge={tab === 'daily'}
            onSelectModule={handleSelectModule}
            onGoToMagazine={handleGoToMagazine}
          />
        )}
      </main>

      <footer className="nm-footer">
        <a
          className="nm-footer-link"
          href="https://github.com/zepr/nomag"
          target="_blank"
          rel="noopener noreferrer"
        >
          <strong>NoMag</strong> - Not Only a Magazine
        </a>{' '}
        - Licence Apache 2.0
      </footer>

      {showSettingsModal && (
        <div
          className="nomag-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Configuration"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSettingsModal(false);
          }}
        >
          <div className="nomag-modal">
            <div className="nomag-modal-header">
              <h2>Configuration</h2>
              <button
                type="button"
                className="nomag-btn-icon"
                onClick={() => setShowSettingsModal(false)}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="nomag-modal-body">
              <div className="nm-settings-section">
                <span className="nm-settings-label">Couleur du thème</span>
                <div className="nm-theme-picker" role="group" aria-label="Couleur du thème">
                  {NOMAG_THEME_PRESETS.map((preset) => {
                    const isActive =
                      activeTheme.primary.toLowerCase() === preset.primary.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`nm-theme-option ${isActive ? 'is-active' : ''}`}
                        aria-pressed={isActive}
                        onClick={() => selectNoMagThemePrimary(preset.primary)}
                      >
                        <span
                          className="nm-theme-swatch"
                          style={{ backgroundColor: preset.primary }}
                          aria-hidden="true"
                        />
                        <strong>{preset.label}</strong>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="nomag-modal-footer">
              <button
                type="button"
                className="nomag-btn nomag-btn-primary"
                onClick={() => setShowSettingsModal(false)}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingExit && (
        <div
          className="nomag-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Quitter la partie en cours"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingExit(null);
          }}
        >
          <div className="nomag-modal">
            <div className="nomag-modal-header">
              <h2>Quitter la partie en cours ?</h2>
              <button
                type="button"
                className="nomag-btn-icon"
                onClick={() => setPendingExit(null)}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="nomag-modal-body">
              <p className="nomag-info-summary">
                En quittant cette page, les parties unitaires en cours seront perdues. Voulez-vous
                continuer ?
              </p>
            </div>
            <div className="nomag-modal-footer">
              <button
                type="button"
                className="nomag-btn nomag-btn-ghost"
                onClick={() => setPendingExit(null)}
              >
                Annuler
              </button>
              <button
                type="button"
                className="nomag-btn nomag-btn-primary"
                onClick={() => performExit(pendingExit)}
              >
                Quitter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
