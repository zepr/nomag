import React from 'react';
import { describe, expect, it } from 'vitest';
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { DIFFICULTY_LEVELS, type GameModule } from '../types/module';
import { exportMagazinePdf, exportModulePdf } from './exporters';

const mockModule: GameModule<{ value: number }, { answer: number }> = {
  id: 'mock',
  name: 'Mock Game',
  shortDescription: 'Jeu de test unitaire',
  logoSvg: '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
  info: {
    summary: 'Jeu factice',
    rules: ['Règle 1'],
    controls: ['Clic'],
    difficultyNotes: { 1: 'Facile', 2: 'Moyen', 3: 'Difficile', 4: 'Diabolique' },
  },
  generate(rng, difficulty) {
    return { value: rng.int(1, 99) + difficulty * 100 };
  },
  createInitialPlayState() {
    return { answer: 0 };
  },
  isSolved(instance, playState) {
    return playState.answer === instance.value;
  },
  renderPuzzlePdf(ctx, instance, box) {
    ctx.rect(box.x, box.y, box.width, box.height);
    ctx.centeredText(`Énigme #${instance.value}`, box.x + box.width / 2, box.y + box.height / 2, {
      fontSize: 16,
    });
  },
  renderSolutionPdf(ctx, instance, box) {
    ctx.centeredText(`Réponse : ${instance.value}`, box.x + box.width / 2, box.y + box.height / 2, {
      fontSize: 11,
    });
  },
  GameView: () => React.createElement('div', null, 'Mock'),
};

describe('PDF exporters', () => {
  it('exports N game pages + ceil(N/4) solution pages deterministically', async () => {
    const bytes1 = await exportModulePdf(mockModule, {
      seed: 'test-seed',
      difficulty: 2,
      count: 5,
      includeSolutions: true,
    });
    const bytes2 = await exportModulePdf(mockModule, {
      seed: 'test-seed',
      difficulty: 2,
      count: 5,
      includeSolutions: true,
    });

    expect(bytes1.byteLength).toBeGreaterThan(1000);
    expect(Buffer.from(bytes1).equals(Buffer.from(bytes2))).toBe(true);

    const parsed = await PDFDocument.load(bytes1);
    // 5 puzzle pages + ceil(5/4) = 2 solution pages
    expect(parsed.getPageCount()).toBe(7);
  });

  it('omits solution pages when includeSolutions is false', async () => {
    const bytes = await exportModulePdf(mockModule, {
      seed: 'no-sol',
      difficulty: 1,
      count: 3,
      includeSolutions: false,
    });
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(3);
  });

  it('exports a complete magazine with cover page, game pages, and grouped A6 solutions', async () => {
    const magazineOpts = {
      title: 'Numéro Spécial Été',
      seed: 'ete2026',
      compactCode: 'ete2026-0151-6',
      qrPayload: 'https://nomag.local/?magazine=ete2026-0151-6',
      moduleSummaries: [{ name: 'Mock Game', count: 6, difficultyMask: 5 as const }],
      pages: Array.from({ length: 6 }, (_, i) => ({
        pageNumber: i + 1,
        module: mockModule,
        difficulty: (i % 2 === 0 ? 1 : 3) as 1 | 3,
        seedSalt: `page:${i + 1}`,
      })),
    };
    const bytes = await exportMagazinePdf(magazineOpts);
    const bytes2 = await exportMagazinePdf(magazineOpts);

    // Déterminisme strict y compris pour les motifs aléatoires de couverture
    expect(Buffer.from(bytes).equals(Buffer.from(bytes2))).toBe(true);
    // Présence des ressources graphiques haute résolution sur la couverture (logo 1024px + motifs)
    expect(bytes.byteLength).toBeGreaterThan(200_000);

    const parsed = await PDFDocument.load(bytes);
    // 1 cover + 6 game pages + ceil(6/4) = 2 solution pages => 9 pages
    expect(parsed.getPageCount()).toBe(9);
  });

  it('exports 1 grid per difficulty level when difficulties list is provided (Challenge du jour)', async () => {
    const generatedPairs: Array<{ diff: number; val: number }> = [];
    const spyModule: GameModule<{ value: number }, { answer: number }> = {
      ...mockModule,
      generate(rng, difficulty) {
        const inst = mockModule.generate(rng, difficulty);
        generatedPairs.push({ diff: difficulty, val: inst.value });
        return inst;
      },
    };

    const bytes = await exportModulePdf(spyModule, {
      seed: '20122026',
      difficulty: 1,
      count: 4,
      difficulties: DIFFICULTY_LEVELS,
      includeSolutions: true,
    });

    const parsed = await PDFDocument.load(bytes);
    // 4 puzzle pages (Facile..Diabolique) + 1 solution page = 5 pages
    expect(parsed.getPageCount()).toBe(5);
    expect(generatedPairs.map((p) => p.diff)).toEqual([1, 2, 3, 4]);

    // Vérifier aussi que le mode dailyChallenge du magazine utilise exactement les mêmes grilles
    const magPairs: Array<{ diff: number; val: number }> = [];
    const magSpyModule: GameModule<{ value: number }, { answer: number }> = {
      ...mockModule,
      generate(rng, difficulty) {
        const inst = mockModule.generate(rng, difficulty);
        magPairs.push({ diff: difficulty, val: inst.value });
        return inst;
      },
    };

    await exportMagazinePdf({
      title: 'Challenge du jour',
      seed: '20122026',
      compactCode: '20122026-01f1-4',
      qrPayload: 'https://nomag.local/?magazine=20122026-01f1-4',
      dailyChallenge: true,
      moduleSummaries: [{ name: 'Mock Game', count: 4, difficultyMask: 15 }],
      pages: DIFFICULTY_LEVELS.map((d, i) => ({
        pageNumber: i + 1,
        module: magSpyModule,
        difficulty: d,
        seedSalt: `p${i + 1}:mock:d${d}`,
      })),
    });

    expect(magPairs).toEqual(generatedPairs);
  });

  it('supports excluding solutions and rendering a black-and-white cover page in magazines', async () => {
    const baseOpts = {
      title: 'NoMag - Challenge du 24/12/2026',
      seed: '24122026',
      compactCode: '24122026-01f1-4',
      qrPayload: 'https://nomag.local/?magazine=24122026-01f1-4',
      moduleSummaries: [{ name: 'Mock Game', count: 4, difficultyMask: 15 as const }],
      pages: DIFFICULTY_LEVELS.map((d, i) => ({
        pageNumber: i + 1,
        module: mockModule,
        difficulty: d,
        seedSalt: `p${i + 1}:mock:d${d}`,
      })),
    };

    const colorBytes = await exportMagazinePdf({
      ...baseOpts,
      includeSolutions: true,
      coverBlackAndWhite: false,
    });
    const bwBytes = await exportMagazinePdf({
      ...baseOpts,
      includeSolutions: false,
      coverBlackAndWhite: true,
    });

    const colorDoc = await PDFDocument.load(colorBytes);
    const bwDoc = await PDFDocument.load(bwBytes);
    // Sans solutions : 1 couverture + 4 pages de jeux = 5 pages (vs 6 avec solutions)
    expect(colorDoc.getPageCount()).toBe(6);
    expect(bwDoc.getPageCount()).toBe(5);

    const extractCoverStream = (doc: PDFDocument): string => {
      const contents = doc.getPage(0).node.Contents();
      if (!contents) return '';
      const chunks: string[] = [];
      const readEntry = (entry: unknown) => {
        const obj = doc.context.lookup(entry as Parameters<typeof doc.context.lookup>[0]);
        if (obj instanceof PDFRawStream) {
          chunks.push(Buffer.from(decodePDFRawStream(obj).decode()).toString('latin1'));
        }
      };
      if (contents instanceof PDFArray) {
        for (let i = 0; i < contents.size(); i++) {
          readEntry(contents.get(i));
        }
      } else {
        readEntry(contents);
      }
      return chunks.join('\n');
    };

    const colorStream = extractCoverStream(colorDoc);
    const bwStream = extractCoverStream(bwDoc);

    // Le fond rose (#ff0066 -> "1 0 0.4 rg") est présent en mode couleur mais absent en mode N&B
    expect(colorStream).toContain('1 0 0.4 rg');
    expect(bwStream).not.toContain('1 0 0.4 rg');
    // Le texte en mode N&B passe en noir ("0 0 0 rg") et non en blanc ("1 1 1 rg")
    expect(bwStream).toContain('0 0 0 rg');
    // "1 1 1 rg" apparaît encore pour le carré blanc sous le QR code (1 seule fois),
    // mais les textes ne sont plus en blanc (plusieurs occurrences en couleur vs 1 seule en N&B).
    const countMatches = (haystack: string, needle: string) =>
      haystack.split(needle).length - 1;
    expect(countMatches(bwStream, '1 1 1 rg')).toBe(1);
    expect(countMatches(colorStream, '1 1 1 rg')).toBeGreaterThan(1);
    // pdf-lib encode les chaînes en hexadécimal majuscule (<...>)
    const solutionsHex = Buffer.from('SOLUTIONS INCLUSES', 'latin1').toString('hex').toUpperCase();
    const titleHex = Buffer.from('NoMag - Challenge du 24/12/2026', 'latin1')
      .toString('hex')
      .toUpperCase();
    expect(colorStream).toContain(titleHex);
    expect(bwStream).toContain(titleHex);
    expect(colorStream).toContain(solutionsHex);
    expect(bwStream).not.toContain(solutionsHex);
  });
});
