import { getDailyChallengeSeed } from '../rng/seededRng';
import type { Difficulty, PersistedGameSession } from '../types/module';

const STORAGE_PREFIX = 'nomag:v1';
const DAILY_SESSION_DATE_KEY = `${STORAGE_PREFIX}:daily-session-date`;
const DAILY_PERSISTED_DATE_KEY = `${STORAGE_PREFIX}:daily-date`;
const UNIT_DIFF_PREF_PREFIX = `${STORAGE_PREFIX}:pref:diff:`;

export type GameStorageScope = 'unit' | 'daily';

function getLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getSessionStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getStorageForScope(scope: GameStorageScope): Storage | null {
  return scope === 'daily' ? getLocalStorage() : getSessionStorage();
}

function scopePrefix(scope: GameStorageScope): string {
  return `${STORAGE_PREFIX}:${scope}`;
}

function gameKey(
  moduleId: string,
  seed: string,
  difficulty: Difficulty,
  scope: GameStorageScope
): string {
  return `${scopePrefix(scope)}:game:${encodeURIComponent(moduleId)}:${encodeURIComponent(seed)}:${difficulty}`;
}

function lastKey(moduleId: string, scope: GameStorageScope): string {
  return `${scopePrefix(scope)}:last:${encodeURIComponent(moduleId)}`;
}

export interface LastActiveSelection {
  seed: string;
  difficulty: Difficulty;
  timerEnabled: boolean;
}

/**
 * Supprime du stockage persistant tous les jeux « Challenge du jour »
 * dont la date (seed DDMMYYYY) diffère de `activeDateSeed`.
 */
export function purgeOutdatedDailySessions(activeDateSeed: string): void {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    const dailyGamePrefix = `${scopePrefix('daily')}:game:`;
    const dailyLastPrefix = `${scopePrefix('daily')}:last:`;
    const keysToRemove: string[] = [];

    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;

      if (key.startsWith(dailyGamePrefix)) {
        // Format: nomag:v1:daily:game:<encodedModuleId>:<encodedSeed>:<difficulty>
        const rest = key.slice(dailyGamePrefix.length);
        const parts = rest.split(':');
        const storedSeed = parts.length >= 3 ? decodeURIComponent(parts[1]) : null;
        if (storedSeed !== activeDateSeed) {
          keysToRemove.push(key);
        }
      } else if (key.startsWith(dailyLastPrefix)) {
        const raw = storage.getItem(key);
        if (!raw) {
          keysToRemove.push(key);
          continue;
        }
        try {
          const parsed = JSON.parse(raw) as LastActiveSelection;
          if (!parsed || parsed.seed !== activeDateSeed) {
            keysToRemove.push(key);
          }
        } catch {
          keysToRemove.push(key);
        }
      }
    }

    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
    storage.setItem(DAILY_PERSISTED_DATE_KEY, activeDateSeed);
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Initialise (ou récupère) la date figée du « Challenge du jour » pour la session navigateur courante.
 * - Au démarrage d'une nouvelle session navigateur : calcule la date du jour (DDMMYYYY),
 *   la fige dans `sessionStorage`, et purge les éventuels jeux Challenge du jour d'une date différente.
 * - Tant que la session navigateur reste ouverte (même plusieurs jours) : conserve cette même date.
 */
export function initDailyChallengeSession(now?: Date): string {
  const session = getSessionStorage();
  if (session) {
    try {
      const existing = session.getItem(DAILY_SESSION_DATE_KEY);
      if (existing && /^\d{8}$/.test(existing)) {
        return existing;
      }
      const todaySeed = getDailyChallengeSeed(now ?? new Date());
      session.setItem(DAILY_SESSION_DATE_KEY, todaySeed);
      purgeOutdatedDailySessions(todaySeed);
      return todaySeed;
    } catch {
      // Fall through
    }
  }
  const fallbackSeed = getDailyChallengeSeed(now ?? new Date());
  purgeOutdatedDailySessions(fallbackSeed);
  return fallbackSeed;
}

/**
 * Retourne la seed DDMMYYYY du Challenge du jour figée pour la session navigateur courante.
 */
export function getSessionDailyChallengeSeed(now?: Date): string {
  return initDailyChallengeSession(now);
}

/**
 * Efface toutes les parties unitaires en cours de la session navigateur (`sessionStorage`).
 */
export function clearAllUnitSessions(): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    const unitPrefix = `${scopePrefix('unit')}:`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(unitPrefix)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export function saveGameSession<TPlayState>(
  session: PersistedGameSession<TPlayState>,
  scope: GameStorageScope = 'unit'
): void {
  const storage = getStorageForScope(scope);
  if (!storage) return;
  try {
    storage.setItem(
      gameKey(session.moduleId, session.seed, session.difficulty, scope),
      JSON.stringify(session)
    );
    const last: LastActiveSelection = {
      seed: session.seed,
      difficulty: session.difficulty,
      timerEnabled: session.timerEnabled,
    };
    storage.setItem(lastKey(session.moduleId, scope), JSON.stringify(last));
    if (scope === 'daily') {
      storage.setItem(DAILY_PERSISTED_DATE_KEY, session.seed);
    }
  } catch {
    // Ignore quota / private browsing errors gracefully
  }
}

export function loadGameSession<TPlayState>(
  moduleId: string,
  seed: string,
  difficulty: Difficulty,
  scope: GameStorageScope = 'unit'
): PersistedGameSession<TPlayState> | null {
  const storage = getStorageForScope(scope);
  if (!storage) return null;
  try {
    const raw = storage.getItem(gameKey(moduleId, seed, difficulty, scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedGameSession<TPlayState>;
    if (!parsed || parsed.version !== 1 || parsed.moduleId !== moduleId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearGameSession(
  moduleId: string,
  seed: string,
  difficulty: Difficulty,
  scope: GameStorageScope = 'unit'
): void {
  const storage = getStorageForScope(scope);
  if (!storage) return;
  try {
    storage.removeItem(gameKey(moduleId, seed, difficulty, scope));
  } catch {
    // Ignore
  }
}

export function saveSessionUnitDifficulty(moduleId: string, difficulty: Difficulty): void {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(`${UNIT_DIFF_PREF_PREFIX}${encodeURIComponent(moduleId)}`, String(difficulty));
  } catch {
    // Ignore
  }
}

export function loadSessionUnitDifficulty(moduleId: string): Difficulty | null {
  const storage = getSessionStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(`${UNIT_DIFF_PREF_PREFIX}${encodeURIComponent(moduleId)}`);
    if (raw === '1' || raw === '2' || raw === '3' || raw === '4') {
      return Number(raw) as Difficulty;
    }
    return null;
  } catch {
    return null;
  }
}

export function loadLastActiveSelection(
  moduleId: string,
  scope: GameStorageScope = 'unit'
): LastActiveSelection | null {
  const storage = getStorageForScope(scope);
  if (!storage) return null;
  try {
    const raw = storage.getItem(lastKey(moduleId, scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastActiveSelection;
    if (
      !parsed ||
      typeof parsed.seed !== 'string' ||
      (parsed.difficulty !== 1 &&
        parsed.difficulty !== 2 &&
        parsed.difficulty !== 3 &&
        parsed.difficulty !== 4)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
