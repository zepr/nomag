import { describe, expect, it } from 'vitest';
import { exportMagazinePdf } from '@nomag/lib';
import { MODULE_REGISTRY, formatHexId, parseHexId } from '../registry/moduleRegistry';
import {
  buildMagazineQrPayload,
  decodeMagazineConfig,
  encodeMagazineConfig,
  type MagazineConfig,
} from './configCodec';
import { allocatePagesByRatio, planMagazine } from './planner';

describe('NoMag registry & hex-16 magazine codec', () => {
  it('sorts installed modules alphabetically and assigns 2-char base-16 IDs', () => {
    expect(MODULE_REGISTRY.map((m) => m.module.name)).toEqual([
      'Hashi',
      'Kakuro',
      'Labyrinthe',
      'Logigramme',
      'Mots mêlés',
      'Mots-croisés',
      'Slitherlink',
      'Sudoku',
    ]);
    expect(MODULE_REGISTRY.map((m) => m.hexId)).toEqual(['01', '02', '03', '04', '05', '06', '07', '08']);
    expect(formatHexId(15)).toBe('0f');
    expect(formatHexId(255)).toBe('ff');
    expect(parseHexId('0a')).toBe(10);
    expect(parseHexId('00')).toBeNull();
  });

  it('encodes and decodes compact config strings with 2-char hex IDs and 4-bit hex difficulty bitmasks (1..f)', () => {
    const config: MagazineConfig = {
      seed: 'ete-2026',
      nbPages: 16,
      selections: [
        { seqId: 1, difficultyMask: 5, ratio: 2 }, // Facile + Difficile (5)
        { seqId: 2, difficultyMask: 15, ratio: 1 }, // Tous les 4 niveaux (f)
        { seqId: 3, difficultyMask: 12, ratio: 3 }, // Difficile + Diabolique (c)
        { seqId: 4, difficultyMask: 8, ratio: 1 }, // Diabolique seul (8)
      ],
    };

    const compact = encodeMagazineConfig(config);
    expect(compact).toBe('ete~d2026-0152-02f1-03c3-0481-16');

    const decoded = decodeMagazineConfig(compact, MODULE_REGISTRY);
    expect(decoded.warnings).toHaveLength(0);
    expect(decoded.config).toEqual(config);

    // Rétrocompatibilité stricte avec un ancien code 3 niveaux (1..7)
    const legacy = decodeMagazineConfig('ete~d2026-0152-0271-0333-16', MODULE_REGISTRY);
    expect(legacy.warnings).toHaveLength(0);
    expect(legacy.config.selections.map((s) => s.difficultyMask)).toEqual([5, 7, 3]);

    // Décodage direct depuis une URL QR Code (?magazine=... et rétrocompatibilité ?m=...)
    const qrUrl = buildMagazineQrPayload(compact, 'https://nomag.example/jeux/');
    expect(qrUrl).toBe(`https://nomag.example/jeux/?magazine=${encodeURIComponent(compact)}`);
    const fromUrl = decodeMagazineConfig(qrUrl, MODULE_REGISTRY);
    expect(fromUrl.config).toEqual(config);

    const fromLegacyUrl = decodeMagazineConfig(
      `https://nomag.example/?m=${encodeURIComponent(compact)}`,
      MODULE_REGISTRY
    );
    expect(fromLegacyUrl.config).toEqual(config);
  });

  it('allocates pages accurately by ratio and generates a deterministic multi-game magazine PDF', async () => {
    const alloc = allocatePagesByRatio(
      [
        { seqId: 1, ratio: 2 },
        { seqId: 2, ratio: 1 },
        { seqId: 3, ratio: 1 },
      ],
      8
    );
    expect(alloc).toEqual({ 1: 4, 2: 2, 3: 2 });

    const config: MagazineConfig = {
      seed: 'magtest',
      nbPages: 4,
      selections: [
        { seqId: 1, difficultyMask: 1, ratio: 1 },
        { seqId: 2, difficultyMask: 1, ratio: 1 },
        { seqId: 3, difficultyMask: 5, ratio: 2 },
      ],
    };

    const planA = planMagazine(config, MODULE_REGISTRY);
    const planB = planMagazine(config, MODULE_REGISTRY);
    expect(planA.pages.map((p) => `${p.module.id}:${p.difficulty}`)).toEqual(
      planB.pages.map((p) => `${p.module.id}:${p.difficulty}`)
    );

    const compact = encodeMagazineConfig(config);
    const pdfBytes = await exportMagazinePdf({
      title: 'Test Magazine NoMag',
      seed: config.seed,
      compactCode: compact,
      qrPayload: buildMagazineQrPayload(compact, 'https://nomag.local/'),
      pages: planA.pages,
      moduleSummaries: planA.moduleSummaries,
    });
    expect(pdfBytes.byteLength).toBeGreaterThan(2000);
  });
});
