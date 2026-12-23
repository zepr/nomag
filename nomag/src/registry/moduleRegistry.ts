import type { GameModule } from '@nomag/lib';
import { sudokuModule } from '@nomag/sudoku';
import { hashiModule } from '@nomag/hashi';
import { crosswordModule } from '@nomag/mots-croises';
import { logigrammeModule } from '@nomag/logigramme';
import { kakuroModule } from '@nomag/kakuro';
import { labyrintheModule } from '@nomag/labyrinthe';
import { slitherlinkModule } from '@nomag/slitherlink';
import { motsMelesModule } from '@nomag/mots-meles';

export interface RegisteredModule {
  /** Numéro séquentiel 1-based (par ordre alphabétique du nom du module) */
  seqId: number;
  /** Identifiant compact sur 2 caractères hexadécimaux en base 16 (ex: "01", "02", "0a") */
  hexId: string;
  module: GameModule;
}

/**
 * Formate un numéro de séquence (1..255) sur 2 caractères hexadécimaux en base 16.
 */
export function formatHexId(seqId: number): string {
  if (!Number.isInteger(seqId) || seqId < 1 || seqId > 255) {
    throw new Error(`Identifiant de module hors plage [1..255] : ${seqId}`);
  }
  return seqId.toString(16).padStart(2, '0');
}

/**
 * Parse un identifiant hexadécimal sur 2 caractères ("01".."ff") vers un entier 1..255.
 */
export function parseHexId(hex: string): number | null {
  if (!/^[0-9a-fA-F]{2}$/.test(hex)) return null;
  const val = Number.parseInt(hex, 16);
  return val >= 1 && val <= 255 ? val : null;
}

function normalizeSortKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Construit un registre trié par ordre alphabétique du nom de module
 * et attribue un identifiant séquentiel 1..N (et sa forme hexadécimale sur 2 caractères).
 */
export function createModuleRegistry(modules: readonly GameModule[]): RegisteredModule[] {
  const sorted = [...modules].sort((a, b) =>
    normalizeSortKey(a.name).localeCompare(normalizeSortKey(b.name))
  );
  return sorted.map((mod, idx) => {
    const seqId = idx + 1;
    return {
      seqId,
      hexId: formatHexId(seqId),
      module: mod,
    };
  });
}

/**
 * Modules importés via les dépendances package.json de NoMag.
 * Pour ajouter un nouveau jeu : ajouter la dépendance dans package.json et l'inscrire ici.
 */
export const INSTALLED_MODULES: GameModule[] = [
  sudokuModule,
  hashiModule,
  crosswordModule,
  logigrammeModule,
  kakuroModule,
  labyrintheModule,
  slitherlinkModule,
  motsMelesModule,
];

export const MODULE_REGISTRY: RegisteredModule[] = createModuleRegistry(INSTALLED_MODULES);
