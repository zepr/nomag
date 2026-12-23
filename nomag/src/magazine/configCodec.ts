import {
  formatDifficultyMaskHex,
  parseDifficultyMaskHex,
  type DifficultyMask,
} from '@nomag/lib';
import { formatHexId, parseHexId, type RegisteredModule } from '../registry/moduleRegistry';

export interface MagazineModuleSelection {
  /** Identifiant séquentiel 1..255 du module dans le registre courant */
  seqId: number;
  /** Masque binaire de difficulté (1=facile, 2=intermédiaire, 4=difficile, 8=diabolique -> 1..15, hex 1..f) */
  difficultyMask: DifficultyMask;
  /** Poids / ratio de présence (entier >= 1) */
  ratio: number;
}

export interface MagazineConfig {
  seed: string;
  nbPages: number;
  selections: MagazineModuleSelection[];
}

function escapeSeed(seed: string): string {
  return seed.trim().replace(/~/g, '~~').replace(/-/g, '~d').replace(/\s+/g, '_');
}

function unescapeSeed(raw: string): string {
  return raw.replace(/~d/g, '-').replace(/~~/g, '~');
}

/**
 * Encode une configuration de magazine au format compact :
 * `<seed>-<idHex2><diff1><ratio>-<idHex2><diff1><ratio>-...-<nbpages>`
 * Exemple : `ete2026-0152-0271-0331-20`
 */
export function encodeMagazineConfig(config: MagazineConfig): string {
  const seedPart = escapeSeed(config.seed || 'NoMag');
  const nbPages = Math.max(1, Math.min(200, Math.floor(config.nbPages)));

  const active = [...config.selections]
    .filter((s) => s.ratio > 0 && s.difficultyMask >= 1 && s.difficultyMask <= 15)
    .sort((a, b) => a.seqId - b.seqId);

  if (active.length === 0) {
    throw new Error('Au moins un module doit être sélectionné pour encoder la configuration.');
  }

  const moduleSegments = active.map((sel) => {
    const hexId = formatHexId(sel.seqId);
    const diff = formatDifficultyMaskHex(sel.difficultyMask);
    const ratio = Math.max(1, Math.floor(sel.ratio));
    return `${hexId}${diff}${ratio}`;
  });

  return `${seedPart}-${moduleSegments.join('-')}-${nbPages}`;
}

export interface DecodeResult {
  config: MagazineConfig;
  warnings: string[];
}

/**
 * Décode une chaîne compacte ou une URL complète (`?magazine=...` ou rétrocompatibilité `?m=...`) vers une MagazineConfig.
 */
export function decodeMagazineConfig(
  rawInput: string,
  registry: readonly RegisteredModule[]
): DecodeResult {
  let code = rawInput.trim();
  if (!code) {
    throw new Error('Code de configuration vide.');
  }

  // Accepter directement une URL issue d'un scan QR (?magazine=... ou rétrocompatibilité ?m=...)
  if (code.includes('?')) {
    try {
      const url = new URL(code.startsWith('http') ? code : `https://nomag.local/${code.replace(/^\/+/, '')}`);
      const magParam = url.searchParams.get('magazine') ?? url.searchParams.get('m');
      if (magParam) {
        code = magParam.trim();
      }
    } catch {
      const match = code.match(/[?&](?:magazine|m)=([^&]+)/);
      if (match) {
        code = decodeURIComponent(match[1]).trim();
      }
    }
  }

  const parts = code.split('-');
  if (parts.length < 3) {
    throw new Error('Format invalide : attendu <seed>-<idHex2><diff><ratio>-...-<nbpages>.');
  }

  const seed = unescapeSeed(parts[0]);
  const nbPagesRaw = parts[parts.length - 1];
  if (!/^\d+$/.test(nbPagesRaw)) {
    throw new Error(`Nombre de pages invalide : "${nbPagesRaw}".`);
  }
  const nbPages = Number.parseInt(nbPagesRaw, 10);
  if (nbPages < 1 || nbPages > 200) {
    throw new Error(`Le nombre de pages doit être compris entre 1 et 200 (reçu : ${nbPages}).`);
  }

  const validSeqIds = new Set(registry.map((r) => r.seqId));
  const selections: MagazineModuleSelection[] = [];
  const warnings: string[] = [];

  for (let i = 1; i < parts.length - 1; i++) {
    const seg = parts[i];
    if (seg.length < 4) {
      throw new Error(`Segment de module trop court : "${seg}" (format attendu : 2 car. hex + 1 diff + ratio).`);
    }
    const hexId = seg.slice(0, 2);
    const diffChar = seg.slice(2, 3);
    const ratioStr = seg.slice(3);

    const seqId = parseHexId(hexId);
    if (seqId === null) {
      throw new Error(`Identifiant hexadécimal invalide dans "${seg}".`);
    }
    const diffMask = parseDifficultyMaskHex(diffChar);
    if (diffMask === null) {
      throw new Error(`Masque de difficulté invalide dans "${seg}" (attendu hex 1..f).`);
    }
    if (!/^\d+$/.test(ratioStr)) {
      throw new Error(`Ratio invalide dans "${seg}".`);
    }
    const ratio = Number.parseInt(ratioStr, 10);
    if (ratio < 1) {
      throw new Error(`Ratio doit être >= 1 dans "${seg}".`);
    }

    if (!validSeqIds.has(seqId)) {
      warnings.push(`Le module #${hexId} n'est pas installé dans cette version de NoMag et a été ignoré.`);
      continue;
    }

    selections.push({
      seqId,
      difficultyMask: diffMask,
      ratio,
    });
  }

  if (selections.length === 0) {
    throw new Error('Aucun module valide trouvé dans ce code de configuration.');
  }

  return {
    config: { seed, nbPages, selections },
    warnings,
  };
}

/**
 * Construit la charge utile URL encodée dans le QR code de couverture.
 * Intègre l'URL du site courant (protocole + hôte + chemin) au format `<site><path>?magazine=<code>`.
 */
export function buildMagazineQrPayload(compactCode: string, origin?: string): string {
  const encoded = encodeURIComponent(compactCode);
  if (origin !== undefined) {
    const sep = origin.includes('?') ? '&' : '?';
    return `${origin}${sep}magazine=${encoded}`;
  }
  if (typeof window !== 'undefined' && window.location) {
    const { origin: winOrigin, pathname, href } = window.location;
    if (winOrigin && winOrigin !== 'null') {
      return `${winOrigin}${pathname}?magazine=${encoded}`;
    }
    if (href && /^https?:\/\//i.test(href)) {
      const clean = href.split(/[?#]/)[0];
      return `${clean}?magazine=${encoded}`;
    }
  }
  return `https://nomag.app/?magazine=${encoded}`;
}
